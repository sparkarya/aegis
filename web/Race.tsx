'use client';
import React, { useEffect, useState } from 'react';
import { Play, Pause, RotateCcw, SlidersHorizontal, ArrowDownToLine, ShieldCheck } from 'lucide-react';
import { simulate, scenarios } from '../core/race.mjs';

type Scenario = keyof typeof scenarios;
const names = ['Blind retry', 'Same key', 'Key + approval check'];
const money = (n: number) => '$' + (n / 100).toLocaleString('en-US');
const results: Record<string, string> = {
  sent: 'Request sent',
  missing: 'No receipt',
  found: 'Receipt found',
  withdrawn: 'Withdrawn',
  renewed: 'Re-approved',
  skipped: 'Retry skipped',
  posted: 'Posted',
  replay: 'Same receipt',
  conflict: 'Key conflict',
  revoked: 'Blocked · revoked',
  stale: 'Blocked · stale',
  mismatch: 'Blocked · amount',
};
function what(event: any) {
  return event.actor === 'retry'
    ? 'Retry · ' + money(event.cents)
    : event.actor === 'original'
      ? 'Original arrives'
      : (
          {
            send: 'Send original',
            read: 'Check register',
            withdraw: 'Withdraw',
            renew: 'Re-approve',
          } as Record<string, string>
        )[event.kind];
}

// All positions are proportional to virtual delivery time.
function Transit({ delay, now, mode }: { delay: number; now: number; mode: Scenario }) {
  const x = (time: number) => 55 + time * 79;
  const active = mode === 'renewed' || mode === 'revoked';
  const to = Math.max(now, 0);
  return (
    <div className="flight">
      <svg
        viewBox="0 0 750 197"
        role="img"
        aria-label={
          'Request sent at zero, register read at 2.5, ' +
          (delay > 2 ? 'retry arrives at four' : 'retry skipped') +
          ', original arrives at ' +
          delay +
          ' seconds.'
        }
      >
        <defs>
          <pattern id="grid-dots" width="8" height="8" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r=".68" fill="#91a5bd" opacity=".35" />
          </pattern>
          <linearGradient id="transit" x1="0%" x2="100%">
            <stop stopColor="#5a9de7" />
            <stop offset="1" stopColor="#87ddff" />
          </linearGradient>
        </defs>
        <rect width="750" height="197" fill="url(#grid-dots)" />
        {Array.from({ length: 9 }, (_, n) => (
          <g key={n}>
            <path d={'M' + x(n) + ' 37V161'} stroke="#33475f" strokeDasharray="3 5" />
            <text x={x(n)} y="182" textAnchor="middle" fill="#a5bbd4">
              {n}s
            </text>
          </g>
        ))}
        <path d="M55 54H687 M55 136H687" stroke="#526780" strokeWidth="1.4" />
        {active && (
          <rect
            x={x(3)}
            width={x(mode === 'renewed' ? 3.5 : 8) - x(3)}
            y="35"
            height="125"
            fill="#ff7844"
            opacity=".15"
          />
        )}
        <path
          d={'M55 54 Q' + x(delay / 2) + ' 54 ' + x(delay / 2) + ' 95 T' + x(delay) + ' 136'}
          stroke="url(#transit)"
          strokeWidth="3.5"
          fill="none"
        />
        <path d={'M' + x(2.5) + ' 54V136'} stroke="#afc1d8" strokeWidth="1.5" strokeDasharray="4 4" />
        {delay > 2 && (
          <path
            d={'M' + x(2.5) + ' 54 Q' + x(3.25) + ' 54 ' + x(3.25) + ' 95 T' + x(4) + ' 136'}
            stroke="#ff935c"
            strokeWidth="3.5"
            fill="none"
          />
        )}
        <text x="55" y="30" fill="#8bdbff">
          Send
        </text>
        <text x={x(2.5)} y="30" textAnchor="middle" fill="#e4edf8">
          Receipt check
        </text>
        <text x="688" y="30" textAnchor="end" fill="#a5bbd4">
          Agent
        </text>
        <text x="688" y="120" textAnchor="end" fill="#a5bbd4">
          ERP
        </text>
        {[
          [0, 54, '#8bdbff'],
          [2.5, 54, '#fff'],
          [delay, 136, '#8bdbff'],
          ...(delay > 2 ? [[4, 136, '#ff935c']] : []),
        ].map(([at, cy, color], i) => (
          <circle
            key={i}
            cx={x(Number(at))}
            cy={cy}
            r={delay === 4 && i === 2 ? 11 : 6}
            stroke={String(color)}
            strokeWidth={3}
            fill="#162338"
          />
        ))}
        {active && (
          <text x={x(3) + 9} y="85" fill="#ffb492">
            Revoked
          </text>
        )}
        <rect
          x={x(to) + 3}
          y="37"
          width={Math.max(0, x(8) - x(to) + 9)}
          height="122"
          fill="#112035"
          opacity=".57"
        />
        <path d={'M' + x(to) + ' 37V161'} stroke="#fff" opacity=".9" strokeWidth={1.5} />
      </svg>
      <div className="flightkey">
        <span>Original · {delay}s</span>
        <span>{delay > 2 ? 'Retry · 4s' : 'Retry skipped'}</span>
        <b>t + {now}s</b>
      </div>
    </div>
  );
}

