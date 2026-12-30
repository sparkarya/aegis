# AEGIS design notes

## Why the recovery step matters

An idempotency key can identify a duplicate submission. A recovery decision also depends on what is permitted now. A credit may be present and no longer authorized. An operator may have selected the same priority either on independent grounds or in reliance on the old approval. Those two cases need different responses.

The demo separates these concerns. A small text classifier suggests the applicable contract section. Numeric rules compare an invoice with a fixed SQL lookup. A human decides whether to attempt the adjustment. If the reply is lost, a planner requests evidence and a separate verifier checks the proposed state transition.

```mermaid
flowchart TD
  A["Synthetic invoice or local scan"] --> B["Field review"]
  B --> C["Clause ranking"]
  B --> D["Bound order lookup"]
  C --> E["Currency and amount rules"]
  D --> E
  E -->|Uncertain| F["Manual review"]
  E -->|Eligible| G["Reviewer approval"]
  G --> H["Sandbox ledger"]
  H -->|Receipt| I["Audit view"]
  H -->|Timeout| J["Compatible histories"]
  J -->|Disagreement| K["Select evidence source"]
  K -->|Evidence| J
  K -->|Budget exhausted| F
  J -->|Agreement| L["Verify plan and revision"]
  L -->|Reviewer confirms| H
```

## Before the register is final

The [delivery experiment](race.md) tests the provider contract separately from the planner. The two processes share an approval table and a posting register in a single transactional database. The HTTP driver can delay a request before its write, race callers and stop a server between commit and reply. Browser simulations and executable tests use the same initial approval. Neither experiment sends a payment.

## Local document processing

The importer turns PDF text or Tesseract word boxes into rows, associates totals by alignment and cites the source of a clause suggestion. When a recognized order reference scores from 40 through 69, a second OCR pass reads its cropped word region. An identical reading may recover that candidate. Scores are heuristic, and repeated readings can be correlated. Conflicting amounts, unsupported orders and missing currency codes require user input. Only confirmed order, total and currency leave the browser. The register supplies a comparison vendor, so imports remain review-only.

## Decision model

Three binary facts define eight possible histories. An observation filters that set. One action has a posting component and a human-edit component.

| Receipt | Current approval | Posting action | Human priority |
| --- | --- | --- | --- |
| Posted | Valid | Keep | Preserve in either case |
| Absent | Valid | Post once | Preserve in either case |
| Posted | Revoked | Reverse | Preserve if independent, otherwise reopen |
| Absent | Revoked | Keep | Preserve if independent, otherwise reopen |

If the compatible histories disagree, the planner returns two witnesses requiring different actions. For example, a confirmed posting still leaves a choice between preserving it and reversing it until approval status is known.

The evidence planner examines each affordable tool. It partitions histories by that tool's answer, solves each smaller state recursively and memoizes results. It maximizes resolved histories and breaks ties by minimizing total query cost across those histories and the held ones. The budget is enforced on every path. The posting register and approval register cost one unit each. An archived pair and a human attestation each cost three. No query is recommended if all affordable continuations still end in a hold.

The fixed comparison reads the first affordable informative source in declaration order. With the posting register down and three units available, reading approval first can consume the unit needed to buy the archive. The adaptive strategy can choose the archive immediately.

The independent checker enumerates Boolean masks separately. It checks the incident ID, evidence, revision, count, posting preconditions and human edit. A certificate is inspectable intent tied to a snapshot. It is not a signature or proof of external history. A unique database key on run and revision prevents two simultaneous appends at the same revision. The effect key prevents a second simulated posting even if the planner is wrong.

## API

The portable server and public Worker both use `POST /api/lab` with JSON. Start an isolated run with the following body.

```json
{"op":"start","id":"INV-1048","role":"reviewer"}
```

Keep the returned token private. Pass it to later calls in the Authorization header as a Bearer token. The response also includes the state. Send the current revision as `rev` for each mutation. Start a separate run for the analyst role.

| Operation | Additional inputs | Effect |
| --- | --- | --- |
| read | None | Reconstruct state from the event stream |
| review | None | Flag an open case for manual review |
| flag | None | Record a simulated vendor flag |
| approve | request, fault, budget | Record a credit or simulate a timeout |
| query | source | Charge effort and append a source observation |
| withdraw | None | Simulate a late policy change |
| apply | request, cert | Recheck the recovery certificate against current evidence |
| export | None | Record an export and return the audit state |

Use a stable request ID, such as a UUID. Fault names are `none`, `lost`, `drop`, `changed`, `dependent` and `outage`. For a simulated timeout pass a budget of 1 through 6. The planner's next suggested source is `state.recovery.next`. Apply the returned `state.recovery.cert` with the original request ID. Reusing that ID after completion returns the prior receipt. A stale revision or rejected certificate returns HTTP 409.

## Trust boundaries

- Only the simulated provider can read the underlying posting effect. Demo settings choose the scenario. The planner sees the observations, budget and available sources. The fault selector is visible so a visitor can reproduce the result.
- The recovery lab fences each attempt before returning a timeout. A real system needs provider-supported idempotency, finality or fencing. A delayed original request and a missing receipt cannot safely be treated as final absence.
- The posting effect and its audit event share one SQLite row. A remote side effect would break that atomicity. A connector would need a durable intent record, stable external keys, receipts and reconciliation after crashes.
- The policy and attestation sources are fixture facts. Neither arbitrary missing dependencies nor dishonest witnesses are modeled. Reversals are compensating credits in a sandbox.
- The approval path is restricted to known structured fixtures. The operator can try both roles with new isolated runs. A role selector and random run credentials are insufficient for a production identity system. Production adoption would require authentication, tenant isolation, revocation, abuse controls, retention limits and external audit protection.
- The invoice set, clause examples and benchmark rubric were authored together. The evaluation measures behavior within that model. It provides no population-level estimate. The optional local LLM's text is advisory and excluded from the numeric score.

## Related work

[Rubrik Agent Rewind](https://www.rubrik.com/insights/ai-issues-take-control-with-rubrik-agent-rewind) is relevant prior art for agent recovery. [AWS Builders’ Library on idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) provides context for retry contracts. The AEGIS experiment isolates the cost of resolving uncertainty about an action and a later human edit. It does not compare commercial implementations or claim first invention.

