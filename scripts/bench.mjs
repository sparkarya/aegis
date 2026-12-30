import { benchmark } from '../core/benchmark.mjs';
import { performance } from 'node:perf_hooks';
import { certificate, recommend } from '../core/recovery.mjs';
import { verify } from '../core/verify.mjs';
const result = benchmark(),
  samples = [];
for (let n = 0; n < 10000; n++) {
  const e = n % 2 ? { receipt: 'posted', policy: 'valid' } : {};
  const start = performance.now();
  recommend(e, 5);
  verify(e, 'timing', n, certificate(e, 'timing', n));
  samples.push((performance.now() - start) * 1000);
}
samples.sort((a, b) => a - b);
console.log(
  JSON.stringify(
    {
      ...result,
      warm_microseconds: {
        n: samples.length,
        p50: samples[4999],
        p95: samples[9499],
        p99: samples[9899],
      },
    },
    null,
    2,
  ),
);
