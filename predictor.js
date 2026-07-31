"use strict";
/* oraculo predictor — an ensemble of binary context models.
 *
 * Experts are order-0..maxOrder Markov models over the two keys. Each expert
 * predicts P(next = 1 | last k presses) with a Krichevsky-Trofimov style
 * add-half estimator; the ensemble combines them with multiplicative weights
 * (weight decays by beta on every miss), so whichever context depth a person
 * is leaking patterns at ends up carrying the vote.
 *
 * This is, structurally, a tiny language model: alphabet of two, contexts
 * instead of attention, and the same job — predict the next token.
 */
(function (global) {
  class Oracle {
    constructor(maxOrder = 6, beta = 0.94) {
      this.maxOrder = maxOrder;
      this.beta = beta;
      this.hist = [];
      this.tables = Array.from({ length: maxOrder + 1 }, () => new Map());
      this.weights = new Array(maxOrder + 1).fill(1);
      this.expertStats = Array.from({ length: maxOrder + 1 }, () => ({ hits: 0, n: 0 }));
      this.rounds = 0;
      this.hits = 0;
      this._lastExpertGuesses = null;
    }

    _ctx(k) {
      const h = this.hist;
      return k === 0 ? "" : h.slice(h.length - k).join("");
    }

    _expert(k) {
      if (this.hist.length < k) return null;
      const counts = this.tables[k].get(this._ctx(k));
      const c0 = counts ? counts[0] : 0;
      const c1 = counts ? counts[1] : 0;
      return { p1: (c1 + 0.5) / (c0 + c1 + 1), n: c0 + c1 };
    }

    /* Commit to a guess for the next press. Returns {guess, p} where p is the
     * ensemble's probability for key 1. */
    predict() {
      let num = 0, den = 0;
      const guesses = new Array(this.maxOrder + 1).fill(null);
      for (let k = 0; k <= this.maxOrder; k++) {
        const e = this._expert(k);
        if (e === null) continue;
        num += this.weights[k] * e.p1;
        den += this.weights[k];
        guesses[k] = e.p1 >= 0.5 ? 1 : 0;
      }
      this._lastExpertGuesses = guesses;
      const p = den > 0 ? num / den : 0.5;
      return { guess: p >= 0.5 ? 1 : 0, p };
    }

    /* Reveal the actual press. Call predict() first; returns whether the
     * committed guess was right. */
    update(bit, committedGuess) {
      const correct = committedGuess === bit;
      this.rounds += 1;
      if (correct) this.hits += 1;

      // Score experts on this round, then decay the wrong ones.
      if (this._lastExpertGuesses) {
        for (let k = 0; k <= this.maxOrder; k++) {
          const g = this._lastExpertGuesses[k];
          if (g !== null) {
            this.expertStats[k].n += 1;
            if (g === bit) this.expertStats[k].hits += 1;
          }
          if (g !== null && g !== bit) this.weights[k] *= this.beta;
          if (this.weights[k] < 1e-4) this.weights[k] = 1e-4;
        }
        const max = Math.max(...this.weights);
        if (max > 0) for (let k = 0; k <= this.maxOrder; k++) this.weights[k] /= max;
      }

      // Learn: every order updates its context table with the observed bit.
      for (let k = 0; k <= this.maxOrder; k++) {
        if (this.hist.length < k) continue;
        const ctx = this._ctx(k);
        const t = this.tables[k];
        let counts = t.get(ctx);
        if (!counts) { counts = [0, 0]; t.set(ctx, counts); }
        counts[bit] += 1;
      }
      this.hist.push(bit);
      if (this.hist.length > 4096) this.hist.shift();
      return correct;
    }

    accuracy() { return this.rounds ? this.hits / this.rounds : 0.5; }

    /* Per-expert view for the UI: normalized weight share, session hit rate,
     * and whether the expert has enough history to vote at all. */
    stats() {
      const active = [];
      for (let k = 0; k <= this.maxOrder; k++) active.push(this.hist.length >= k);
      const total = this.weights.reduce((s, w, k) => s + (active[k] ? w : 0), 0) || 1;
      return this.weights.map((w, k) => ({
        order: k,
        active: active[k],
        share: active[k] ? w / total : 0,
        hitRate: this.expertStats[k].n ? this.expertStats[k].hits / this.expertStats[k].n : null,
        n: this.expertStats[k].n,
      }));
    }

    /* Two-sided z-score of the hit count against fair-coin chance. */
    zScore() {
      if (!this.rounds) return 0;
      return (this.hits - this.rounds / 2) / (Math.sqrt(this.rounds) / 2);
    }
  }

  /* One-in-N odds that a fair process looks this unbalanced (two-sided). */
  function oddsAgainstChance(z) {
    const az = Math.abs(z);
    // Abramowitz-Stegun style tail approximation, fine for display purposes.
    const t = 1 / (1 + 0.2316419 * az);
    const d = Math.exp(-az * az / 2) / Math.sqrt(2 * Math.PI);
    const tail = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    const p = Math.min(1, 2 * tail);
    return p > 0 ? 1 / p : Infinity;
  }

  const Exported = { Oracle, oddsAgainstChance };
  if (typeof module !== "undefined" && module.exports) module.exports = Exported;
  else global.Oraculo = Object.assign(global.Oraculo || {}, Exported);
})(typeof window !== "undefined" ? window : globalThis);
