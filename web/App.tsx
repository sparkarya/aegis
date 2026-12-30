'use client';
import React, { useState, useEffect, useRef } from 'react';
import {
  Activity,
  ArrowDownToLine,
  BadgeCheck,
  BookOpenText,
  Braces,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  Database,
  Download,
  FileText,
  FileUp,
  Flag,
  FlaskConical,
  GitBranch,
  History,
  Inbox,
  Layers,
  LockKeyhole,
  Maximize,
  Minus,
  Moon,
  PanelLeft,
  Play,
  Plus,
  RefreshCcw,
  ScanLine,
  ShieldCheck,
  Sun,
  X,
  Zap,
  Scale,
  Search,
  UserRound,
  CircleAlert,
  CircleCheck,
  FileCheck2,
  Link2,
} from 'lucide-react';
import { cases, PO } from '../core/invoices.mjs';
import { clauses } from '../core/intelligence.mjs';
import { tools } from '../core/recovery.mjs';
import { faults } from '../core/service.mjs';
import scans from '../core/ocr-results.json';
import report from '../core/results.json';
import { paper, pdf } from './paper.mjs';
import Race from './Race';
import { parseUpload } from './upload.mjs';

const currency = (n: number, u = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: u }).format(n / 100);
const pct = (n: number) => +(n * 100).toFixed(1) + '%';
const src = 'https://github.com/sparkarya/aegis';
const labels = ['Invoice', 'Contract', 'Purchase order'];
const pages = ['Workspace', 'Recovery lab', 'Evaluation', 'Retry race'];
const navIcons = [PanelLeft, GitBranch, Activity, Zap];
const routes = ['', '#recovery', '#evaluation', '#race'];
function save(name: string, content: string, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
function Modal({ title, close, children }: any) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    return () => ref.current?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <div className="modalhead">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Sheet({ s, doc, choose, step, goto, upload }: any) {
  const [zoom, z] = useState(100);
  const [pg, setPg] = useState(0);
  const imported = upload && s.inv.imported && doc === 0;
  const missing = s.inv.imported && !upload && doc === 0;
  const drawn = paper({ ...s, clauses }, labels[doc]);
  const page = imported ? upload.pages[pg] : null;
  return (
    <section className="panel document">
      <div className="panelhead">
        <h2>
          <FileText /> Source documents
        </h2>
        <button
          title="Download document"
          aria-label="Download document"
          disabled={missing}
          className="icon"
          onClick={() =>
            imported
              ? save('source.pdf', upload.file, 'application/pdf')
              : save(s.inv.id + '-' + labels[doc] + '.pdf', pdf(drawn.ops), 'application/pdf')
          }
        >
          <Download />
        </button>
      </div>
      <div className="tabs">
        {labels.map((k, n) => (
          <button
            key={k}
            onClick={() => {
              choose(n);
              z(100);
              setPg(0);
            }}
            className={n === doc ? 'selected' : ''}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="canvas">
        <div style={{ width: zoom + '%' }} className="page">
          {missing ? (
            <div className="pad">
              <p>
                The locally opened document was cleared on refresh. Import it again to inspect the
                original. The sandbox keeps the confirmed fields only.
              </p>
            </div>
          ) : imported ? (
            <div style={{ position: 'relative' }}>
              <img src={page.img} alt="Local document" width="100%" />
              {page.boxes.map((b: any, n: number) => (
                <button
                  className="bbox"
                  key={n}
                  title={b.label}
                  onClick={() => goto(b.step)}
                  style={{ top: b.y + '%', left: b.x + '%', width: b.w + '%', height: b.h + '%' }}
                />
              ))}
            </div>
          ) : (
            <svg role="group" aria-label={labels[doc] + ' for ' + s.inv.id} viewBox="0 0 520 610">
              {drawn.ops.map((o: any, n: number) =>
                o.w ? (
                  <rect key={n} x={o.x} y={o.y} width={o.w} height={o.h} fill={o.fill} />
                ) : o.stroke ? (
                  <line
                    key={n}
                    x1={o.x}
                    y1={o.y}
                    x2={o.x2}
                    y2={o.y2}
                    stroke={o.stroke}
                    strokeWidth="4.4"
                  />
                ) : (
                  <text
                    key={n}
                    x={o.x}
                    y={o.y}
                    fontFamily="Inter,Arial"
                    fill={o.fill}
                    fontSize={o.size}
                    fontWeight={o.bold ? 650 : 450}
                    textAnchor={o.align ? 'end' : 'start'}
                  >
                    {o.t}
                  </text>
                ),
              )}
              {drawn.refs.map((r: any, n: number) => (
                <rect
                  key={n}
                  role="button"
                  aria-label={r.desc}
                  tabIndex={0}
                  rx="3"
                  className={'region ' + r.tone + (step === r.step ? ' focus' : '')}
                  onClick={() => goto(r.step)}
                  onKeyDown={(e) => {
                    if (['Enter', ' '].includes(e.key)) goto(r.step);
                  }}
                  x={r.x}
                  y={r.y}
                  width={r.w}
                  height={r.h}
                >
                  <title>{r.desc} · Show check</title>
                </rect>
              ))}
            </svg>
          )}
        </div>
      </div>
      <div className="toolrow">
        <span className="row">
          {imported && pg > 0 && (
            <button aria-label="Previous page" onClick={() => setPg(pg - 1)}>
              Prev
            </button>
          )}
          Page {pg + 1} of {imported ? upload.pages.length : 1}
          {imported && pg + 1 < upload.pages.length && (
            <button onClick={() => setPg(pg + 1)}>Next</button>
          )}
        </span>
        <div className="row">
          <button className="icon" title="Zoom out" disabled={zoom <= 75} onClick={() => z(zoom - 25)}>
            <Minus />
          </button>
          <span>{zoom}%</span>
          <button className="icon" title="Zoom in" disabled={zoom >= 200} onClick={() => z(zoom + 25)}>
            <Plus />
          </button>
          <button title="Fit to width" className="icon" onClick={() => z(100)}>
            <Maximize />
          </button>
        </div>
      </div>
    </section>
  );
}
function Trace({ s, step, go, details }: any) {
  const c = s.check,
    i = s.inv,
    o = c.order;
  const items = [
    {
      icon: ScanLine,
      title: i.imported ? 'Document import' : 'Invoice fields',
      text: i.imported ? 'Local extraction · unverified fields' : i.id + '  ·  ' + i.vendor,
      tag: 'Invoice',
      doc: 0,
    },
    {
      icon: Database,
      title: 'ERP lookup',
      text: (
        <>
          {i.po} <span className="sep">/</span> {currency(o.cents, o.unit)} approved
        </>
      ),
      tag: 'View SQL',
      doc: 2,
    },
    {
      icon: BookOpenText,
      title: 'Contract retrieval',
      text: c.clause ? (
        <>
          <span className="quote">{c.clause.body}</span>
        </>
      ) : (
        'No reliable match. A human must review the source.'
      ),
      tag: c.clause ? o.reference + '  ' + c.clause.id : 'Routing details',
      doc: 1,
    },
    {
      icon: Calculator,
      title: 'Amount check',
      text:
        c.delta === null ? (
          'Currencies differ. Calculation withheld.'
        ) : (
          <div className="math">
            <span>
              {currency(c.total, i.unit)} − {currency(o.cents, o.unit)}
            </span>
            <b className={c.delta > 0 ? 'negative' : 'positive'}>= {currency(c.delta, i.unit)}</b>
          </div>
        ),
      tag: 'Calculation',
      doc: 0,
    },
    {
      icon: ShieldCheck,
      title: 'Policy decision',
      text: c.eligible
        ? 'Approval required before posting a credit.'
        : c.rule === 'Matched'
          ? 'No discrepancy found.'
          : c.rule + ' · Refer to a reviewer.',
      tag: 'View rules',
      doc: 2,
    },
  ];
  return (
    <section className="panel trace">
      <div className="panelhead">
        <h2>
          <Activity /> Execution trace
        </h2>
        <span className="time">
          <Clock3 />
          {s.totalMs < 1 ? '<1' : s.totalMs.toFixed(1)} ms
        </span>
      </div>
      <div className="steps">
        {items.map(({ icon: Icon, title, text, tag, doc }, n) => (
          <div className={'step ' + (step === n ? 'active' : '')} key={title}>
            <div className="rail" />
            <button
              aria-label={'Locate ' + title}
              onClick={() => go(n, doc)}
              className={
                'node ' +
                (n === 3 && c.delta !== 0
                  ? 'alert'
                  : n === 4 && !s.result && c.rule !== 'Matched'
                    ? 'wait'
                    : '')
              }
            >
              <Icon />
            </button>
            <div>
              <button className="stepname" onClick={() => go(n, doc)}>
                {title}
              </button>
              <div className="description">{text}</div>
              <button
                className="inline"
                onClick={() => (n === 1 || n === 4 || n === 3 ? details(n) : go(n, doc))}
              >
                {n === 1 ? <Braces /> : n === 2 ? <Link2 /> : null}
                {tag}
                <ChevronRight />
              </button>
              {n === 2 && (
                <button className="inline ml" onClick={() => details(2)}>
                  Model
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
function Review({ s, open, run, lab, busy }: any) {
  const c = s.check,
    done = s.phase === 'done',
    pending = s.phase === 'pending',
    review = s.role === 'reviewer',
    active = s.phase === 'open',
    ok = c.rule === 'Matched';
  return (
    <section className="panel decision">
      <div className="panelhead">
        <h2>
          <ShieldCheck /> Review decision
        </h2>
        <button title="Access controls" className="icon" onClick={() => open('role')}>
          <LockKeyhole />
        </button>
      </div>
      <div className="decisionbody">
        <span className={'pill ' + (done || ok ? 'yes' : '')}>
          {done || ok ? <CheckCircle2 /> : <CircleAlert />}
          {done
            ? 'Resolved'
            : pending
              ? 'Receipt unknown'
              : !active
                ? 'Flagged'
                : ok
                  ? 'Matched'
                  : 'Needs review'}
        </span>
        <h3>
          {c.eligible
            ? 'Potential overbilling'
            : c.rule === 'Duplicate invoice'
              ? 'Already settled amount'
              : c.rule}
        </h3>
        <strong className="big">
          {c.delta === null
            ? '—'
            : currency(c.rule === 'Duplicate invoice' ? c.total : c.delta, s.inv.unit)}
        </strong>
        <p>
          {done
            ? 'Sandbox ledger reconciled. No money moved.'
            : pending
              ? 'The response was lost. Check the ledger before retrying.'
              : c.eligible
                ? 'A service charge exceeds the PO ceiling. No signed change order is on file.'
                : s.inv.imported
                  ? 'Total compared with the selected order. Vendor and terms need manual confirmation.'
                  : ok
                    ? 'The invoice matches the approved order.'
                    : 'Approval blocked. Review the document and the ERP record.'}
        </p>
        <div className="break">
          <div>
            <span>Invoice total</span>
            <b>{currency(c.total, s.inv.unit)}</b>
          </div>
          <div>
            <span>PO ceiling</span>
            <b>{currency(c.order.cents, c.order.unit)}</b>
          </div>
          <div>
            <span>Sandbox credit</span>
            <b>{pending ? 'Unknown' : currency(s.result?.net ?? 0)}</b>
          </div>
        </div>
        {review && active && c.eligible && (
          <>
            <button className="primary wide" onClick={lab}>
              <GitBranch /> Test recovery
            </button>
            <button className="border wide" onClick={() => open('approve')}>
              <Check /> Approve adjustment
            </button>
          </>
        )}
        {pending && (
          <button className="primary wide" onClick={lab}>
            <GitBranch /> Resume recovery
          </button>
        )}
        {done && (
          <button className="border wide" onClick={() => open('audit')}>
            <FileCheck2 /> Review receipt
          </button>
        )}
        {active && !ok && (
          <button className="plain wide" disabled={busy} onClick={() => run('review')}>
            <Flag /> Request manual review
          </button>
        )}
        {!review && (
          <p className="muted">
            <LockKeyhole /> Analyst access · read and flag only
          </p>
        )}
      </div>
      <div className="bottomlinks">
        <button onClick={() => open('audit')}>
          <History />
          Audit trail<span>{s.audit.length}</span>
        </button>
        {review && (
          <button disabled={busy} onClick={() => run('export')}>
            <ArrowDownToLine />
            Export audit JSON
          </button>
        )}
        {active && review && !ok && (
          <button disabled={busy} onClick={() => run('flag')}>
            <Flag />
            Flag for vendor review
          </button>
        )}
      </div>
    </section>
  );
}

const actionText: any = {
  keep: 'Keep ledger unchanged',
  retry: 'Post once',
  reverse: 'Reverse the credit',
  preserve: 'Preserve priority',
  reopen: 'Reopen priority review',
};
function Lab({ s, run, busy, open, restart, tab }: any) {
  const [fault, setFault] = useState('lost'),
    [budget, setBudget] = useState(5);
  const waiting = s.phase === 'pending',
    done = s.phase === 'done',
    ready = s.role === 'reviewer' && s.check.eligible && s.phase === 'open';
  const r = s.recovery,
    cert = r?.cert,
    orig = s.audit.find((a: any) => a.kind === 'Timeout');
  const [pick, setPick] = useState('');
  const [explain, setExplain] = useState(false);
  const info: any = {
    approval: 'A reviewer authorizes the proposed credit against this revision.',
    ledger:
      'The register has a unique key for the original credit. A final absence means the request cannot arrive late.',
    human: 'A person set this invoice to Priority. Their choice may depend on the original approval.',
    verifier: 'An independent check must agree across every history consistent with the evidence.',
  };
  const net = s.result?.net;
  return (
    <div className="labgrid">
      <section className="panel">
        <div className="panelhead">
          <h2>
            <FlaskConical /> Failure injection
          </h2>
        </div>
        <div className="pad">
          <h3>
            {s.inv.id} · {currency(s.check.delta || 0)}
          </h3>
          <p>Simulate a credit in the sandbox ERP. Lose the response and decide what to do next.</p>
          <button className="border" onClick={() => tab(3)}>
            <Zap />
            Test a late request
          </button>
          {ready || waiting || (done && s.fault) ? (
            <>
              <label>
                Failure mode
                <select
                  disabled={!ready}
                  value={s.fault || fault}
                  onChange={(e) => setFault(e.target.value)}
                >
                  {Object.entries(faults).map(([k, name]) => (
                    <option value={k} key={k}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Evidence budget <b>{waiting || s.fault ? s.budget : budget} units</b>
                <input
                  type="range"
                  aria-label="Evidence budget"
                  disabled={!ready}
                  min="1"
                  max="6"
                  value={s.budget || budget}
                  onChange={(e) => setBudget(+e.target.value)}
                />
              </label>
              <p className="muted">
                Units represent lookup effort. Reduce the budget to see when the engine must stop.
              </p>
              {ready ? (
                <button
                  disabled={busy}
                  className="primary wide"
                  onClick={() => run('approve', { fault, budget, request: crypto.randomUUID() })}
                >
                  <Zap /> Approve & inject fault
                </button>
              ) : (
                <button className="border wide" onClick={restart}>
                  <RefreshCcw /> New run
                </button>
              )}
            </>
          ) : (
            <>
              <p>Open an actionable invoice as a reviewer to run the experiment.</p>
              <button className="primary wide" onClick={restart}>
                Use sample INV-1048
              </button>
            </>
          )}
          <button className="plain wide" onClick={() => open('audit')}>
            <History /> Audit trail
          </button>
        </div>
      </section>
      <div className="labmid">
        <section className="panel">
          <div className="panelhead">
            <h2>
              <GitBranch /> Decision dependencies
            </h2>
            <span className="time">Revision {s.rev}</span>
          </div>
          <div className="graph">
            <svg viewBox="0 0 600 210" preserveAspectRatio="none" aria-hidden="true">
              <path
                d="M105 105H145Q166 105 166 84V66Q166 45 188 45H412Q434 45 434 66V84Q434 105 455 105H495 M105 105H145Q166 105 166 126V144Q166 165 188 165H412Q434 165 434 144V126Q434 105 455 105H495"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeDasharray={waiting ? '6 3' : 'none'}
              />
            </svg>
            {(
              [
                [
                  'approval',
                  'Approval',
                  s.evidence.policy || (s.fault || s.result ? 'Issued' : 'Proposed'),
                  BadgeCheck,
                ],
                [
                  'ledger',
                  'ERP credit',
                  done ? currency(net) : s.evidence.receipt || (waiting ? 'Unknown' : 'Not sent'),
                  Database,
                ],
                ['human', 'Human edit', s.evidence.origin || s.edit, UserRound],
                [
                  'verifier',
                  'Verifier',
                  done ? 'Closed' : cert ? 'Verified' : waiting ? 'Hold' : 'Ready',
                  ShieldCheck,
                ],
              ] as any
            ).map(([k, t, v, I]: any) => (
              <button
                key={k}
                className={'vertex ' + k + (pick === k ? ' selected' : '')}
                onClick={() => setPick(k)}
              >
                <I />
                <b>{t}</b>
                <span>{v}</span>
              </button>
            ))}
          </div>
          <div className="graphnote">
            {info[pick] || 'Select a node to inspect its role in the decision.'}
          </div>
        </section>
        <section className="panel">
          <div className="panelhead">
            <h2>
              <Search /> Evidence sources
            </h2>
            <span className="time">
              {s.spent} / {s.budget || budget} units
            </span>
          </div>
          <div className="sources">
            {Object.entries(tools).map(([k, t]: any) => {
              const off = waiting && !r.sources.includes(k),
                used = t.fields.every((f: string) => s.evidence[f]);
              return (
                <button
                  key={k}
                  className={r?.next === k ? 'next' : ''}
                  disabled={!waiting || busy || off || used || s.spent + t.cost > s.budget}
                  onClick={() => run('query', { source: k })}
                >
                  <span>
                    {t.label}
                    <small>
                      {off
                        ? 'Offline'
                        : used
                          ? t.fields.map((f: string) => s.evidence[f]).join(' · ')
                          : r?.next === k
                            ? 'Recommended lookup'
                            : t.fields.join(' + ')}
                    </small>
                  </span>
                  <b>{t.cost} u</b>
                </button>
              );
            })}
          </div>
        </section>
      </div>
      <section className="panel">
        <div className="panelhead">
          <h2>
            <ShieldCheck /> Recovery plan
          </h2>
        </div>
        <div className="pad">
          {waiting ? (
            <>
              <span className={'pill ' + (cert ? 'yes' : '')}>
                {cert ? 'Ready for review' : 'Investigating'}
              </span>
              <h3>
                {r.count} compatible {r.count === 1 ? 'history' : 'histories'}
              </h3>
              {cert ? (
                <>
                  <p>Every remaining history supports the same action.</p>
                  <div className="resolution">
                    <CheckCircle2 />
                    {actionText[cert.posting]}
                  </div>
                  <div className="resolution">
                    <CheckCircle2 />
                    {actionText[cert.edit]}
                  </div>
                  <button
                    className="primary wide"
                    disabled={busy}
                    onClick={() => run('apply', { request: orig.request, cert })}
                  >
                    Verify & apply plan
                  </button>
                  <button
                    className="border wide"
                    disabled={s.evidence.policy === 'revoked' || busy}
                    onClick={() => run('withdraw')}
                  >
                    Simulate late revocation
                  </button>
                </>
              ) : (
                <>
                  <p>
                    {r.next
                      ? 'The engine compares lookup sequences and selects the one that resolves the most histories within budget.'
                      : 'No available sequence of lookups can resolve this case within budget. Hold for manual review.'}
                  </p>
                  {r.next && (
                    <button
                      className="primary wide"
                      disabled={busy}
                      onClick={() => run('query', { source: r.next })}
                    >
                      Read {tools[r.next as keyof typeof tools].label.toLowerCase()}
                    </button>
                  )}
                  <h4>Why a blind retry can fail</h4>
                  {r.conflict.map((w: any, n: number) => (
                    <div className="witness" key={n}>
                      {w.receipt} · {w.policy} · {w.origin}
                      <b>
                        {actionText[w.posting]} · {actionText[w.edit]}
                      </b>
                    </div>
                  ))}
                </>
              )}
              <button className="inline" onClick={() => setExplain(!explain)}>
                <Braces /> {explain ? 'Hide' : 'Inspect'} decision data
              </button>
              {explain && <pre>{JSON.stringify(r, null, 2)}</pre>}
            </>
          ) : done ? (
            <>
              <span className="pill yes">
                <Check /> Resolved
              </span>
              <h3>{currency(net)} net credit</h3>
              <p>
                {actionText[s.result.posting] || 'Posted once'}. Human priority status is “{s.edit}”.
              </p>
              <button
                className="border wide"
                onClick={() => run(s.fault ? 'apply' : 'approve', { request: s.result.request })}
              >
                <RefreshCcw /> Retry same request
              </button>
              <button className="plain wide" onClick={() => tab(0)}>
                View invoice
              </button>
            </>
          ) : (
            <>
              <h3>Can a retry post twice?</h3>
              <p>
                If a request succeeds but the reply is lost, a blind retry can create a second credit.
                AEGIS checks the posting register and the current approval first.
              </p>
              <h4>Try the default experiment</h4>
              <ol>
                <li>Approve with a lost reply.</li>
                <li>Read the recommended records.</li>
                <li>Apply the verified plan and retry the same request.</li>
              </ol>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
function Eval() {
  const [data, set] = useState(report),
    [timing, time] = useState(''),
    [busy, b] = useState(false);
  async function rerun() {
    b(true);
    try {
      const { benchmark } = await import('../core/benchmark.mjs');
      const t = performance.now();
      const next = benchmark();
      time(Math.round(performance.now() - t) + ' ms · this device');
      set(next as typeof report);
    } finally {
      b(false);
    }
  }
  const names: any = {
    blind: 'Blind retry',
    passive: 'Wait for evidence',
    fixed: 'Fixed order',
    adaptive: 'Adaptive lookup',
  };
  return (
    <div className="eval">
      <section className="panel">
        <div className="panelhead">
          <h2>
            <Scale /> Recovery coverage
          </h2>
          <button className="border" disabled={busy} onClick={rerun}>
            <Play />
            {busy ? 'Running…' : 'Run benchmark'}
          </button>
        </div>
        <div className="pad">
          <p>
            Exhaustive sweep of {data.trials.toLocaleString('en-US')} synthetic combinations per
            strategy. Eight underlying states × eight visibility masks × five source availability
            patterns × seven budgets.
          </p>
          <div className="legend">
            <span>Safe</span>
            <span>Unsafe</span>
            <span>Held</span>
          </div>
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Strategy</th>
                  <th>Outcomes</th>
                  <th>Safe</th>
                  <th>Unsafe</th>
                  <th>Held</th>
                  <th>Query units</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(data.rows).map(([k, v]) => (
                  <tr key={k}>
                    <td>{names[k]}</td>
                    <td>
                      <div className="bar">
                        {[v.accepted - v.unsafe, v.unsafe, v.held].map((n, i) => (
                          <i key={i} style={{ width: (n / data.trials) * 100 + '%' }} />
                        ))}
                      </div>
                    </td>
                    <td>{v.accepted - v.unsafe}</td>
                    <td>{v.unsafe}</td>
                    <td>{v.held}</td>
                    <td>{v.cost}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p role="status">
            {timing || 'Checked-in results'} · {data.rows.adaptive.accepted - data.rows.fixed.accepted}{' '}
            more decisions resolved with {data.rows.fixed.cost - data.rows.adaptive.cost} fewer query
            units than fixed order.
          </p>
          <details>
            <summary>Assumptions and failure modes</summary>
            <p>
              Fixed order reads the first useful affordable source. Adaptive search maximizes the
              number of resolvable histories, then minimizes lookup cost assuming equal weights. Both
              use the same verifier. Unsafe means an incorrect posting count or edit under the
              simulated truth. Each grid point has equal weight. A delayed or false receipt can
              invalidate the model. Explore a delayed delivery in Retry race. No customer operations
              were measured.
            </p>
          </details>
        </div>

        <div className="panelhead">
          <h2>
            <ScanLine />
            Scan quality
          </h2>
          <a href={src + '/blob/main/scripts/ocr-bench.mjs'} className="border">
            View OCR test
          </a>
        </div>
        <div className="pad scans">
          <p>
            One sample PDF and four synthetic invoices at four resolutions each. A complete match
            requires the purchase order, currency and total to agree with the fixture.
          </p>
          <div className="scanmetrics">
            <div>
              <b>
                {scans.summary.singleExact} / {scans.rows.length}
              </b>
              Single read
            </div>
            <div>
              <b>
                {scans.summary.exact} / {scans.rows.length}
              </b>
              With order recheck
            </div>
            <div>
              <b>{scans.summary.held}</b>Needs input
            </div>
            <div>
              <b>{scans.summary.wrong}</b>Wrong fields proposed*
            </div>
          </div>
          <p>
            Low-confidence order numbers get a second OCR pass on just the reference. Both passes use
            the same model and can repeat an error. The expected clause appeared in the suggestions on{' '}
            {scans.summary.clauseHits} of {scans.rows.length} scans.
          </p>
          <details>
            <summary>Inspect all {scans.rows.length} scans</summary>
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>Source</th>
                    <th>Resolution</th>
                    <th>Single</th>
                    <th>Recheck</th>
                    <th>Recognized fields</th>
                  </tr>
                </thead>
                <tbody>
                  {scans.rows.map((row, n) => (
                    <tr key={n}>
                      <td>{row.title}</td>
                      <td>{row.variant}</td>
                      <td>{row.singleStatus}</td>
                      <td>{row.status}</td>
                      <td>{row.actual.map((v) => v || '—').join(' · ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <p>
            *Counts scans with any incorrect, nonblank proposal. Saved local OCR results. The benchmark
            button reruns the recovery model only. All imports require review.
          </p>
        </div>
      </section>
      <section className="panel">
        <div className="panelhead">
          <h2>
            <Layers /> Clause routing
          </h2>
          <b>
            {data.languages.correct} / {data.languages.items.length}
          </b>
        </div>
        <div className="pad">
          <p>
            Local naïve Bayes classifier · 30 hand-written phrases. Scores are uncalibrated. Model cost
            per invoice is unmeasured.
          </p>
          <div className="examples">
            {data.languages.items.map((it: any) => (
              <div key={it.text}>
                <span>{it.text}</span>
                <b className={it.expected !== it.predicted ? 'negative' : 'positive'}>
                  {it.predicted}
                  {it.expected !== it.predicted ? ' · expected ' + it.expected : ''}
                </b>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function Importer({ start }: any) {
  const [file, f] = useState<any>(null),
    [message, msg] = useState(''),
    [amt, a] = useState(''),
    [po, p] = useState(''),
    [unit, u] = useState('');
  const [scanning, busy] = useState(false);
  async function sample() {
    try {
      const res = await fetch('/sample-scan.pdf');
      if (!res.ok) throw Error();
      await read(new File([await res.blob()], 'sample-scan.pdf', { type: 'application/pdf' }));
    } catch {
      msg('Sample unavailable. Choose a file instead.');
    }
  }
  async function read(input: File) {
    if (!input) return;
    busy(true);
    f(null);
    msg('Reading document on this device…');
    try {
      const result = await parseUpload(input, msg);
      f(result);
      p(result.po);
      a(result.amount || '');
      u(result.unit);
      msg(result.mode);
    } catch {
      msg('Could not read the file. Use an unlocked PDF of up to 3 pages and 5 MB.');
    } finally {
      busy(false);
    }
  }
  return (
    <div className="pad">
      <p>
        Use a synthetic invoice. The PDF stays in this tab. Only the confirmed total, currency and
        sample PO go to the sandbox. Imports cannot authorize credits.
      </p>
      <button className="border wide" disabled={scanning} onClick={sample}>
        <ScanLine /> Try a sample scan
      </button>
      <input
        disabled={scanning}
        type="file"
        accept="application/pdf"
        aria-label="Invoice PDF"
        onChange={(e) => read(e.target.files![0])}
      />
      <p role="status">{message}</p>
      {file && (
        <>
          {file.reasons.length > 0 && (
            <p className="negative">Check the source before continuing. {file.reasons.join(' / ')}</p>
          )}
          {file.candidates.length > 0 && (
            <details className="scanhints" open>
              <summary>Suggested clauses · local model</summary>
              {file.candidates.map((hint: any, n: number) => (
                <div key={n}>
                  <b>
                    {hint.clause.id} {hint.clause.title}
                  </b>
                  <div>
                    Page {hint.page} · “{hint.source}”
                  </div>
                  <small>{hint.clause.body}</small>
                </div>
              ))}
            </details>
          )}
          <label>
            Purchase order to compare
            <select value={po} onChange={(e) => p(e.target.value)}>
              <option value="">Choose an order</option>
              {PO.map((v) => (
                <option key={v[0]} value={v[0]}>
                  {v[0]} · {v[1]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Total due
            <input value={amt} onChange={(e) => a(e.target.value)} inputMode="decimal" />
          </label>
          <label>
            Currency
            <select value={unit} onChange={(e) => u(e.target.value)}>
              <option value="">Choose a currency</option>
              <option>USD</option>
              <option>EUR</option>
            </select>
          </label>
          <p>
            Check each field against the PDF. Blank fields require manual input. The selected order
            supplies the comparison vendor.
          </p>
          <button
            className="primary wide"
            disabled={!po || !unit || !/^\d{1,9}(\.\d{1,2})?$/.test(amt) || !Number(amt)}
            onClick={() => start({ po, cents: Math.round(Number(amt) * 100), unit }, file)}
          >
            Compare with order
          </button>
        </>
      )}
    </div>
  );
}
export default function App() {
  const [s, set] = useState<any>(null),
    [page, tab] = useState(0),
    [doc, choose] = useState(0),
    [step, focus] = useState(2),
    [modal, open] = useState(''),
    [notice, note] = useState(''),
    [err, error] = useState(''),
    [dark, theme] = useState(false),
    [busy, wait] = useState(false),
    [upload, file] = useState<any>(null);
  const [brief, setBrief] = useState(''),
    token = useRef(''),
    active = useRef(false);
  const start = (id = cases[0].id, role = s?.role || 'reviewer', imported?: any, source?: any) =>
    run('start', { id, role, imported }, source);
  async function run(op: string, opts: any = {}, source?: any) {
    if (active.current) return;
    active.current = true;
    wait(true);
    error('');
    note('');
    try {
      const res = await fetch('/api/lab', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(token.current ? { authorization: 'Bearer ' + token.current } : {}),
        },
        body: JSON.stringify({ op, rev: s?.rev, ...opts }),
      });
      const data = (await res.json()) as {
        token?: string;
        state?: { inv: { id: string }; rev: number };
        replayed?: boolean;
        error?: string;
      };
      if (!res.ok) throw Error(data.error || 'Unable to read the ledger');
      if (!data.state?.inv?.id || !Number.isSafeInteger(data.state.rev))
        throw Error('The ledger returned an incomplete record.');
      if (data.token) {
        token.current = data.token;
        sessionStorage.setItem('lab', data.token);
        choose(0);
        focus(2);
        file(source);
        setBrief('');
      }
      set(data.state);
      open('');
      if (op === 'export')
        save(data.state.inv.id + '-audit.json', JSON.stringify(data.state, null, 2));
      if (data.replayed) note('Prior receipt returned. No second posting.');
      else if (op === 'apply' || (op === 'approve' && opts.fault === 'none'))
        note('Sandbox receipt saved. No money moved.');
      else if (op === 'flag') note('Vendor flag recorded. No message was sent.');
      else if (op === 'review') note('Manual review requested in this sandbox.');
      else if (op === 'withdraw') note('The old plan is invalid. Evidence has been updated.');
    } catch (e: any) {
      error(e.message || 'Connection failed. Refresh the record.');
      open('');
    } finally {
      wait(false);
      active.current = false;
    }
  }
  useEffect(() => {
    theme(localStorage.getItem('theme') === 'dark');
    token.current = sessionStorage.getItem('lab') || '';
    if (token.current) void run('read');
    else void start();
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => note(''), 5200);
    return () => clearTimeout(timer);
  }, [notice]);
  const go = (n: number, d?: number) => {
    focus(n);
    if (d !== undefined) choose(d);
    requestAnimationFrame(() => {
      const target =
        d === undefined
          ? document.querySelector('.step.active')
          : document.querySelector('.region.focus');
      if (!target) return;
      const box = target.getBoundingClientRect();
      if (box.top < 0 || box.bottom > window.innerHeight || window.innerWidth < 761)
        target.scrollIntoView({ block: 'center', inline: 'nearest' });
    });
  };
  useEffect(() => {
    const sync = () => {
      tab(Math.max(0, routes.indexOf(window.location.hash)));
      open('');
      window.scrollTo(0, 0);
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  function nav(n: number) {
    window.location.hash = routes[n];
    tab(n);
    open('');
    window.scrollTo(0, 0);
  }
  const c = s?.check,
    inv = s?.inv,
    review = s?.role === 'reviewer';
  const openDetails = (n: number) => {
    focus(n);
    open(['', 'ERP query', 'Clause routing', 'Calculation', 'Decision rules'][n]);
  };
  const ask = async () => {
    setBrief('Looking up the cited clause…');
    try {
      const r = await fetch('/api/brief', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + token.current, 'content-type': 'application/json' },
        body: '{}',
      });
      if (!r.ok) throw Error();
      const ans = await r.json();
      if (!ans || typeof ans !== 'object' || !('text' in ans) || typeof ans.text !== 'string')
        throw Error('No model response');
      setBrief(ans.text);
    } catch {
      setBrief(
        'Local model unavailable. Run the optional Ollama integration described in the repository.',
      );
    }
  };
  return (
    <div className={dark ? 'app dark' : 'app'}>
      <header>
        <div className="headrow">
          <div className="brand">
            <img src="/favicon.svg" width="38" alt="" />
            AEGIS
          </div>
          <nav>
            {pages.map((v, n) => {
              const I = navIcons[n];
              return (
                <button key={n} onClick={() => nav(n)} aria-current={page === n ? 'page' : undefined}>
                  <I />
                  {v}
                </button>
              );
            })}
          </nav>
          <div className="utils">
            <a
              href={src}
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub source"
              title="GitHub source"
            >
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 .7A11.5 11.5 0 0 0 8.36 23.1c.58.11.79-.25.79-.55v-2.22c-3.23.7-3.9-1.37-3.9-1.37-.53-1.35-1.3-1.7-1.3-1.7-1.06-.74.08-.72.08-.72 1.18.09 1.8 1.21 1.8 1.21 1.03 1.8 2.72 1.28 3.39.98.1-.75.4-1.27.74-1.56-2.58-.3-5.29-1.3-5.29-5.74 0-1.28.45-2.32 1.2-3.14-.12-.29-.52-1.46.12-3.05 0 0 .98-.31 3.17 1.2A10.9 10.9 0 0 1 12 6.05c.98 0 1.95.13 2.87.39 2.2-1.51 3.18-1.2 3.18-1.2.63 1.59.23 2.76.11 3.05a4.54 4.54 0 0 1 1.2 3.14c0 4.46-2.72 5.43-5.3 5.73.43.36.8 1.07.8 2.16v3.23c0 .31.2.67.79.55A11.5 11.5 0 0 0 12 .7Z" />
              </svg>
            </a>
            <button
              aria-label="Toggle color theme"
              onClick={() => {
                theme(!dark);
                localStorage.setItem('theme', dark ? 'light' : 'dark');
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="person"
              hidden={page === 3}
              disabled={!s || page === 3}
              onClick={() => open('role')}
              aria-label="Demo roles"
            >
              <span>{!s ? '…' : review ? 'FR' : 'JA'}</span>
              <b>{!s ? 'Sandbox' : review ? 'Finance reviewer' : 'Junior analyst'}</b>
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      <main>
        {err && (
          <div className="error" role="alert">
            {err}
            <button onClick={() => run('read')}>Refresh</button>
            <button onClick={() => start()}>Start new run</button>
          </div>
        )}
        {notice && (
          <div className="toast" role="status">
            <CircleCheck />
            {notice}
            <button aria-label="Dismiss" onClick={() => note('')}>
              <X />
            </button>
          </div>
        )}
        {page === 3 ? (
          <Race save={save} nav={nav} />
        ) : (
          s && (
            <>
              <div className="titlebar">
                <div className="titles">
                  <div className="eyebrow">
                    <i />{' '}
                    {page === 0
                      ? 'ACCOUNTS PAYABLE'
                      : page === 1
                        ? 'EXECUTION CONTINUITY'
                        : 'MODEL & RECOVERY'}{' '}
                    <span>/</span> SANDBOX
                  </div>
                  <div className="row">
                    <h1>{['Invoice review', 'Recovery lab', 'Evaluation', 'Retry race'][page]}</h1>
                    {page !== 2 && (
                      <button className="switcher" onClick={() => open('queue')}>
                        {inv.id}
                        <ChevronDown />
                      </button>
                    )}
                  </div>
                </div>
                <div className="row actions">
                  {page === 0 ? (
                    <>
                      <button className="plain shortcut" onClick={() => nav(3)}>
                        <Zap />
                        Simulate a retry
                      </button>
                      <button className="border" onClick={() => open('queue')}>
                        <Inbox />
                        Case queue <span>{cases.length}</span>
                      </button>
                      <button className="ink" onClick={() => open('import')}>
                        <FileUp />
                        Import PDF
                      </button>
                    </>
                  ) : page === 1 ? (
                    <button className="border" onClick={() => nav(0)}>
                      <FileText />
                      Invoice review
                    </button>
                  ) : (
                    <a className="border" href={src + '/tree/main/tests'}>
                      View tests
                    </a>
                  )}
                </div>
              </div>
              {page === 0 ? (
                <div className="workspace">
                  <Sheet key={s.trace} {...{ s, doc, choose, step, goto: go, upload }} />
                  <Trace {...{ s, step, go, details: openDetails }} />
                  <Review {...{ s, open, run, lab: () => nav(1), busy }} />
                </div>
              ) : page === 1 ? (
                <Lab
                  key={s.trace}
                  {...{
                    s,
                    run,
                    busy,
                    open,
                    restart: () => start(c.eligible ? inv.id : cases[0].id, 'reviewer'),
                    tab: nav,
                  }}
                />
              ) : (
                <Eval />
              )}
              <footer>
                <span className="row">
                  <ShieldCheck /> Sandbox ERP · Synthetic data only
                </span>
                <button className="row" onClick={() => open('audit')}>
                  Trace {s.trace.slice(0, 8)} <History />
                </button>
              </footer>
              {modal && (
                <Modal
                  title={
                    (
                      {
                        role: 'Demo roles',
                        import: 'Import invoice',
                        queue: 'Case queue',
                        audit: 'Audit trail',
                        approve: 'Approve sandbox adjustment',
                      } as any
                    )[modal] || modal
                  }
                  close={() => open('')}
                >
                  {modal === 'queue' ? (
                    <div className="queue">
                      <p>Each selection opens an isolated run.</p>
                      {cases.map((i) => (
                        <button key={i.id} onClick={() => start(i.id)}>
                          <FileText />
                          <div>
                            <b>{i.vendor}</b>
                            <small>
                              {i.id} · {i.po}
                            </small>
                          </div>
                          <strong>{currency(i.base + i.extra, i.unit)}</strong>
                          <ChevronRight />
                        </button>
                      ))}
                    </div>
                  ) : modal === 'role' ? (
                    <div className="pad">
                      <p>
                        Each demo identity opens a fresh sandbox. Changing role cannot grant access to
                        an existing session.
                      </p>
                      <p>Routing tag · {s.routing}</p>
                      {['reviewer', 'analyst'].map((role) => (
                        <button
                          className="border wide"
                          key={role}
                          onClick={() => start(inv.imported ? cases[0].id : inv.id, role)}
                        >
                          <UserRound />
                          {role === 'reviewer'
                            ? 'Finance reviewer · approve and export'
                            : 'Junior analyst · review only'}
                        </button>
                      ))}
                    </div>
                  ) : modal === 'import' ? (
                    <Importer start={(o: any, f: any) => start('IMPORT', s.role, o, f)} />
                  ) : modal === 'audit' ? (
                    <div className="pad">
                      <code>{s.trace}</code>
                      <p>
                        {s.inv.id} · {s.role} · revision {s.rev}
                      </p>
                      {s.audit.map((e: any) => (
                        <div className="event" key={e.rev}>
                          <b>{e.kind}</b>
                          <small>{new Date(e.at).toLocaleTimeString()}</small>
                          {e.values && (
                            <p>
                              {Object.entries(e.values)
                                .map((entry) => entry.join(' = '))
                                .join(' · ')}
                            </p>
                          )}
                          {e.posting && (
                            <p>
                              {e.posting} · {e.edit} · {currency(e.net)}
                            </p>
                          )}
                        </div>
                      ))}
                      <details>
                        <summary>Raw observations</summary>
                        <pre>{JSON.stringify(s, null, 2)}</pre>
                      </details>
                      {review && (
                        <button className="border wide" onClick={() => run('export')}>
                          <Download />
                          Export JSON
                        </button>
                      )}
                    </div>
                  ) : modal === 'approve' ? (
                    <div className="pad">
                      <p>
                        Record one {currency(c.delta)} credit against {inv.id} in the sandbox. This run
                        will close. To simulate a lost response instead, use Test recovery.
                      </p>
                      <button
                        className="primary wide"
                        disabled={busy}
                        onClick={() => run('approve', { fault: 'none', request: crypto.randomUUID() })}
                      >
                        Confirm sandbox credit
                      </button>
                    </div>
                  ) : modal === 'ERP query' ? (
                    <div className="pad">
                      <p>Fixed read-only lookup · {s.sqlMs} ms</p>
                      <pre>{s.sql}</pre>
                      <p>Bound parameter</p>
                      <code>{inv.po}</code>
                      <pre>{JSON.stringify(c.order, null, 2)}</pre>
                    </div>
                  ) : modal === 'Clause routing' ? (
                    <div className="pad">
                      <h3>
                        {c.model.label} · {pct(c.model.score)}
                      </h3>
                      <p>
                        Naïve Bayes ranks four clause categories. This score is uncalibrated. The model
                        cannot choose an amount or authorize a write.
                      </p>
                      <p>Matched terms · {c.model.words.join(', ') || 'None'}</p>
                      <p>{c.clause?.body}</p>
                      {typeof window !== 'undefined' &&
                        ['localhost', '127.0.0.1'].includes(window.location.hostname) && (
                          <>
                            <button className="border wide" onClick={ask}>
                              Ask local model
                            </button>
                            <p>{brief}</p>
                          </>
                        )}
                    </div>
                  ) : modal === 'Calculation' ? (
                    <div className="pad">
                      <p>
                        All calculations use integer minor units. A currency mismatch blocks
                        subtraction.
                      </p>
                      <pre>
                        {c.delta === null
                          ? 'Blocked'
                          : c.total + ' − ' + c.order.cents + ' = ' + c.delta + ' cents'}
                      </pre>
                    </div>
                  ) : (
                    <div className="pad">
                      <h3>{c.rule}</h3>
                      <p>
                        Check vendor, currency and settled invoice references first. Missing evidence,
                        uncertain clauses or imported totals require manual review. Only a confirmed
                        excess on an eligible fixture can be adjusted by a reviewer.
                      </p>
                    </div>
                  )}
                </Modal>
              )}
            </>
          )
        )}
        {page !== 3 && !s && !err && (
          <div className="loading" role="status">
            Opening the sandbox ledger…
          </div>
        )}
      </main>
    </div>
  );
}
