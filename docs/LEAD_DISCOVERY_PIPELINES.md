# Lead Discovery Pipelines (Phase 6)

`src/leads/discovery/` + `src/leads/acquire.ts` (live AcquireFn bridging the intel boundary onto
the native crawler; records per-source outcomes; reads raw HTML from `rawHtmlPath` per the
no-raw-HTML-payload invariant).

- **A/B/C registers & portals:** `runPortalDiscovery` (adapters → OpportunityPackages + Buyer/
  Tender entities + PUBLISHES edges; disclosed pagination). Non-adapter official sources are
  probed by recon and registered for coverage.
- **D company websites:** `runCompanyEnrichment` = intel `companyResearchPipeline` → profile →
  Company/Service/Certification/Geography/ContactRoute entities with site-document provenance.
- **E news/trade media:** `runNewsSweep` probes real feed paths, clusters via the intel news
  pipeline, extracts CommercialEvents → company candidates (secondary tier, must be re-verified
  before backing anything official).
- **F search engines:** `search.ts` provider interface; DISABLED default that says so explicitly.
  Pointers → crawler retrieval → the retrieved official page is the evidence. Snippets never are.
- **G LinkedIn/social:** `linkedin.ts` policy gate — public company URL from the company's own
  site or operator input; everything else becomes a HumanReviewQueue item. No authenticated
  automation code paths exist.
- **Operator catalogue:** `loadOperatorCatalogue` ingests the TenderReady domain index as
  operator-provenance candidates (operator_assumed tier until re-verified).