export default function Race({ save, nav }: any) {
  const [mode, select] = useState<Scenario>('late'),
    [delay, adjust] = useState(7),
    [index, at] = useState<number | null>(null),
    [playing, play] = useState(false);
  const runs = simulate(mode, delay),
    events = runs[0].trace,
    end = events.length - 1;
  const i = index ?? end;
  const last = runs.map((run) => run.trace[i]);
  const guarded = last[2];
  function jump(n: number | null) {
    at(n);
    play(false);
  }
  useEffect(() => {
    if (!playing) return;
    if (i >= end) {
      play(false);
      return;
    }
    const timeout = setTimeout(() => at(i + 1), 1150);
    return () => clearTimeout(timeout);
  }, [i, end, playing]);
  const info = guarded.review
    ? 'The withdrawal came after a valid posting. Finance must review the existing credit. A retry guard cannot reverse it.'
    : delay <= 2
      ? 'The credit is already visible at the receipt check. Even the simplest client skips the retry. Move the original past 2.5s.'
      : mode === 'revoked'
        ? 'A key alone accepts the first stale request. Checking the current approval inside the write transaction blocks both.'
        : mode === 'renewed'
          ? 'Approval is active again, but version 3 cannot authorize version 1 requests. Both must wait for a fresh request.'
          : mode === 'drift'
            ? delay > 4
              ? 'The changed amount arrives first. A key can remember the wrong amount. The guarded provider checks the approved cents before inserting.'
              : 'The original arrives first. Both keyed providers reject the changed amount. Move the original past 4s to let the retry win.'
            : 'The empty read was accurate only at 2.5s. Reusing the same operation ID returns the first receipt when the second request arrives.';
  return (
    <>
      <div className="titlebar">
        <div className="titles">
          <div className="eyebrow">
            <i /> INV-1048 <span>/</span> PROVIDER SIMULATION
          </div>
          <h1>Can we safely retry a $4,500 credit?</h1>
        </div>
        <div className="row actions">
          <button
            className="border"
            onClick={() =>
              save(
                'aegis-' + mode + '-' + delay + 's.json',
                JSON.stringify(
                  { scenario: mode, delay, unit: 'virtual seconds', currency: 'USD cents', runs },
                  null,
                  2,
                ),
              )
            }
          >
            <ArrowDownToLine />
            Export trace
          </button>
          <button
            className="primary"
            onClick={() => {
              if (i === end) at(0);
              play(!playing);
            }}
          >
            {playing ? <Pause /> : i === end ? <RotateCcw /> : <Play />}
            {playing ? 'Pause' : i === end ? 'Replay race' : 'Continue'}
          </button>
        </div>
      </div>
      <div className="racegrid">
        <section className="panel raceinputs">
          <div className="panelhead">
            <h2>
              <SlidersHorizontal />
              Change the failure
            </h2>
          </div>
          <div className="raceconfig">
            <div className="raceoptions">
              {(Object.keys(scenarios) as Scenario[]).map((k) => (
                <button
                  key={k}
                  aria-pressed={mode === k}
                  onClick={() => {
                    select(k);
                    jump(null);
                  }}
                >
                  {scenarios[k].name}
                </button>
              ))}
            </div>
            <p>{scenarios[mode].explain}</p>
            <label>
              Original arrival <b>{delay}s</b>
              <input
                aria-label="Original arrival in seconds"
                type="range"
                min="1"
                max="8"
                step="1"
                value={delay}
                onChange={(e) => {
                  adjust(+e.target.value);
                  jump(null);
                }}
              />
            </label>
            <div className="raceends">
              <span>1s · early</span>
              <span>8s · late</span>
            </div>
          </div>
        </section>
        <section className="panel racestage">
          <Transit delay={delay} now={events[i].event.time} mode={mode} />
          <div className="ledgers" aria-live="polite">
            {last.map((point, n) => {
              const text =
                point.count > 1
                  ? 'Duplicate'
                  : point.unsafe
                    ? 'Unauthorized'
                    : point.review
                      ? 'Needs review'
                      : point.count
                        ? 'One posting'
                        : i !== end
                          ? 'Pending'
                          : 'Held';
              return (
                <div key={n}>
                  <h3>{names[n]}</h3>
                  <strong className={point.unsafe ? 'negative' : ''}>{money(point.total)}</strong>
                  <span
                    className={
                      point.unsafe ? 'negative' : point.review || text === 'Pending' ? '' : 'positive'
                    }
                  >
                    {text}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      <div className="racedetail">
        <section className="panel">
          <div className="panelhead">
            <h2>Event log</h2>
            <small>Choose a row to inspect that step</small>
          </div>
          <div className="tablewrap">
            <table className="racelog">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Event</th>
                  {names.map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {events.map(({ event }: any, n: number) => (
                  <tr
                    key={n}
                    className={i === n ? 'selected' : i < n ? 'future' : ''}
                    onClick={() => jump(n)}
                  >
                    <td>{event.time}s</td>
                    <td>
                      <button aria-pressed={i === n} onClick={() => jump(n)}>
                        {what(event)}
                      </button>
                    </td>
                    {runs.map(({ trace, policy }) => (
                      <td
                        key={policy}
                        className={trace[n].unsafe && trace[n].result === 'posted' ? 'negative' : ''}
                      >
                        {results[trace[n].result]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="panel racenote">
          <h2>
            <ShieldCheck />
            {i === end ? 'What changed?' : what(events[i].event)}
          </h2>
          <p>
            {i === end
              ? info
              : 'At ' +
                events[i].event.time +
                's, the guarded provider reports “' +
                results[guarded.result] +
                '”. Approval version ' +
                guarded.version +
                ' is on file. Inspect the next row to advance.'}
          </p>
          <button onClick={() => nav(1)}>Open recovery lab</button>
          <a
            href="https://github.com/sparkarya/aegis/blob/main/docs/race.md"
            target="_blank"
            rel="noreferrer"
          >
            Reproduce with two servers
          </a>
        </section>
      </div>
      <footer>
        Virtual time · Synthetic credits · This experiment runs in your browser and leaves the
        workspace ledger unchanged.
      </footer>
    </>
  );
}
