# Rubik's Cube Solver (`main.ts`)

An original Node 22 (erasable TypeScript) implementation of Kociemba's two-phase algorithm for the `rubiks-cube-solver-01-run-20261206` make.fun bounty.

## How it works

The solver models the 3x3x3 cube in cubie coordinates (`cp`, `co`, `ep`, `eo`) and precomputes all Phase 1 (`twist`, `flip`, `slice`, `cp`) and Phase 2 (`cp`, `udep`, `sp`) move tables along with five pairwise BFS pruning tables (`twist×slice`, `flip×slice`, `twist×flip`, `cp×sp`, `udep×sp`) at startup. Each cube is searched across 6 symmetric orientations (3 axis rotations × normal/inverse) using iterative-deepening IDA* over total half-turn move length under a fixed, deterministic node-expansion budget (25,000,000 nodes across the set with unused-budget rollover), followed by move simplification and solution verification.

## Run & score locally

```bash
mkdir -p out scores
MAKEFUN_INPUT_DIR=kit/rubiks-cube-solver-01-run-20261206-kit/practice/input \
MAKEFUN_OUTPUT_DIR=out \
node main.ts

MAKEFUN_OUTPUT_DIR=out \
MAKEFUN_REFERENCE_DIR=kit/rubiks-cube-solver-01-run-20261206-kit/practice/reference \
MAKEFUN_SCORES_DIR=scores \
node kit/rubiks-cube-solver-01-run-20261206-kit/program/scorer/score.ts
```
