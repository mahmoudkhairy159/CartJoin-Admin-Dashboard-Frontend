# Product publication review

Verified against the in-repository backend contract at `583f2492`, 18 November 2026.

Open a product's **Publication review** tab. The header identifies the owning
store and vendor independently of the global list filter. Compare the submitted
and current references, then inspect descriptions, images and variants in their
tabs. Publishing and returning a submission for correction require the dedicated
publisher permission and a 10–4000 character explanation.

Each command uses the inspected revision, content fingerprint and a retry UUID.
An interrupted identical retry retains that UUID. A conflict preserves the
explanation, blocks another command and requires explicit refresh and inspection.
Explanations survive tab changes in memory; leaving the detail page is guarded.
Refresh updates both review information and the product header. Withdrawal under
More requires confirmation, retains receipts and makes the offer inactive.

The corrections work queue uses actual Rejected/Invalidated receipts. Draft and
inactive status alone never prove rejection. Ordinary stock/price servicing is
separate from material catalog review. Existing purchase snapshots remain intact.

English/Arabic text, logical layout and server-returned action capabilities are
supported. Product/i18n regression: 64 tests passed; development and production
builds passed. Local browser verification covered stale approval after a tenant
correction, retained explanation, scoped owner links, history and withdrawal.
The wider roadmap and live provider activation remain separate work.
