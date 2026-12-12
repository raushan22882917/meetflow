# Licensing

## This project
MeetFlow is released under the **PolyForm Noncommercial License 1.0.0**. See [LICENSE](../LICENSE). Copyright (c) 2026 Raushan Kumar. Anyone may use, run and modify it for non-commercial purposes. Using it to build or operate a commercial product or service requires a separate written licence from the author. Third-party dependencies keep their own (permissive) licences, listed below.

## Dependencies
All 373 production packages are under permissive licences (MIT, Apache-2.0, ISC, BSD, and a few others). The full list is in [THIRD_PARTY_LICENSES.md](../THIRD_PARTY_LICENSES.md). Notes:
- The Geist font is under the SIL Open Font License, which permits bundling in applications.
- One package is dual-licensed `MIT OR GPL-3.0-or-later`; the MIT option applies.

## Services and trademarks
The PolyForm licence covers the project's own code only. Google, Gemini, Vertex AI, Slack, Jira, Notion and other names are trademarks of their owners. Using their APIs is governed by their terms and your own accounts and keys, which are not included.

## Regenerating the third-party list
```bash
npm ls --omit=dev --all --parseable | sort -u > prod-paths.txt
# then read "license" from each package.json in that list and rewrite THIRD_PARTY_LICENSES.md
```
Re-check before each release that no new package carries a copyleft licence (GPL, AGPL) or a non-commercial restriction.

## Contributions
By submitting a contribution you agree it is licensed under the same PolyForm Noncommercial License 1.0.0, and that the author may also relicense it commercially.
