# PsykoAI — fase 1

PsykoAI 0.1 is a local lookup interface, not a language model or personal advice service. It reads the three public catalogs already shipped with Psyko: theories, phenomena and reflection tools. Records keep original IDs and types and link to their existing detail views. Theory detail views expose the registered sources and limitations. No external request or private store is needed for lookup. No query is logged or persisted.

## Integration boundary

AHA Knowledge Engine describes a future source-aware retrieval system in AHA-EchoNet/AHA-AI README.md (commit 4eac4d6f437467f7b4612bdf0f11ebe4cfb5ac40). A verified service endpoint and model are not established by that document. Do not call an assumed API. Before importing content into AHA, verify rights and provenance per record; source registration does not authorize copying or training on linked texts. Keep public educational retrieval separate from personal reflection data, screening, goals and backups. Require explicit scope and consent before any later optional personal-context feature, and test that no private records cross the boundary. A future generated-answer layer must cite retrieved evidence, abstain when unsupported, and avoid personal diagnosis or clinical decisions. Evaluate retrieval separately from model learning.

## Phase 0.2: traceable retrieval

The index now includes academy modules (four public catalogs, 83 entries at implementation). The lookup accepts a limited set of Norwegian definition-question prefixes; it does not interpret arbitrary natural-language questions. Each result identifies its catalog path and original record ID. Theory and academy cards display up to three registered references and their original support annotations; academy citations refer to the linked theory, not independent verification of the module. No new claims are generated. No external source is fetched. Rights, precise catalog revisions and per-record eligibility must still be verified before cross-repository ingestion. No AHA API integration is implied.
