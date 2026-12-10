"""Reproduce a private two-account Matrix image-transfer test with Synapse.

Install matrix-synapse==1.167.0 Pillow==13.0.0 requests==2.34.2 PyYAML==6.0.3.
Run: python run_matrix.py --input ../screen --output ./rerun
Run with --smoke for a standalone generated test pattern.
"""
import argparse
import contextlib
import hashlib
import io
import json
import math
import secrets
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from importlib.metadata import version
from pathlib import Path
from urllib.parse import quote

import requests
import yaml
from PIL import Image, ImageDraw

SERVER_NAME = "matrix-test.localhost"
WIDTHS = (480, 800, 1200)
CLIENT = "/_matrix/client/v3"
MEDIA = "/_matrix/client/v1/media"


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def local_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


@contextlib.contextmanager
def homeserver(run_dir):
    port = local_port()
    base = f"http://127.0.0.1:{port}"
    command = [sys.executable, "-m", "synapse.app.homeserver", "-c", "homeserver.yaml"]
    subprocess.run(command + ["--generate-config", "-H", SERVER_NAME, "--report-stats", "no"],
                   cwd=run_dir, check=True, capture_output=True)
    path = run_dir / "homeserver.yaml"
    config = yaml.safe_load(path.read_text())
    config.update({
        "public_baseurl": base + "/",
        "listeners": [{"port": port, "type": "http", "tls": False,
                       "bind_addresses": ["127.0.0.1"],
                       "resources": [{"names": ["client"], "compress": False}]}],
        "enable_registration": True,
        "enable_registration_without_verification": True,
        "trusted_key_servers": [],
        "federation_domain_whitelist": [],
        "url_preview_enabled": False,
        "dynamic_thumbnails": True,
        "enable_metrics": False,
        "rc_message": {"per_second": 100, "burst_count": 100},
        "rc_media_create": {"per_second": 100, "burst_count": 100},
    })
    path.write_text(yaml.safe_dump(config))
    with (run_dir / "startup.log").open("wb") as log, requests.Session() as http:
        http.trust_env = False
        proc = subprocess.Popen(command, cwd=run_dir, stdout=log, stderr=subprocess.STDOUT)
        try:
            for attempt in range(120):
                if proc.poll() is not None:
                    detail = (run_dir / "startup.log").read_text()[-2000:]
                    raise RuntimeError(f"Synapse failed during startup: {detail}")
                try:
                    resp = http.get(base + "/_matrix/client/versions", timeout=1)
                    if resp.ok:
                        break
                except requests.ConnectionError:
                    pass
                time.sleep(0.25)
            else:
                raise RuntimeError("Loopback homeserver did not become ready")
            yield base, http, resp.json()["versions"], Path(config["database"]["args"]["database"])
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()


def call(http, base, method, path, *, token=None, headers=None, **kwargs):
    fields = dict(headers or {})
    if token:
        fields["Authorization"] = "Bearer " + token
    resp = http.request(method, base + path, headers=fields, timeout=30, **kwargs)
    if not resp.ok:
        raise RuntimeError(f"{method} {path}: {resp.status_code} {resp.text[:600]}")
    return resp


def register(http, base, name):
    payload = {"username": name, "password": secrets.token_urlsafe(32),
               "auth": {"type": "m.login.dummy"}}
    return call(http, base, "POST", CLIENT + "/register", json=payload).json()


def details(data):
    with Image.open(io.BytesIO(data)) as img:
        return {"sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data),
                "width": img.width, "height": img.height, "format": img.format,
                "detected_mime": Image.MIME[img.format]}


def synced_event(http, base, room_id, event_id, since, receiver):
    for attempt in range(20):
        snapshot = call(http, base, "GET", CLIENT + "/sync", token=receiver["access_token"],
                        params={"since": since, "timeout": 1000}).json()
        since = snapshot["next_batch"]
        room = snapshot.get("rooms", {}).get("join", {}).get(room_id, {})
        for event in room.get("timeline", {}).get("events", []):
            if event["event_id"] == event_id:
                return event, since
    raise RuntimeError(f"Receiver did not observe {event_id}")


def save_wire_image(response, out_dir, name, path):
    props = details(response.content)
    ext = {"PNG": "png", "JPEG": "jpg", "WEBP": "webp"}[props["format"]]
    filename = f"{name}.{ext}"
    (out_dir / filename).write_bytes(response.content)
    mime = response.headers["Content-Type"].split(";")[0]
    if mime != props["detected_mime"]:
        raise RuntimeError(f"Detected image and HTTP Content-Type differ for {filename}")
    return {"file": filename, "requested_path": path, "http_status": response.status_code,
            "http_mime": mime, **props}


