"""Measure this repository's public directory rankings against the published baseline."""

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
REPO = "patshin/pixel-perfect-ui-clone"
SKILL = "pixel-perfect-ui-clone"


def read_json(url, headers=None):
    request = Request(url, headers={"User-Agent": "pixel-perfect-ui-clone-discovery", **(headers or {})})
    with urlopen(request, timeout=20) as response:
        return json.load(response)


def position(row):
    if "error" in row:
        return "Unavailable"
    if row["position"] is None:
        return f"Absent in {row['returned']}"
    return f"#{row['position']} of {row['returned']}"


def main():
    baseline = json.loads((ROOT / "docs/discovery-eval.json").read_text())["directoryQueryBaseline"]
    report = {"checkedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
              "baselineAt": baseline["checkedAt"], "repository": REPO, "results": []}
    try:
        token = os.getenv("GH_TOKEN")
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        report["stars"] = read_json(f"https://api.github.com/repos/{REPO}", headers)["stargazers_count"]
    except (OSError, ValueError, KeyError) as error:
        report["starsError"] = str(error)
    for prior in baseline["results"]:
        row = {"query": prior["query"], "url": prior["url"]}
        try:
            skills = read_json(row["url"])["skills"]
            if not isinstance(skills, list):
                raise ValueError("Unexpected search response")
            matches = [i for i, skill in enumerate(skills, 1)
                       if skill.get("source") == REPO and SKILL in (skill.get("skillId"), skill.get("name"))]
            row.update(returned=len(skills), position=next(iter(matches), None))
        except (OSError, ValueError, KeyError) as error:
            row["error"] = str(error)
        report["results"].append(row)
    print(json.dumps(report, indent=2, ensure_ascii=False))

    if summary := os.getenv("GITHUB_STEP_SUMMARY"):
        lines = ["## Public discovery", "", f"Observed at {report['checkedAt']}. "
                 f"GitHub stars: {report.get('stars', 'unavailable')}.", "",
                 "| skills.sh query | Dec 10 baseline | This run |", "| --- | --- | --- |"]
        for prior, row in zip(baseline["results"], report["results"]):
            lines.append(f"| [{row['query']}]({row['url']}) | {position(prior)} | {position(row)} |")
        lines.extend(["", "The first 100 returned entries are sampled. Each position is specific to this query and observation.", ""])
        with open(summary, "a", encoding="utf-8") as out:
            out.write("\n".join(lines))


if __name__ == "__main__":
    main()
