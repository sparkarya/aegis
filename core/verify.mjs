// Deliberately does not import the planner, transition table or world generator.
export function verify(e, scope, revision, cert) {
  if (
    !cert ||
    !e ||
    !scope ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    cert.scope !== scope ||
    cert.revision !== revision ||
    !cert.observed ||
    !['keep', 'reverse', 'retry'].includes(cert.posting) ||
    !['preserve', 'reopen'].includes(cert.edit)
  )
    return false;
  const fields = ['receipt', 'policy', 'origin'];
  for (const obj of [e, cert.observed]) {
    if (
      typeof obj !== 'object' ||
      Array.isArray(obj) ||
      Object.keys(obj).some((k) => !fields.includes(k) || typeof obj[k] !== 'string')
    )
      return false;
  }
  if (fields.some((k) => e[k] !== cert.observed[k])) return false;
  let n = 0;
  for (let mask = 0; mask < 8; mask++) {
    const posted = !!(mask & 1),
      granted = !!(mask & 2),
      independent = !!(mask & 4);
    const scenario = [
      posted ? 'posted' : 'absent',
      granted ? 'valid' : 'revoked',
      independent ? 'independent' : 'relied',
    ];
    if (fields.some((k, i) => Object.hasOwn(e, k) && e[k] !== scenario[i])) continue;
    n++;
    if (cert.posting === 'retry' && (posted || !granted)) return false;
    if (cert.posting === 'reverse' && (!posted || granted)) return false;
    if (cert.posting === 'keep' && posted !== granted) return false;
    if ((cert.edit === 'reopen') !== (!independent && !granted)) return false;
  }
  return n > 0 && n === cert.count;
}
