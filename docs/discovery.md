# Thirty days of discovery and adoption

On December 9, 2026 the public repository started at **0 stars**. Reaching **100,000** by January 8, 2027 would take about **3,333 net new stars per day**. At assumed visitor-to-star ratios of 2%, 5% and 10%, that corresponds to 5 million, 2 million and 1 million qualified visitors respectively. These scenarios are planning arithmetic. The actual conversion rate is unknown.

| Window | Experiment | Decision |
| --- | --- | --- |
| Days 1–7 | Give new users two entry points: a working screenshot reconstruction or a wrong-number case. Record GitHub visitors and referrals, directory search presence and voluntarily reported first runs. | Fix installation first if two independent users hit the same issue. |
| Days 8–14 | Obtain original, shareable application screens from two independent maintainers. Keep a second state hidden during implementation. Publish code, comparison policy, failures and time spent. | Prioritize cases where another developer can reproduce the result. |
| Days 15–21 | With each community’s permission, share its most relevant case in the local language. Start with frontend testing, coding-agent workflows and data-heavy UI. | Compare qualified visits and successful reproductions by channel. |
| Days 22–30 | Ship the most commonly reproduced fix. Repeat the original search panel and publish the before/after readout. | Report net stars, visits by consistent date window, independent installs and repeat use separately. |

## December 10 discovery experiment

The GitHub cover now introduces the tool to a first-time visitor. Both language editions link directly to an interactive screenshot-to-HTML tutorial with a downloadable input, editable output and a held-out state. Each tutorial can be shared independently. The decimal regression remains a technical case study.

Before publishing this edition, the exact-name query returned the project first out of two skills.sh results. Four non-branded queries returned 100 entries each and none contained this repository. The [raw query baseline](discovery-eval.json) records the phrases, result counts, lookup URLs and timestamp. Re-run the same four queries before attributing any change to the release.

Each [public site verification](https://github.com/patshin/pixel-perfect-ui-clone/actions/workflows/verify-public-pages.yml) now publishes the current star count and a query-by-query comparison in its run summary. To repeat the observation from a checkout, run `python3 scripts/measure-discovery.py`. It reads public endpoints, does not install the skill and distinguishes a missing result from a failed lookup.

For week one, give an independent developer the PNG and brief, and ask them to try their own agent. Count only voluntary reports that identify a host and an actual outcome. Compare the tutorial and installation guide as entry points using available GitHub referrals. First validate repeatable use, then share the strongest independently reproduced case.

## Baseline

Five unbranded queries in English and Chinese returned no links to this project on December 9. The [question panel](discovery-eval.json) contains the exact queries. One separate blinded six-tool routing session selected the skill on 14/14 positive cases, triggered on 0/11 negative cases, and requested clarification on 5/5 ambiguous cases. All 30 were shuffled in one fresh session. Public retrieval, installed-agent selection and recommendation by other models require separate measurements. No A/B baseline was run.

The [directory detail page](https://www.skills.sh/patshin/pixel-perfect-ui-clone/pixel-perfect-ui-clone) was accessible and the public installation was exercised. The first exact-name lookup did not return the owner. On December 10 the [same query](https://www.skills.sh/api/search?q=pixel-perfect-ui-clone&limit=100) returned this skill first among two results. A fresh project install matched all 34 published file digests. Recheck detail, name search and installation separately. Capture GitHub traffic on days 1, 7, 14, 21 and 30, retaining date windows. Daily unique visitor counts cannot be summed into unique monthly people. Record maintainer test installs separately.

[GitHub traffic guide](https://docs.github.com/en/repositories/viewing-activity-and-data-for-your-repository/viewing-traffic-to-a-repository) · [Google guidance for AI search](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)
