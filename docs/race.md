# A receipt can be missing and a credit can still arrive

[Open the experiment](https://aegis-veriledger.finitekoala65.chatgpt.site/#race) · [Browser model](../core/race.mjs) · [Provider](../scripts/provider.mjs) · [Fault driver](../scripts/drill.mjs)

A finance reviewer authorizes one $4,500 credit against INV-1048. The client has no acknowledgement after 2.5 seconds. The posting register is accurate at the instant it returns empty. That observation says nothing about a request delayed before the write.

## Reproduce a counterexample

Leave the original arrival at seven seconds. Select **Amount changed**. The retry arrives at four seconds carrying $4,800 under the original key. The second extraction is a deliberately injected input error. Inspect each event in the log.

| Scenario at 7s | Blind retry | Same key | Key + approval check |
| --- | ---: | ---: | ---: |
| Late original | $9,000 | $4,500 | $4,500 |
| Approval withdrawn | $9,000 | $4,500 | $0 |
| Re-approved | $9,000 | $4,500 | $0 |
| Amount changed | $9,300 | $4,800 | $4,500 |

These amounts are gross credits in a synthetic ledger. The key-only provider deduplicates correctly and rejects a changed payload **after a receipt exists**. It cannot infer what the human approved before that first insert. Binding the approved amount at the provider closes that gap.

Now set the original to one second and choose **Approval withdrawn**. The receipt is visible at 2.5s and every strategy skips the retry. A valid $4,500 posting precedes withdrawal. It needs separate review. In the [recovery lab](https://aegis-veriledger.finitekoala65.chatgpt.site/#recovery), choose a revoked-policy case to explore compensation and the impact on human edits.

## Run it over HTTP

Run `npm run drill` with Node 24. The driver starts child processes on ephemeral loopback ports, creates a fresh SQLite database in the system temporary directory and removes it on exit. No external accounts or services are required.

| Experiment | Assertion enforced by the driver |
| --- | --- |
| Original held before transaction | An empty read and successful retry precede release of the first request. Both responses contain the same receipt. |
| Concurrent burst | 100 HTTP requests split between two processes yield one insert and 99 replays. A changed payload under that key is refused. |
| Withdraw and reissue | A delayed version 1 request cannot use version 3 approval, even though the active flag is true again. |
| Process failure | The only remaining server exits after COMMIT, before response headers. The client sees a transport error. A fresh process returns the stored receipt on retry. |
| Model comparison | All 32 schedules from the browser's guarded strategy match an independently implemented SQL transaction, comparing outcome and balance after each provider operation. |

A barrier signals when the first HTTP request has really arrived. This avoids depending on scheduler timing. The server's crash switch and release operation exist only in this loopback fixture. They are absent from the hosted application.

### Transaction boundary

Each operation has a stable ID bound to a single, fixed-currency adjustment. One SQLite writer transaction reads authoritative approval, looks for a receipt, compares version and integer cents, and conditionally inserts a credit. A matching replay returns the prior receipt even if policy changed later. That response is historical evidence and grants no new authority. A caller changing its key cannot address another approval unless the fixture explicitly provisions one.

The browser renders a deterministic schedule. It reads at 2.5s, withdraws at 3s when requested, optionally renews at 3.5s, and retries at 4s if the read was empty. Withdrawal wins a tie with delivery. The original wins a tie with retry. The other schedules vary original delivery from 1s through 8s. Select any row to inspect the balance up to that event or export the full trace as JSON.

The [bounded test](../tests/race.test.mjs) also enumerates 55,986 non-empty sequences through length six from a six-event alphabet. A separate rule checks the first delivery that was eligible when it arrived. The alphabet includes withdrawal, renewal, deliveries for three versions and one incorrect amount. The count includes repeated events and equivalent states.

### What this establishes

The experiment tests retries at a provider that owns the authorization and the effect in the same transactional store. The two processes share a disk. There is no network partition between independent databases, multi-region consensus, live ERP or payment processor. If another service controls policy, the application would need an equivalent atomic contract at the point of effect. If it has neither finality nor safe replay, the correct next step is to hold the case and reconcile manually.

The [evidence planner](design.md#decision-model) addresses a different stage, after finality. A missing receipt in the race cannot be fed to that planner as a final absence.

