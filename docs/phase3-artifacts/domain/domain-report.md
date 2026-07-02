# Hermes Domain Benchmark — adapter → structured opportunity records

- Started: 2026-07-02T22:19:07.520Z · Crawler fingerprint: `git:3cee9444f3210e5fe48815a454698a9aa24777c6`
- SEPARATE track from the generic 118-URL benchmark. Measures structured commercial intelligence (rows/fields/pagination/docs/provenance), NOT raw page content.
- Firecrawl appears only as CONTEXT (raw page text on the same URL); it is not scored against the adapter.

## Structured extraction quality (Hermes adapters)
| source | status | records | row recall | field recall (avg) | pagination complete | doc-link recall | provenance | ISO dates | wall | access |
|---|---|---|---|---|---|---|---|---|---|---|
| adgpg-api | ready | 116/≥80 | 1 | 1 | true | — | 1 | 1 | open | {"tender":"api"} |
| bahrain-public | ready | 30/≥20 | 1 | 1 | false | — | 1 | 1 | open | {"tender":"render","award":"fetch"} |
| bahrain-awarded-docs | ready | 124 | 1 | 1 | false | 1 | 1 | — | open | {"tender":"render","award":"fetch"} |
| ashghal | pending | 0 | 0 | 0 | n/a | — | 0 | — | — | — |

## Per-field recall
- **adgpg-api**: referenceNumber=1, title=1, buyer=1, closingDate=1, detailUrl=1
- **bahrain-public**: referenceNumber=1, title=1, buyer=1, closingDate=1, detailUrl=1
- **bahrain-awarded-docs**: title=1

## Firecrawl context (raw page content on the same human URL — informational, NOT a score)
| source | firecrawl acquired | challenge | adapter refs found in raw text |
|---|---|---|---|
| adgpg-api | false | false | 0/116 |
| bahrain-public | true | false | 0/30 |
| bahrain-awarded-docs | true | false | 0/0 |
| ashghal | (skipped) | — | — |

> Interpretation: Hermes adapters emit normalized records with per-field provenance and (for ADGPG) a complete, no-silent-cap walk. Firecrawl returns page content; the "refs found in raw text" column shows how much of the structured opportunity signal survives as plain text — typically far less than the adapter captures as fields. This is a DOMAIN result and must not be used to adjust the generic crawler comparison.

## Warnings / notes
- adgpg-api: TenderCount=116 collected=116 countStable=true complete=true
- ashghal: Ashghal adapter not yet built — reported pending, per spec ('Ashghal when complete').
