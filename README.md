# AEGIS · Invoice recovery lab

[Open the live sandbox](https://aegis-veriledger.finitekoala65.chatgpt.site) · [Run the experiment](#reproduce-it) · [Inspect the verifier](core/verify.mjs) · [Read the design](docs/design.md)

An invoice exceeds its purchase order by **$4,500**. A reviewer approves a credit. The ERP records it, but the reply disappears. Should the agent retry? What if the approval was revoked or a person changed the invoice priority in the meantime?

AEGIS lets you inspect the bill, inject a failure and see which records would settle the decision. Its planner can stop gathering evidence as soon as **all remaining histories agree on the correction**.

![A timed-out adjustment resolved with two reads and one preserved credit](docs/replay.svg)

## Try it in 90 seconds

1. Open **INV-1048**. Select the highlighted surcharge, inspect the contract citation and open **View SQL**. The invoice is $42,500 and PO-1088 allows $38,000.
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
| Recovery | Finite-horizon query planning, paired counterexamples for ambiguous cases and an independent transition checker. |
| Writes | A per-run append-only ledger with a unique revision and a unique posting effect. Replays return the original receipt. |
| Hosting | The public deployment uses a Worker and D1. The portable build here runs the same application components and service logic on Node and SQLite. |

## Reproduce it

Use Node.js 24 and Python 3.10 or later. The audit checker uses the Python standard library. The app itself runs on Node alone.

```sh
npm ci --ignore-scripts
npm test
npm run build
node scripts/smoke.mjs
npm start
```

Open [localhost on port 8080](http://127.0.0.1:8080). The portable server defaults to loopback and stores its ledger in `sandbox.sqlite`. Set `DB_PATH` to change that location. The [Dockerfile](Dockerfile) also builds the UI and ships a non-root runtime with storage at `/data`.

```sh
docker build -t aegis .
docker run --rm -p 127.0.0.1:8080:8080 -v aegis-data:/data aegis
```

**Optional local LLM.** Run a tool-capable Ollama model on the same machine, then start the portable app with `OLLAMA_MODEL=qwen3 npm start` or set the environment variable to your installed model name. Under **Contract retrieval → Model**, choose **Ask local model**. The model can request one fixed clause and draft a review question. Unknown tools and unexpected arguments fail closed. This optional service is off on the public site. The model boundary tests use a test double.

## Check a receipt outside the app

After **Verify & apply plan**, choose **View invoice → Export audit JSON**. Use the downloaded file with the standalone [Python checker](scripts/check_audit.py).

```sh
python3 scripts/check_audit.py INV-1048-audit.json
```

It recalculates the amount with Decimal, replays evidence and budget consumption, checks the revision and verifies the final credit and priority across every compatible history. This tests internal consistency. An altered but internally consistent history requires independent source authentication to detect. The [cross-language tests](tests/audit.test.mjs) exercise all five faults and change the stored balance by one cent to verify rejection.

## Results and limits

Select **Evaluation → Run benchmark** or run `npm run bench`. The [checked-in results](core/results.json) cover 2,240 **synthetic combinations per strategy**, crossing eight latent states, eight masks, five availability configurations and seven query budgets. Each combination has equal weight. These are repeated conditions on a small model.

| Strategy | Resolved correctly | Unsafe | Held | Lookup units |
| --- | ---: | ---: | ---: | ---: |
| Blind retry | 560 | 1,680 | 0 | 0 |
| Wait for evidence | 420 | 0 | 1,820 | 0 |
| Fixed lookup order | 1,456 | 0 | 784 | 2,664 |
| Adaptive lookup | **1,536** | **0** | 704 | **2,372** |

With the same verifier, adaptive search resolved **80 additional cases** and used **292 fewer lookup units** than the fixed order. Units are illustrative costs, not seconds or dollars. The adaptive method held 704 cases. The zero unsafe count depends on truthful, final observations and the modeled transitions.

The separate clause-routing check matched **28 of 30** hand-written phrases. The router abstained on “urgent project uplift” and “billed twice”. This is a small developer-authored regression set. OCR quality, human acceptance, customer savings and performance on external invoices remain unmeasured.

## Scope

This is a public research sandbox with fictional records. No banking system, external ERP, email service or live payment rail is connected. Anyone can start a fresh reviewer or analyst demonstration. Access checks bind actions to that run. These role simulations do not establish a person's identity. Confirmed import fields and audit events are stored on the demo server. Original PDF bytes and full OCR output stay in the browser.

For a production integration, the hardest assumption is **final absence**. If the original operation could still arrive, a missing receipt is insufficient evidence to retry. See the [trust boundaries and failure cases](docs/design.md#trust-boundaries).

