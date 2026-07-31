# oraculo

[![ci](https://github.com/JP7599/oraculo/actions/workflows/ci.yml/badge.svg)](https://github.com/JP7599/oraculo/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![dependencies](https://img.shields.io/badge/dependencies-none-brightgreen.svg)

Press F and J as randomly as you can. Before every press, this page commits to
a prediction of which key you'll choose. Chance says it should be right 50% of
the time. On most people it runs 60-70% once it has warmed up, and it will
happily compute the odds that your score is luck.

The point is not the trick, it's the fact underneath: humans cannot generate
randomness. We alternate more than a coin does, we break streaks because three
in a row "feels wrong", we favor a hand. Those leaks are structure, structure
is compressible, and anything compressible is predictable.

![oraculo after the RNG falsification run](docs/screenshot.png)

Open `index.html` and play. One HTML file plus one predictor module, no build,
no server, no dependencies, nothing leaves your machine.

## How it works

`predictor.js` is an ensemble of order-0 through order-6 context models over
your press history. Each expert estimates P(next key | last k presses) with an
add-half counter; the ensemble combines them with multiplicative weights, so
experts get demoted every time they're wrong and whichever context depth you
are leaking patterns at ends up carrying the vote. It commits to its guess
before your press, then scores itself and learns.

Structurally this is a miniature language model: a next-token predictor with
an alphabet of two. No neural network, about 120 lines, and free will loses
anyway.

The verdict line is a two-sided binomial test against a fair coin, shown as
"odds this is luck: 1 in N" rather than a p-value, because that's the version
people actually feel.

Since v0.2 the instrument is transparent: a panel shows all seven experts
live — their current share of the vote and their personal hit rates — with the
dominant one highlighted. You can watch which memory depth has locked onto
you, shake it off by changing strategy, and watch another take over. Driving
it with the test suite's simulated human (whose main quirk is breaking streaks
of three), the panel correctly hands the lead to depth 3. Out-modeling a fully
transparent opponent is a fair win, and harder than it sounds.

## The falsification test

A mind reader that beats everything is broken, not spooky. The "let a real
RNG play" button feeds the oracle 1,000 crypto-random presses; against genuine
randomness the score must collapse to 50%, and it does. The same claim runs in
CI: `node tests.mjs` asserts the predictor beats patterned input and a
simulated human by a wide margin, and stays inside 45-55% against
`crypto.randomInt` over 6,000 rounds.

Measured on the simulated human (documented alternation bias, streak
breaking, slight hand preference): about 59% with z above 11. Real humans are
usually easier.

## Try to win

Best scores come from actually fighting it: watch the rolling-accuracy chart,
and when it locks onto you, change strategy. Holding it near 50% for a few
hundred presses is genuinely hard, and the honest way to do it is to become a
worse human: base your presses on something external to your brain.

MIT licensed.
