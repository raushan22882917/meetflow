# Licensing

## This project
MeetFlow (Notemaker) is released under the **MIT License**. See [LICENSE](../LICENSE). Copyright (c) 2026 Raushan Kumar. You may use, copy, modify, merge, publish, distribute, sublicense and sell it, provided the copyright notice and licence text stay with all copies.

## Dependencies
All 373 production packages are under permissive licences (MIT, Apache-2.0, ISC, BSD, and a few others). The full list is in [THIRD_PARTY_LICENSES.md](../THIRD_PARTY_LICENSES.md). Notes:
- The Geist font is under the SIL Open Font License, which permits bundling in applications.
- One package is dual-licensed `MIT OR GPL-3.0-or-later`; the MIT option applies.

## Services and trademarks
The MIT licence covers the code only. Google, Gemini, Vertex AI, Slack, Jira, Notion and other names are trademarks of their owners. Using their APIs is governed by their terms and your own accounts and keys, which are not included.

## Regenerating the third-party list
```bash
npm ls --omit=dev --all --parseable | sort -u > prod-paths.txt
# then read "license" from each package.json in that list and rewrite THIRD_PARTY_LICENSES.md
```
Re-check before each release that no new package carries a copyleft licence (GPL, AGPL) or a non-commercial restriction.

## Contributions
By submitting a contribution you agree it is licensed under the MIT License.
