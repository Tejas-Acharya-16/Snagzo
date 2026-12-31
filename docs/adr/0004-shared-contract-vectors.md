# 0004. Keep TypeScript and Java honest with shared test vectors

**Status:** accepted, Dec 2026

## Context
Prices, coupons, encryption, event hashes, request signing and Fit Studio exist in both TypeScript (the Worker,
the fallback) and Java (the Core, the back office). If they drift, a buyer sees one total and pays another.

## Decision
One language owns each rule and writes vectors; the other reads them in its tests.
- Shop rules: TypeScript config, written by `npm run contracts` to `contracts/commerce.json` and `contracts/vectors/quote.json`.
- Fit Studio: Java owns `FitEngine` and `FlawPlacer` and writes `contracts/vectors/fit.json`. `src/lib/fit.ts` must match every case.
- Encryption, event hashes and pricing grades: `pii.json`, `chain.json`, `pricing.json`.
CI fails if the vectors are out of date or either side disagrees.

## Consequences
- Changing a rule means changing it in its owner, regenerating, and committing both. Reviews see the whole change.
- Vectors are plain JSON, so a third language could join without new tooling.