def transfer(image_path, out_dir, http, base, sender, receiver, room_id, since, db_path):
    raw = image_path.read_bytes()
    src = details(raw)
    upload = call(http, base, "POST", "/_matrix/media/v3/upload", token=sender["access_token"],
                  params={"filename": image_path.name}, headers={"Content-Type": src["detected_mime"]},
                  data=raw)
    uri = upload.json()["content_uri"]
    encoded_room = quote(room_id, safe="")
    content = {"body": image_path.name, "msgtype": "m.image", "url": uri,
               "info": {"w": src["width"], "h": src["height"], "size": src["bytes"],
                        "mimetype": src["detected_mime"]}}
    event_id = call(http, base, "PUT", f"{CLIENT}/rooms/{encoded_room}/send/m.room.message/{secrets.token_hex(12)}",
                    token=sender["access_token"], json=content).json()["event_id"]
    event, since = synced_event(http, base, room_id, event_id, since, receiver)
    if event["sender"] != sender["user_id"] or event["content"] != content:
        raise RuntimeError("Room event did not round-trip exactly")
    server, media_id = event["content"]["url"].removeprefix("mxc://").split("/")
    if server != SERVER_NAME:
        raise RuntimeError("External media forbidden in local test")
    media = f"{quote(server, safe='')}/{quote(media_id, safe='')}"
    orig_path = f"{MEDIA}/download/{media}"
    downloaded = call(http, base, "GET", orig_path, token=receiver["access_token"])
    original = save_wire_image(downloaded, out_dir, image_path.stem + "-original", orig_path)
    if downloaded.content != raw or src["sha256"] != original["sha256"]:
        raise RuntimeError("Source and Matrix-delivered original differ")
    previews = {}
    for width in WIDTHS:
        height = math.ceil(width * src["height"] / src["width"])
        thumb_path = f"{MEDIA}/thumbnail/{media}?width={width}&height={height}&method=scale"
        thumb = call(http, base, "GET", thumb_path, token=receiver["access_token"])
        previews[str(width)] = save_wire_image(thumb, out_dir, f"{image_path.stem}-{width}", thumb_path)
    with sqlite3.connect(f"file:{db_path}?mode=ro", uri=True) as db:
        db.row_factory = sqlite3.Row
        sql = ("SELECT thumbnail_width, thumbnail_height, thumbnail_length, thumbnail_method, thumbnail_type "
               "FROM local_media_repository_thumbnails WHERE media_id = ? ORDER BY thumbnail_width, thumbnail_height")
        server_rows = [dict(row) for row in db.execute(sql, (media_id,))]
    for bound, preview in previews.items():
        if preview["width"] != min(int(bound), src["width"]):
            raise RuntimeError("Returned image width differs from the requested scale bounds")
        if not any(row["thumbnail_width"] == int(bound) and row["thumbnail_method"] == "scale" and
                   row["thumbnail_length"] == preview["bytes"] and
                   row["thumbnail_type"] == preview["http_mime"] for row in server_rows):
            raise RuntimeError("Returned preview lacks a matching homeserver media-repository record")
    return {"source": {"file": image_path.name, **src}, "upload_status": upload.status_code,
            "received_event": {k: event[k] for k in ("event_id", "sender", "origin_server_ts", "type", "content")},
            "original": original, "original_verified_bitwise": True, "thumbnails": previews,
            "synapse_thumbnail_database_rows": server_rows}, since


def smoke_source(folder):
    path = folder / "smoke.png"
    image = Image.new("RGB", (1234, 900), "white")
    draw = ImageDraw.Draw(image)
    for x in range(0, image.width, 17):
        draw.line((x, 0, x, image.height), fill=(x % 256, 61, 141), width=5)
    image.save(path)
    return path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=Path("../screen"))
    parser.add_argument("--output", type=Path, default=Path("rerun"))
    parser.add_argument("--smoke", action="store_true")
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(exist_ok=True, parents=True)
    start = utc_now()
    with tempfile.TemporaryDirectory(dir=output, prefix=".matrix-transient-") as temp:
        run_dir = Path(temp)
        images = ([smoke_source(run_dir)] if args.smoke else
                  [args.input / f"page-{i:02}.png" for i in range(1, 7)])
        for path in images:
            if not path.is_file():
                raise FileNotFoundError(path)
        with homeserver(run_dir) as (base, http, protocols, db_path):
            sender, receiver = [register(http, base, name) for name in ("sender", "receiver")]
            room_id = call(http, base, "POST", CLIENT + "/createRoom", token=sender["access_token"],
                           json={"preset": "private_chat", "visibility": "private",
                                 "creation_content": {"m.federate": False},
                                 "invite": [receiver["user_id"]]}).json()["room_id"]
            call(http, base, "POST", CLIENT + "/join/" + quote(room_id, safe=""),
                 token=receiver["access_token"], json={})
            since = call(http, base, "GET", CLIENT + "/sync", token=receiver["access_token"]).json()["next_batch"]
            rows = []
            for path in images:
                row, since = transfer(path, output, http, base, sender, receiver, room_id, since, db_path)
                rows.append(row)
                print("Verified", path.name, flush=True)
            receipt = {
                "schema": 1, "started_utc": start, "finished_utc": utc_now(),
                "scope": "Self-hosted Matrix Synapse on IPv4 loopback. Two temporary accounts. CLIs use Matrix client-server HTTP API; no graphical client or third-party service.",
                "source_attribution": ("Self-generated stripe test pattern" if args.smoke else
                                       "Project-created webpage screenshots supplied as page-01.png through page-06.png; a single sender uploaded each file."),
                "derivative_attribution": "Authenticated Synapse media repository generated scale thumbnails from the uploaded image. Output files preserve the received HTTP response bytes.",
                "python_version": sys.version.split()[0],
                "packages": {pkg: version(pkg) for pkg in ("matrix-synapse", "Pillow", "Twisted", "requests", "PyYAML")},
                "sqlite_version": sqlite3.sqlite_version, "matrix_api_versions": protocols,
                "server_name": SERVER_NAME, "room_id": room_id, "room_federation_enabled": False,
                "sender": sender["user_id"], "receiver": receiver["user_id"],
                "receive_method": "Receiver-authenticated incremental /_matrix/client/v3/sync",
                "config": {"bind_addresses": ["127.0.0.1"], "dynamic_thumbnails": True,
                           "thumbnail_method": "scale", "width_bounds": list(WIDTHS),
                           "height_bounds": "ceil(width_bound * source_height / source_width)",
                           "database": "SQLite"},
                "images": rows,
            }
            (output / "matrix-receipt.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
