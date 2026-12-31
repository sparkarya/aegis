# AEGIS · Can an invoice agent safely retry a $4,500 credit?

<!-- [![Verify AEGIS](https://github.com/sparkarya/aegis/actions/workflows/verify.yml/badge.svg)](https://github.com/sparkarya/aegis/actions/workflows/verify.yml) -->

[Watch 90-sec walkthrough](https://youtu.be/zToWXI7x3cU) · [Run the 30-second demo](https://aegis-gvmz.onrender.com/#race) · [Review an invoice](https://aegis-gvmz.onrender.com/) · [See the evaluations](https://aegis-gvmz.onrender.com/#evaluation) · [Inspect the transaction](scripts/provider.mjs)
[Run the 30-second demo](https://aegis-gvmz.onrender.com/#race) · [Review an invoice](https://aegis-gvmz.onrender.com/) · [See the evaluations](https://aegis-gvmz.onrender.com/#evaluation) · [Inspect the transaction](scripts/provider.mjs)

An invoice exceeds its purchase order by **$4,500**. A reviewer approves a credit. The first request times out and the posting register is empty. Should the agent retry?

**Try this first.** Open [Retry race](https://aegis-gvmz.onrender.com/#race) and choose **Replay race**. A delayed original and a blind retry post **$9,000**. Reusing a key keeps the credit at $4,500. Now select **Amount changed**. When a mistaken $4,800 retry arrives first, the key preserves the wrong amount. A provider that checks the approved amount inside its transaction rejects that retry and accepts the original.

## Evidence you can reproduce

| Question | Result in this sandbox | Reproduce |
| --- | --- | --- |
| What if two servers accept the same operation? | 100 concurrent HTTP requests produced one credit, 99 replays and one receipt across two processes sharing SQLite. | [npm run drill](docs/race.md) |
| What if the server exits after commit? | A fresh process returned the saved receipt. All 32 guarded schedules in the browser also matched the local SQL provider step by step. | [Fault driver](scripts/drill.mjs) |
| What if the model misreads a scan? | On 17 synthetic scans, re-reading uncertain order numbers increased complete matches from 2 to 9. Eight cases needed manual input. | [npm run ocr](core/ocr-results.json) |
| How much evidence is enough? | In 2,240 synthetic conditions, adaptive lookup resolved 80 more cases than fixed order using 292 fewer lookup units. | [npm run bench](#results-and-limits) |

The site runs a **browser simulation** for the delivery race and a server-backed sandbox for invoice review. The separate HTTP drill starts real local processes. No customer records or external payments are involved.

## After the credit arrives

When the register is final, a second question remains. Should a recovered posting be kept or reversed, and does a later human edit depend on it? The planner stops gathering evidence when **all remaining histories agree on the correction**.

![A timed-out adjustment resolved with two reads and one preserved credit](docs/replay.svg)

## Try it in 90 seconds

1. Open **[INV-1048](https://aegis-gvmz.onrender.com/)**. Select the highlighted surcharge, inspect the contract citation and open **View SQL**. The invoice is $42,500 and PO-1088 allows $38,000.
2. Select **Test recovery** and leave **Reply lost after commit** selected. Choose **Approve & inject fault**. The simulated ERP and the reviewer now have different information.
3. Read the posting register and the approval register. The plan keeps the original credit and the human priority edit. Two histories still fit the evidence. They agree, so the operator need not answer another question.
4. Choose **Verify & apply plan** and **Retry same request**. Inspect **Audit trail**. The previous receipt returns without a second credit.
5. Choose **New run**. Switch between the two policy-revocation cases. Both require a reversal. Only the dependent edit needs reassessment. Reduce the evidence budget to make the engine abstain.

To test OCR, choose **Import PDF → Try a sample scan**. The [one-page fixture](public/sample-scan.pdf) has no selectable text. A browser worker recognizes English text and marks candidate source locations. Check the proposed fields before comparison. Use synthetic documents only.

## What is running

| Part | Implementation |
| --- | --- |
| Document review | React and TypeScript, linked invoice, order and clause views, PDF.js and Tesseract.js. The six built-in cases use structured fixtures with a shared PDF and SVG layout. |
| Model | A small supervised multinomial naïve Bayes classifier retrieves a clause by charge description. The evaluation includes abstentions. Optional local Ollama tool use is described below. |
| Financial checks | Fixed parameterized SQL, integer minor units, vendor and currency checks, prior settlement reference and purchase-order ceiling. Imported amounts require manual review. |
| Retry race | A virtual clock compares blind retries, a stable key and an atomic approval check. The [two-process drill](docs/race.md) exercises the last protocol independently. |
| Recovery | Finite-horizon query planning, paired counterexamples for ambiguous cases and an independent transition checker. |
| Writes | A per-run append-only ledger with a unique revision and a unique posting effect. Replays return the original receipt. |
| Hosting | The public deployment runs the containerized Node and SQLite build on Render. The same application components and service logic also run locally via Node or Docker. |

## Reproduce it

Use Node.js 24 and Python 3.10 or later. The audit checker uses the Python standard library. The app itself runs on Node alone.

```sh
npm ci --ignore-scripts
npm test
npm run drill
npm run ocr
npm run build
node scripts/smoke.mjs
npm start
