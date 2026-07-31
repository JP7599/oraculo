/* oraculo tests — run with: node tests.mjs
 *
 * The two claims that matter, both asserted: it must beat pattern-leaking
 * input (including a simulated human), and it must NOT beat a real RNG.
 * A mind reader that "wins" against genuine randomness is a bug.
 */
import { createRequire } from "node:module";
import { randomInt } from "node:crypto";
const require = createRequire(import.meta.url);
const { Oracle, oddsAgainstChance } = require("./predictor.js");

let passed = 0, failed = 0;
function ok(cond, name) {
  if (cond) { passed++; console.log(`  ok ${name}`); }
  else { failed++; console.error(`  FAIL ${name}`); }
}

function play(source, rounds, oracle = new Oracle()) {
  for (let i = 0; i < rounds; i++) {
    const { guess } = oracle.predict();
    oracle.update(source(oracle.hist), guess);
  }
  return oracle;
}

console.log("\npattern learning");
{
  const o = play((h) => (h.length % 2 === 0 ? 0 : 1), 600);
  ok(o.accuracy() > 0.95, `alternation learned (${(o.accuracy() * 100).toFixed(1)}%)`);

  const seq = [0, 0, 1];
  const o3 = play((h) => seq[h.length % 3], 900);
  ok(o3.accuracy() > 0.9, `period-3 pattern learned (${(o3.accuracy() * 100).toFixed(1)}%)`);

  const o1 = play(() => 1, 300);
  ok(o1.accuracy() > 0.97, `constant key learned (${(o1.accuracy() * 100).toFixed(1)}%)`);
}

console.log("\nsimulated human");
{
  // Documented quirks of human "randomness": we alternate too much, we break
  // streaks on purpose, and we lean slightly toward one hand.
  const human = (h) => {
    if (h.length === 0) return 1;
    const last = h[h.length - 1];
    let streak = 1;
    for (let i = h.length - 2; i >= 0 && h[i] === last; i--) streak++;
    const r = Math.random();
    if (streak >= 3) return r < 0.8 ? 1 - last : last;   // "three in a row feels wrong"
    if (r < 0.42) return last;                            // repeat less than a coin would
    if (r < 0.94) return 1 - last;
    return r < 0.97 ? 1 : 0;                              // slight hand bias
  };
  const o = play(human, 4000);
  console.log(`    accuracy ${(o.accuracy() * 100).toFixed(1)}% · z=${o.zScore().toFixed(1)}`);
  ok(o.accuracy() > 0.55, "beats a simulated human by a wide margin");
  ok(o.zScore() > 5, "the edge is statistically overwhelming, not luck");
}

console.log("\nfalsification: a real RNG must not be beaten");
{
  const o = play(() => randomInt(2), 6000);
  console.log(`    accuracy ${(o.accuracy() * 100).toFixed(1)}% · z=${o.zScore().toFixed(1)}`);
  ok(o.accuracy() > 0.45 && o.accuracy() < 0.55, "stays at chance against crypto randomness");
  ok(Math.abs(o.zScore()) < 4, "no fake significance against true noise");
}

console.log("\nbookkeeping");
{
  const o = new Oracle();
  const { guess } = o.predict();
  o.update(guess, guess);
  ok(o.rounds === 1 && o.hits === 1 && o.accuracy() === 1, "hit accounting");
  ok(oddsAgainstChance(0) >= 1 && oddsAgainstChance(4) > 1000, "odds formatting is sane");
}

console.log("\nexpert stats for the transparency panel");
{
  const o = play((h) => (h.length % 2 === 0 ? 0 : 1), 400);
  const stats = o.stats();
  const shares = stats.filter((s) => s.active).reduce((sum, s) => sum + s.share, 0);
  ok(Math.abs(shares - 1) < 1e-9, "active expert shares sum to 1");
  const best = stats.reduce((b, s) => (s.share > b.share ? s : b));
  ok(best.order >= 1, `a context expert leads on alternation (depth ${best.order})`);
  ok(best.hitRate > 0.9, `the leading expert's own hit rate is high (${(best.hitRate * 100).toFixed(0)}%)`);
  ok(stats.every((s) => s.n <= o.rounds), "expert exposure never exceeds rounds");
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
