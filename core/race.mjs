// One approved intent. Compare identical deliveries at three different providers.
// Times are logical ticks, not service latency measurements.
export const policies = ['blind', 'key', 'guard'];
export const scenarios = {
  late: {
    name: 'Late original',
    explain: 'The first request is still travelling when the register returns empty.',
  },
  revoked: {
    name: 'Approval withdrawn',
    explain:
      'Finance cancels the approval after the timeout. Both workers still have the old request.',
  },
  renewed: {
    name: 'Re-approved',
    explain: 'Finance withdraws approval, then issues a new one. Old requests still carry version 1.',
  },
  drift: {
    name: 'Amount changed',
    explain: 'A second extraction adds $300 to the retry. It still uses the original operation ID.',
  },
};
export const intent = Object.freeze({ id: 'INV-1048/credit', cents: 450000, version: 1 });
export function initial() {
  return { version: 1, active: true, credits: [] };
}

export function transition(state, event, policy) {
  if (!policies.includes(policy)) throw Error('Unknown policy');
  if (event.kind === 'withdraw' || event.kind === 'renew')
    return {
      state: { ...state, version: state.version + 1, active: event.kind === 'renew' },
      result: event.kind === 'withdraw' ? 'withdrawn' : 'renewed',
    };
  if (
    event.kind !== 'deliver' ||
    event.id !== intent.id ||
    !Number.isSafeInteger(event.cents) ||
    event.cents <= 0 ||
    !Number.isSafeInteger(event.version)
  )
    throw Error('Bad request');
  const prior = state.credits[0];
  if (policy !== 'blind' && prior) {
    return {
      state,
      result: prior.cents === event.cents && prior.version === event.version ? 'replay' : 'conflict',
    };
  }
  if (policy === 'guard') {
    if (!state.active) return { state, result: 'revoked' };
    if (event.version !== state.version) return { state, result: 'stale' };
    if (event.cents !== intent.cents) return { state, result: 'mismatch' };
  }
  const credit = {
    cents: event.cents,
    version: event.version,
    authorized: state.active && state.version === event.version && event.cents === intent.cents,
  };
  return { state: { ...state, credits: [...state.credits, credit] }, result: 'posted' };
}

export function simulate(scenario = 'late', delay = 7) {
  if (!Object.hasOwn(scenarios, scenario) || !Number.isInteger(delay) || delay < 1 || delay > 8)
    throw Error('Bad scenario');
  const delivery = { kind: 'deliver', ...intent };
  // Read at 2.5 so delivery exactly at tick 2 is visible. Withdrawal precedes
  // same-tick delivery. At tick 4 the original wins a tie with the retry.
  const events = [
    { kind: 'send', time: 0 },
    { kind: 'read', time: 2.5 },
  ];
  if (scenario === 'revoked' || scenario === 'renewed') events.push({ kind: 'withdraw', time: 3 });
  if (scenario === 'renewed') events.push({ kind: 'renew', time: 3.5 });
  events.push({ ...delivery, actor: 'original', time: delay });
  events.push({
    ...delivery,
    actor: 'retry',
    cents: intent.cents + (scenario === 'drift' ? 30000 : 0),
    time: 4,
  });
  events.sort((a, b) => a.time - b.time);
  return policies.map((policy) => {
    let state = initial(),
      found = false;
    const trace = events.map((event) => {
      let result;
      if (event.kind === 'send') result = 'sent';
      else if (event.kind === 'read') {
        found = state.credits.length > 0;
        result = found ? 'found' : 'missing';
      } else if (event.actor === 'retry' && found) result = 'skipped';
      else ({ state, result } = transition(state, event, policy));
      const total = state.credits.reduce((n, c) => n + c.cents, 0);
      const unsafe = state.credits.length > 1 || state.credits.some((c) => !c.authorized);
      const review = state.credits.some((c) => c.version !== state.version);
      return {
        event,
        result,
        total,
        unsafe,
        review,
        count: state.credits.length,
        version: state.version,
      };
    });
    return { policy, trace, ...trace.at(-1) };
  });
}
