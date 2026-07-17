# Colbert Improvement Plan

Implementation plan for bringing `@oleiade/colbert` (TypeScript money library, Deno-first, published on JSR) from v0.10.0 to a correct, feature-complete v0.12.0.

This document is self-contained. It assumes no knowledge of prior conversations. It is written to be executed top to bottom by an AI coding agent or a human contributor.

## How to use this plan

- Work through the phases in order. Later phases depend on earlier ones.
- After every phase, run the verification loop (see Ground rules) and make one commit.
- Do not skip the test tables. They encode the exact expected behavior, including regressions found during the audit that the current test suite misses.
- When this plan and the current code disagree, this plan wins. When this plan is ambiguous, prefer the smallest change that satisfies the acceptance criteria.

## 1. Context: current state and confirmed defects

The library lives at the repo root (no `src/` directory). Entry point is `mod.ts` (see `deno.json` `exports`). Modules: `money.ts` (Money class), `operations.ts` (add, subtract, multiply, divide, bankersRounding), `currency.ts` (Code enum, Currency interface), `currencies.ts` (one exported const per ISO 4217 currency), `errors.ts` (2 error classes). Tests: `money_test.ts`, `operations_test.ts`, `mod_test.ts`. All 13 tests currently pass, but they only cover happy paths.

`Money` stores amounts as integer minor units (cents) in a JS `number`. Design intent: banker's rounding everywhere, immutable values, currency-aware operations.

Confirmed defects (all reproduced against v0.10.0):

| # | Defect | Evidence |
|---|--------|----------|
| D1 | `divide(new Money(100, USD), 3)` throws `TypeError: Amount must be an integer`. `operations.ts` rounds the quotient to `currency.decimalPlaces` decimal places, but amounts are already integer minor units, so the result keeps a fraction and the Money constructor rejects it. Any non-exact division fails for every currency with decimalPlaces > 0. Commit `ecf2fe8` fixed the identical bug in `multiply` (changed rounding target to 0); `divide` was never given the same fix. | `divide(100 USD, 3)` and `divide(100 USD, 7)` both throw |
| D2 | Currency equality uses object identity (`lhs.currency !== rhs.currency`). Structurally identical currency objects (spread copies, JSON round trips, second module instance) throw `IncompatibleCurrenciesError`. | `add(new Money(100, USD), new Money(50, {...USD}))` throws |
| D3 | ISO 4217 `decimalPlaces` data errors in `currencies.ts`: KRW, UGX, BIF, XAF, XOF, XPF have 2 (should be 0); KWD has 2 (should be 3); UYI has 3 (should be 0); UYW has 2 (should be 4); LAK has 0 (should be 2); metals and fund codes are inconsistent (XAU/XAG are 0 but XPD/XPT/XBA-XBD/XDR/XSU/XUA/XTS/XXX are 2). | grep of `decimalPlaces` vs the ISO 4217 published list |
| D4 | `asDecimal` is wrong for negative amounts: `new Money(-1234, USD).asDecimal` returns `{integer: -13, decimal: -34}` (uses `Math.floor` and `%` naively). | probe run |
| D5 | `format` drops trailing zeros: `$10.50` renders as `"$10.5"`, `$10.00` as `"$10"` (`minimumFractionDigits: 0`). Tests in `money_test.ts` and `mod_test.ts` enshrine this wrong behavior. `locale` is also a required parameter. | probe run |
| D6 | `percent` throws `RangeError` outside 0..100. 150% markups and negative adjustments are legitimate. Also API asymmetry: `percent` is a method while add/subtract/multiply/divide are free functions. | probe run |
| D7 | `new Money(2 ** 53 + 2, USD)` is accepted and silently imprecise. No `Number.isSafeInteger` check. | probe run |
| D8 | `multiply(money, NaN)` and `divide(money, NaN/Infinity)` are not validated up front and fail late with the misleading "Amount must be an integer" error. | code reading |
| D9 | Import cycles: `money.ts` imports from `operations.ts` which imports `Money` from `money.ts`; `operations.ts` also imports errors from `./mod.ts` (the entry point) creating a mod -> operations -> mod cycle. `money.ts` imports `bankersRounding` and `divide` it never uses. | code reading |
| D10 | README claims `npm install @oleiade/colbert` but the package does not exist on npm (registry returns Not found). Only JSR has it. | registry check |
| D11 | Documentation drift: README usage example contains a syntax error (`const left.percent(10)`) and uses `multiply`/`divide` without importing them; README calls the class "Amount" and the method "percentage"; `money.ts` class JSDoc shows `new Currency("USD")` (Currency is an interface) and imports errors from the wrong module; `currency.ts` example uses a non-existent `decimalDigits` field and claims the enum prints `147` (it is a string enum); `currencies.ts` header mentions `decimalDigits`. | code reading |
| D12 | CI runs `deno fmt` without `--check`, so the formatting step can never fail. `deno.json` has a dead `dev` task pointing at a non-existent `main.ts`. `mod_test.ts` duplicates the three format tests from `money_test.ts`. | code reading |

Missing table-stakes features (no defect, just absent): comparisons (equals, compare, greater/less, isZero), allocation (split money without losing cents), decimal/string construction (`"10.50"`), serialization (toJSON/fromJSON/toString), fluent method API, rounding mode selection.

## 2. Ground rules

- Runtime: Deno 2.x. Run everything with the system `deno`.
- No new runtime dependencies. Test-only and build-only dependencies from JSR are allowed (`@std/assert` already present, `@deno/dnt` added in Phase 9).
- All exported symbols keep explicit type annotations (JSR "no slow types" requirement). Run `deno publish --dry-run` to check.
- Every exported symbol gets a JSDoc block with at least one `@example` where behavior is non-obvious. Every `@example` must be valid, runnable code. Validate examples by pasting them into a scratch file and running them.
- Tests use `Deno.test` with `t.step`, `assertEquals` and `assertThrows` from `@std/assert`. Replace the existing `try/catch` assertion pattern with `assertThrows` wherever you touch a test: the current pattern passes vacuously when nothing throws.
- Style: match the existing code (2-space indent, JSDoc-heavy, named exports only). `deno fmt` decides all formatting arguments.
- Commits: conventional commit format, one commit per phase (suggested messages given per phase). The repo owner prefers jujutsu (`jj`); use it if available, plain git otherwise.
- Breaking changes are acceptable (pre-1.0) but each one must be listed in the new CHANGELOG.md (Phase 8).

Verification loop (run after every phase):

```sh
deno fmt --ignore="**/*.md"
deno lint
deno check mod.ts
deno test
```

All four must exit 0 with all tests passing before you commit.

## 3. Target architecture

Final module dependency graph (a DAG, no cycles):

```
currency.ts      (Code const + type, Currency interface)        imports: nothing
errors.ts        (all error classes)                            imports: nothing
rounding.ts      (RoundingMode, round)                          imports: nothing
currencies.ts    (currency consts, CURRENCIES, currencyFromCode) imports: currency, errors
money.ts         (Money class, all methods)                     imports: currency, currencies, errors, rounding
operations.ts    (free-function wrappers, sum, bankersRounding) imports: money, errors, rounding
mod.ts           (re-exports everything public)                 imports: all of the above
```

Final public API surface (everything exported from `mod.ts`):

```
Class      Money
  static   fromDecimal(value, currency, mode?), parse(input, currency, mode?), fromJSON(value)
  getters  amount, currency, asFloat, asDecimal
  methods  add, subtract, multiply, divide, percent, negate, abs,
           allocate, split,
           equals, compare, lessThan, lessThanOrEqual, greaterThan, greaterThanOrEqual,
           isZero, isPositive, isNegative,
           format, toString, toJSON

Values     Code (const object), all per-currency consts (USD, EUR, ...), CURRENCIES
Types      Code, Currency, RoundingMode, MoneyJSON
Functions  add, subtract, multiply, divide, sum, round,
           currencyFromCode, isCurrencyCode,
           bankersRounding (deprecated)
Errors     IncompatibleCurrenciesError, DivisionByZeroError, UnknownCurrencyError
```

Semantics that apply across the whole plan:

- Amounts are always safe integers in minor units. The Money constructor is the single enforcement point.
- Two moneys are currency-compatible iff `a.currency.code === b.currency.code`. Never compare currency objects by reference.
- All arithmetic that can produce fractions rounds to integer minor units with a `RoundingMode`, default `"half-even"`.
- Operations returning Money always return new instances. Money is immutable.
- Zero is neither positive nor negative.

## 4. Phase 1: rounding module and structural cleanup

Goal: create the rounding primitive everything else uses, break the mod.ts import cycle, fix the CI formatting check, clean dead config.

### 4.1 Create `rounding.ts`

New file. Content (adjust JSDoc as needed, keep signatures exactly):

```ts
/**
 * Strategies for rounding a fractional value to an integer amount of
 * minor currency units.
 *
 * - "half-even": round to nearest; ties go to the even neighbor (banker's
 *   rounding). Default everywhere in colbert. Minimizes cumulative bias.
 * - "half-away-from-zero": round to nearest; ties go away from zero.
 *   Commercial rounding, required by many tax rules.
 * - "trunc": drop the fractional part (toward zero).
 * - "floor": round toward negative infinity.
 * - "ceil": round toward positive infinity.
 */
export type RoundingMode =
  | "half-even"
  | "half-away-from-zero"
  | "trunc"
  | "floor"
  | "ceil";

/**
 * Rounds a value to an integer using the given rounding mode.
 *
 * Values are first snapped to 8 decimal places to absorb floating point
 * noise from prior arithmetic (e.g. 100 * 1.005 === 100.49999999999999
 * is treated as 100.5). Callers therefore must not rely on distinctions
 * finer than 1e-8.
 */
export function round(value: number, mode: RoundingMode = "half-even"): number {
  const snapped = +value.toFixed(8);

  // The `|| 0` on every return normalizes -0 to 0: Math.trunc(-0.5),
  // Math.floor(-0.4), and sign * 0 all produce -0 otherwise, which trips
  // strict equality checks in tests and serialization.
  switch (mode) {
    case "trunc":
      return Math.trunc(snapped) || 0;
    case "floor":
      return Math.floor(snapped) || 0;
    case "ceil":
      return Math.ceil(snapped) || 0;
  }

  const sign = snapped < 0 ? -1 : 1;
  const abs = Math.abs(snapped);
  const floor = Math.floor(abs);
  // Snap again: the subtraction reintroduces representation error.
  const fraction = +(abs - floor).toFixed(8);

  if (fraction > 0.5) return sign * (floor + 1);
  if (fraction < 0.5) return sign * floor || 0;
  if (mode === "half-away-from-zero") return sign * (floor + 1);
  return sign * (floor % 2 === 0 ? floor : floor + 1) || 0;
}
```

### 4.2 Rewire `operations.ts` internals

- Change the error import from `./mod.ts` to `./errors.ts` (kills the mod -> operations -> mod cycle).
- Reimplement `bankersRounding(value, decimalPlaces)` as a thin wrapper over `round`:

```ts
/**
 * @deprecated Use {@linkcode round} with mode "half-even" instead.
 */
export function bankersRounding(value: number, decimalPlaces: number): number {
  const multiplier = 10 ** decimalPlaces;
  return round(value * multiplier) / multiplier;
}
```

- Keep the existing `bankersRounding` tests in `operations_test.ts` passing unchanged (they pin the wrapper).

### 4.3 Remove unused imports in `money.ts`

`money.ts` imports `bankersRounding` and `divide` but uses only `multiply`. Trim the import to `multiply` for now. (Phase 4 removes this import entirely.)

### 4.4 Tooling fixes

- `.github/workflows/ci.yml`: change the fmt step to `deno fmt --check --ignore="**/*.md"`. Add a final step `deno publish --dry-run` (catches slow-type and metadata errors in CI).
- `deno.json`: remove the dead `dev` task. Add tasks:

```json
"tasks": {
  "test": "deno test",
  "check": "deno fmt --check --ignore=\"**/*.md\" && deno lint && deno check mod.ts && deno test"
}
```

- Add `npm/` to a new `.gitignore` (Phase 9 builds into it).

### 4.5 Tests for `round`

New file `rounding_test.ts`. Table-driven over (value, mode, expected):

| value | half-even | half-away-from-zero | trunc | floor | ceil |
|-------|-----------|---------------------|-------|-------|------|
| 2.5   | 2  | 3  | 2  | 2  | 3  |
| 3.5   | 4  | 4  | 3  | 3  | 4  |
| -2.5  | -2 | -3 | -2 | -3 | -2 |
| -3.5  | -4 | -4 | -3 | -4 | -3 |
| 2.4   | 2  | 2  | 2  | 2  | 3  |
| 2.6   | 3  | 3  | 2  | 2  | 3  |
| -2.4  | -2 | -2 | -2 | -3 | -2 |
| -2.6  | -3 | -3 | -2 | -3 | -2 |
| 7     | 7  | 7  | 7  | 7  | 7  |
| 0.5   | 0  | 1  | 0  | 0  | 1  |
| -0.5  | 0  | -1 | 0  | -1 | 0  |

Plus one float-noise case: `round(100 * 1.005)` (which is 100.49999999999999) must be 100 under "half-even" (snaps to 100.5, tie, 100 is even) and 101 under "half-away-from-zero".

### 4.6 Definition of done

- `rounding.ts` exists with the exact exported signatures above.
- No module imports from `./mod.ts`.
- Verification loop green. CI workflow updated.
- Commit: `refactor: extract rounding module and untangle entry point imports`

## 5. Phase 2: correctness fixes

Goal: fix every confirmed defect in existing behavior (D1, D2, D3, D4, D7, D8). This phase is release-worthy on its own as v0.11.0.

### 5.1 Fix `divide` (D1)

In `operations.ts`, the quotient must be rounded to integer minor units, not to `decimalPlaces` decimals:

```ts
export function divide(money: Money, divisor: number): Money {
  if (!Number.isFinite(divisor)) {
    throw new TypeError("Divisor must be a finite number");
  }
  if (divisor === 0) {
    throw new DivisionByZeroError("Cannot divide by zero");
  }
  return new Money(round(money.amount / divisor), money.currency);
}
```

(Phase 4 moves the implementation into a Money method and threads the rounding mode; the free function keeps this behavior.)

### 5.2 Validate `multiply` factor (D8)

At the top of `multiply`: `if (!Number.isFinite(factor)) throw new TypeError("Factor must be a finite number");`

### 5.3 Currency compatibility by code (D2)

In `add` and `subtract`, replace `lhs.currency !== rhs.currency` with `lhs.currency.code !== rhs.currency.code`. Keep the existing error messages ("Cannot add two moneys with different currencies", "Cannot subtract two moneys with different currencies").

### 5.4 Money constructor: safe integer guard (D7)

```ts
if (!Number.isSafeInteger(amount)) {
  throw new TypeError("Amount must be a safe integer");
}
```

This single check replaces the current `!Number.isInteger(amount) || isNaN(amount)` (the isNaN clause was already redundant). Update the two constructor tests in `money_test.ts` for the new message and convert them to `assertThrows`. Because every operation constructs its result through this constructor, overflow anywhere now fails loudly.

### 5.5 ISO 4217 data corrections (D3)

In `currencies.ts` change `decimalPlaces` for exactly these currencies:

| Currency | From | To |
|----------|------|----|
| BIF | 2 | 0 |
| KRW | 2 | 0 |
| UGX | 2 | 0 |
| XAF | 2 | 0 |
| XOF | 2 | 0 |
| XPF | 2 | 0 |
| UYI | 3 | 0 |
| KWD | 2 | 3 |
| UYW | 2 | 4 |
| LAK | 0 | 2 |
| XPD, XPT | 2 | 0 |
| XBA, XBB, XBC, XBD | 2 | 0 |
| XDR, XSU, XUA, XTS, XXX | 2 | 0 |

Convention adopted: ISO lists the metal, fund, and special codes (X-codes above) with no minor unit ("N.A."); colbert represents those as 0, matching the existing XAU/XAG entries. Add a code comment on one of them stating this convention.

Add a data audit test in a new `currencies_test.ts` that pins the full exceptional sets and asserts everything else is 2:

```ts
const ZERO = ["BIF","CLP","DJF","GNF","ISK","JPY","KMF","KRW","PYG","RWF","UGX","UYI","VND","VUV","XAF","XOF","XPF"];
const THREE = ["BHD","IQD","JOD","KWD","LYD","OMR","TND"];
const FOUR = ["CLF","UYW"];
const NO_MINOR_UNIT = ["XAU","XAG","XPD","XPT","XBA","XBB","XBC","XBD","XDR","XSU","XUA","XTS","XXX"];
```

Iterate over every exported currency (use the CURRENCIES map once Phase 5 lands; until then, import the consts explicitly or iterate `Object.entries` of a local list) and assert: code in ZERO or NO_MINOR_UNIT implies 0, in THREE implies 3, in FOUR implies 4, otherwise 2. Also assert for every entry that `currency.code` matches its export name.

### 5.6 Fix `asDecimal` for negatives (D4)

Breaking change to the return shape. New contract: `{ sign: 1 | -1, integer: number, decimal: number }` with `integer` and `decimal` always non-negative, `sign` is 1 for zero.

```ts
get asDecimal(): { sign: 1 | -1; integer: number; decimal: number } {
  const scale = 10 ** this._currency.decimalPlaces;
  const abs = Math.abs(this._amount);
  return {
    sign: this._amount < 0 ? -1 : 1,
    integer: Math.floor(abs / scale),
    decimal: abs % scale,
  };
}
```

Update the two existing `asDecimal` tests and add: `(-1234 USD) -> {sign: -1, integer: 12, decimal: 34}`, `(-34 USD) -> {sign: -1, integer: 0, decimal: 34}`, `(100 JPY) -> {sign: 1, integer: 100, decimal: 0}`.

### 5.7 New regression tests

Add to `operations_test.ts`:

| Case | Expected |
|------|----------|
| `divide(new Money(100, USD), 3).amount` | 33 |
| `divide(new Money(100, USD), 7).amount` | 14 |
| `divide(new Money(103, USD), 2).amount` | 52 (51.5 tie, even neighbor) |
| `divide(new Money(105, USD), 2).amount` | 52 (52.5 tie, even neighbor) |
| `divide(new Money(100, USD), -4).amount` | -25 |
| `divide(new Money(1000, JPY), 3).amount` | 333 |
| `divide(m, NaN)` / `divide(m, Infinity)` | throws TypeError |
| `multiply(m, NaN)` | throws TypeError |
| `add(new Money(100, USD), new Money(50, {...USD})).amount` | 150 (spread copy works) |
| `new Money(2 ** 53, USD)` | throws TypeError |

### 5.8 Definition of done

- All new tests pass; full verification loop green.
- Optional checkpoint release: bump `deno.json` version to `0.11.0`, tag `v0.11.0`, push tag (publishes to JSR). Do this only if the repo owner wants the fixes out before the feature work; otherwise continue.
- Commit: `fix: correct division rounding, currency equality, ISO 4217 data, and negative asDecimal`

## 6. Phase 3: comparison API

Goal: make Money comparable without reaching into `.amount`.

### 6.1 Private helper in `money.ts`

```ts
private assertSameCurrency(other: Money, verb: string): void {
  if (this._currency.code !== other.currency.code) {
    throw new IncompatibleCurrenciesError(
      `Cannot ${verb} two moneys with different currencies`,
    );
  }
}
```

(`money.ts` may now import `IncompatibleCurrenciesError` from `./errors.ts`; that is cycle-free.)

### 6.2 Methods on Money

Exact signatures and semantics:

```ts
equals(other: Money): boolean
  // true iff same currency code AND same amount. Different currency: false, no throw.

compare(other: Money): -1 | 0 | 1
  // Throws IncompatibleCurrenciesError ("Cannot compare two moneys with different currencies")
  // on currency mismatch. Otherwise sign of (this.amount - other.amount).

lessThan(other: Money): boolean            // compare(other) === -1
lessThanOrEqual(other: Money): boolean     // compare(other) !== 1
greaterThan(other: Money): boolean         // compare(other) === 1
greaterThanOrEqual(other: Money): boolean  // compare(other) !== -1

isZero(): boolean       // amount === 0
isPositive(): boolean   // amount > 0
isNegative(): boolean   // amount < 0
```

Document on `isPositive`/`isNegative` that zero is neither.

### 6.3 Tests

New `Deno.test("Money comparisons", ...)` block in `money_test.ts`:

- `new Money(100, USD).equals(new Money(100, USD))` is true; different amount false; `new Money(100, USD).equals(new Money(100, EUR))` is false (no throw); spread-copy currency `{...USD}` still equal.
- compare: (100, 50) -> 1, (50, 100) -> -1, (100, 100) -> 0; USD vs EUR throws `IncompatibleCurrenciesError`.
- Full truth table for the four ordering helpers on the pairs (100 vs 50) and (100 vs 100).
- isZero/isPositive/isNegative on amounts 0, 5, -5 (verify zero is neither positive nor negative).

### 6.4 Definition of done

- Verification loop green.
- Commit: `feat: add comparison API to Money`

## 7. Phase 4: fluent arithmetic, rounding modes, percent, negate/abs

Goal: methods-first API, configurable rounding, complete the import-cycle removal (D6, D9 remainder).

### 7.1 Move arithmetic into Money methods

Implement in `money.ts` (importing `round` and `RoundingMode` from `./rounding.ts`, errors from `./errors.ts`):

```ts
add(other: Money): Money
  // assertSameCurrency(other, "add"); new Money(this._amount + other.amount, this._currency)

subtract(other: Money): Money
  // assertSameCurrency(other, "subtract"); analogous

multiply(factor: number, mode: RoundingMode = "half-even"): Money
  // TypeError "Factor must be a finite number" unless Number.isFinite(factor)
  // new Money(round(this._amount * factor, mode), this._currency)

divide(divisor: number, mode: RoundingMode = "half-even"): Money
  // TypeError "Divisor must be a finite number" unless finite
  // DivisionByZeroError "Cannot divide by zero" if divisor === 0
  // new Money(round(this._amount / divisor, mode), this._currency)

percent(percent: number, mode: RoundingMode = "half-even"): Money
  // TypeError "Percent must be a finite number" unless finite
  // this.multiply(percent / 100, mode). No range restriction: 150 and -5 are valid.

negate(): Money   // new Money(-this._amount || 0, this._currency)  (the || 0 normalizes -0)
abs(): Money      // new Money(Math.abs(this._amount), this._currency)
```

Keep the existing error messages produced via `assertSameCurrency` identical to the current free-function messages.

### 7.2 Turn `operations.ts` into thin delegates

```ts
export function add(lhs: Money, rhs: Money): Money {
  return lhs.add(rhs);
}
// subtract/multiply/divide analogous; multiply and divide accept and
// forward an optional mode: (money, factor, mode?) / (money, divisor, mode?).
```

Keep all JSDoc on the free functions (they are public API). After this, `money.ts` no longer imports anything from `operations.ts`. Verify the final import graph matches the DAG in section 3.

### 7.3 Remove the percent range restriction

Delete the `RangeError` branch. Replace the "throws RangeError if the percent is not between 0 and 100" test with: `new Money(1000, USD).percent(150).amount === 1500` and `new Money(1000, USD).percent(-10).amount === -100`, plus `percent(NaN)` throws TypeError.

Preserve the intent of commit `7e1beac` (percent routes through multiply so float noise is absorbed by the rounding snap): keep the existing tests `percent(33.33)` of 1000 -> 333 and `percent(42)` of 3827932 -> 1607731.

### 7.4 Tests

- Chaining: `new Money(1000, USD).add(new Money(500, USD)).multiply(2).divide(4).amount === 750`.
- Immutability: after `m.add(...)`, `m.amount` is unchanged.
- Mode threading: `new Money(105, USD).divide(2).amount === 52` (default half-even) and `new Money(105, USD).divide(2, "half-away-from-zero").amount === 53`; `multiply(new Money(1, USD), 0.5, "ceil").amount === 1`.
- negate/abs: on 100, -100, and 0 (negate(0).amount is 0, not -0: `Object.is(result, 0)` true).
- Free functions still work and still throw the exact legacy messages on currency mismatch.

### 7.5 Definition of done

- Verification loop green. No import cycles remain.
- Commit: `feat: add fluent arithmetic methods, rounding modes, and unrestricted percent`

## 8. Phase 5: codes, construction, parsing, serialization

Goal: get values into and out of Money safely: decimal strings, decimal numbers, JSON, plain code strings (D11 partially, plus missing features).

### 8.1 Replace the `Code` enum with a const object

In `currency.ts`:

```ts
export const Code = {
  AED: "AED",
  AFN: "AFN",
  // ... every code currently in the enum, unchanged ...
  ZWL: "ZWL",
} as const;

export type Code = (typeof Code)[keyof typeof Code];
```

`Code.USD` value access keeps working, so `currencies.ts` needs no changes. The type now accepts plain `"USD"` literals wherever `Code` is expected. This is a mild breaking change for consumers using the enum in type positions; note it in the CHANGELOG. Fix the `Code` JSDoc while here: it is a string constant map, not a numeric enum, and the example output is `"USD"`, not `147`.

### 8.2 Currency registry in `currencies.ts`

At the bottom of `currencies.ts`:

```ts
export const CURRENCIES: Readonly<Record<Code, Currency>> = {
  AED, AFN, ALL, /* ... every const in the file ... */ ZWL,
};

export function isCurrencyCode(code: string): code is Code {
  // Strict, no case normalization: a type guard that accepted "usd"
  // would claim "usd" is assignable to Code, which is false.
  return code in CURRENCIES;
}

export function currencyFromCode(code: string): Currency {
  const normalized = code.toUpperCase();
  if (!isCurrencyCode(normalized)) {
    throw new UnknownCurrencyError(`Unknown currency code: ${code}`);
  }
  return CURRENCIES[normalized];
}
```

`Record<Code, Currency>` makes TypeScript enforce exhaustiveness of the map. Add `UnknownCurrencyError` to `errors.ts` (same shape as the existing classes, `name = "UnknownCurrencyError"`).

### 8.3 Constructor accepts codes

```ts
constructor(amount: number, currency: Currency | Code) {
  // safe-integer guard from Phase 2 stays first
  this._currency = typeof currency === "string" ? currencyFromCode(currency) : currency;
  this._amount = amount;
}
```

`new Money(100, "USD")` now works without importing the USD const. Custom `Currency` objects (user-defined codes/decimalPlaces) remain supported; only the string path goes through the registry. For dynamic runtime strings, users call `currencyFromCode` (guards with `isCurrencyCode`).

### 8.4 `Money.parse`: exact decimal-string parsing

```ts
static parse(
  input: string,
  currency: Currency | Code,
  mode: RoundingMode = "half-even",
): Money
```

Algorithm (exact string/BigInt arithmetic, no floats):

1. Resolve currency (as in 8.3). Let `dp = currency.decimalPlaces`.
2. `const match = input.trim().match(/^([+-])?(\d+)(?:\.(\d+))?$/);` If no match, throw `SyntaxError` with message `` `Invalid monetary amount: "${input}"` ``. Rejected on purpose: thousands separators, currency symbols, exponent notation, leading/trailing dots, empty string.
3. `sign = match[1] === "-" ? -1 : 1`; `intDigits = match[2]`; `fracDigits = match[3] ?? ""`.
4. `kept = fracDigits.slice(0, dp).padEnd(dp, "0")`; `remainder = fracDigits.slice(dp)`.
5. `let magnitude = BigInt(intDigits + kept);` (minor units, unsigned).
6. Decide whether to bump `magnitude` by 1 from `remainder` and `mode`:
   - Strip trailing zeros from `remainder`. If empty: no bump.
   - Otherwise classify against half of one minor unit: `above` if first digit > "5", or first digit === "5" with more digits remaining after the strip; `half` if exactly "5"; `below` otherwise.
   - `trunc`: never bump. `floor`: bump iff sign < 0. `ceil`: bump iff sign > 0. `half-away-from-zero`: bump iff not `below`. `half-even`: bump iff `above`, or `half` and `magnitude % 2n === 1n`.
7. `const amount = sign * Number(magnitude);` If `!Number.isSafeInteger(amount)`, throw TypeError "Amount must be a safe integer". Return `new Money(amount, resolvedCurrency)`.

### 8.5 `Money.fromDecimal`

```ts
static fromDecimal(
  value: number,
  currency: Currency | Code,
  mode: RoundingMode = "half-even",
): Money {
  if (!Number.isFinite(value)) {
    throw new TypeError("Value must be a finite number");
  }
  return Money.parse(String(value), currency, mode);
}
```

Routing through `parse` makes float dust behave correctly: `String(0.1 + 0.2)` is `"0.30000000000000004"`, which parses to exactly 30 cents. Document the limitation: values whose `String()` form uses exponent notation (|v| >= 1e21 or tiny fractions) throw SyntaxError; such values are outside the safe money range anyway.

### 8.6 `toString`

```ts
toString(): string {
  const { sign, integer, decimal } = this.asDecimal;
  const dp = this._currency.decimalPlaces;
  const s = sign < 0 ? "-" : "";
  const code = this._currency.code;
  return dp === 0
    ? `${s}${integer} ${code}`
    : `${s}${integer}.${String(decimal).padStart(dp, "0")} ${code}`;
}
```

### 8.7 JSON round trip

```ts
export interface MoneyJSON {
  amount: number;
  currency: Code;
}
```

(Declare in `money.ts`, export from `mod.ts`.)

```ts
toJSON(): MoneyJSON {
  return { amount: this._amount, currency: this._currency.code };
}

static fromJSON(value: unknown): Money {
  if (
    typeof value !== "object" || value === null ||
    !Number.isSafeInteger((value as MoneyJSON).amount) ||
    typeof (value as MoneyJSON).currency !== "string"
  ) {
    throw new TypeError("Invalid Money JSON");
  }
  const { amount, currency } = value as MoneyJSON;
  return new Money(amount, currencyFromCode(currency));
}
```

`fromJSON` accepts `unknown` deliberately: the input typically comes from `JSON.parse`. Unknown currency codes surface as `UnknownCurrencyError`.

### 8.8 Exports

Add to `mod.ts`: `CURRENCIES`, `currencyFromCode`, `isCurrencyCode`, `UnknownCurrencyError`, `round`, `type RoundingMode`, `type MoneyJSON`, `sum` (Phase 6). Keep everything already exported.

### 8.9 Tests

`Money.parse` (USD unless stated):

| Input | Expected amount |
|-------|-----------------|
| `"10.50"` | 1050 |
| `"10.5"` | 1050 |
| `"10"` | 1000 |
| `"+10.50"` | 1050 |
| `"-0.34"` | -34 |
| `"0.005"` | 0 (tie, kept 00 even) |
| `"0.015"` | 2 (tie, kept 01 odd) |
| `"10.505"` | 1050 (tie, 1050 even) |
| `"10.515"` | 1052 (tie, 1051 odd) |
| `"10.5051"` | 1051 (above half) |
| `"10.5049"` | 1050 (below half) |
| `"10.005"` with mode `"half-away-from-zero"` | 1001 |
| `"-10.005"` with mode `"floor"` | -1001 |
| `"-10.005"` with mode `"trunc"` | -1000 |
| `"100"` JPY | 100 |
| `"100.5"` JPY | 100 (tie, 100 even) |
| `"101.5"` JPY | 102 |
| `"12.3456"` BHD (3 dp) | 12346 (above half) |

Throws SyntaxError: `""`, `"1,000.00"`, `"10.00 USD"`, `"$10"`, `".5"`, `"10."`, `"1e5"`, `"NaN"`. Throws UnknownCurrencyError: `Money.parse("10", "ZZZ" as Code)`.

`Money.fromDecimal`: `(10.5, USD) -> 1050`; `(0.1 + 0.2, USD) -> 30`; `(-12.345, USD) -> -1234` (tie on kept 1234, even); `(10, JPY) -> 10`; `(NaN, USD)` and `(Infinity, USD)` throw TypeError.

Constructor: `new Money(100, "USD").currency.code === "USD"`; `new Money(100, "usd" as Code)` resolves too (the registry lookup is case-insensitive at runtime for plain-JS callers, even though the type only admits uppercase codes); `new Money(100, "ZZZ" as Code)` throws UnknownCurrencyError. Registry: `isCurrencyCode("usd")` is false (strict), while `currencyFromCode("usd")` resolves.

`toString`: `1050 USD -> "10.50 USD"`; `-34 USD -> "-0.34 USD"`; `0 USD -> "0.00 USD"`; `100 JPY -> "100 JPY"`; `12345 BHD -> "12.345 BHD"`; template literal interpolation works.

JSON: `JSON.stringify(new Money(1050, USD))` is `{"amount":1050,"currency":"USD"}`; `Money.fromJSON(JSON.parse(...)).equals(original)`; `fromJSON({amount: 10.5, currency: "USD"})` throws TypeError; `fromJSON({amount: 100, currency: "ZZZ"})` throws UnknownCurrencyError; `fromJSON(null)` and `fromJSON("x")` throw TypeError.

Registry: `currencyFromCode("eur").code === "EUR"`; `isCurrencyCode("USD")` true, `isCurrencyCode("ZZZ")` false; `CURRENCIES.USD === USD` (same object).

### 8.10 Definition of done

- Verification loop green, `deno publish --dry-run` clean (new exports carry explicit types).
- Commit: `feat: add parsing, decimal construction, JSON serialization, and string currency codes`

## 9. Phase 6: allocation

Goal: split amounts without creating or destroying minor units.

### 9.1 `Money.allocate`

```ts
allocate(ratios: readonly number[]): Money[]
```

Validation: throw `RangeError("Ratios must be a non-empty array of non-negative finite numbers with a positive sum")` when the array is empty, any ratio is not a finite number, any ratio is negative, or the sum of ratios is 0.

Algorithm (largest-remainder method):

```ts
const total = ratios.reduce((a, b) => a + b, 0);
const negative = this._amount < 0;
const work = Math.abs(this._amount);
const exact = ratios.map((r) => (work * r) / total);
const base = exact.map(Math.floor);
let remainder = work - base.reduce((a, b) => a + b, 0);
const order = exact
  .map((value, index) => ({ fraction: value - base[index], index }))
  .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
for (const { index } of order) {
  if (remainder === 0) break;
  base[index] += 1;
  remainder -= 1;
}
base[0] += remainder; // float-slop safety net; mathematically remainder is 0 here
return base.map((units) => new Money(negative ? -units : units, this._currency));
```

Guarantees to document: the results sum exactly to the original amount; results are in ratio order; leftover minor units go to the entries with the largest fractional parts, ties broken by lower index. Per-share values can be off by one unit from the true proportional share in pathological float cases, but the sum is always exact.

### 9.2 `Money.split`

```ts
split(parts: number): Money[] {
  if (!Number.isInteger(parts) || parts <= 0) {
    throw new RangeError("Parts must be a positive integer");
  }
  return this.allocate(new Array(parts).fill(1));
}
```

### 9.3 `sum` free function in `operations.ts`

```ts
export function sum(monies: readonly Money[]): Money {
  if (monies.length === 0) {
    throw new TypeError("Cannot sum an empty array of moneys");
  }
  return monies.reduce((acc, money) => acc.add(money));
}
```

Currency mismatches surface naturally as `IncompatibleCurrenciesError` from `add`.

### 9.4 Tests

| Case | Expected amounts |
|------|------------------|
| `new Money(100, USD).allocate([1, 1, 1])` | [34, 33, 33] |
| `new Money(100, USD).allocate([70, 30])` | [70, 30] |
| `new Money(101, USD).allocate([1, 1])` | [51, 50] |
| `new Money(5, USD).allocate([3, 7])` | [2, 3] (fractions tie at .5, lower index wins) |
| `new Money(-100, USD).allocate([1, 1, 1])` | [-34, -33, -33] |
| `new Money(0, USD).allocate([1, 2])` | [0, 0] |
| `new Money(100, USD).allocate([0, 1])` | [0, 100] |
| `new Money(100, USD).split(3)` | [34, 33, 33] |
| `new Money(1000, JPY).split(7)` | sums to 1000, each part 142 or 143 |

Throws RangeError: `allocate([])`, `allocate([-1, 2])`, `allocate([0, 0])`, `allocate([NaN, 1])`, `split(0)`, `split(-1)`, `split(2.5)`.

Exactness sweep (deterministic loop, no randomness): for every `amount` in `[1, 7, 99, 100, 101, 999, 12345, 982451]` and every `ratios` in `[[1,1,1], [1,2,3], [7,3], [1,1,1,1,1,1,1], [2,5,93]]`, assert the allocated parts sum to exactly `amount` and each part is an integer.

`sum`: `[10, 20, 30] USD -> 60`; single element returns equal money; empty throws TypeError; mixed USD/EUR throws IncompatibleCurrenciesError.

### 9.5 Definition of done

- Verification loop green.
- Commit: `feat: add allocation, split, and sum`

## 10. Phase 7: formatting

Goal: fix D5 and make `format` flexible.

### 10.1 New `format`

```ts
format(
  locale?: string | string[],
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: this._currency.code,
    minimumFractionDigits: this._currency.decimalPlaces,
    maximumFractionDigits: this._currency.decimalPlaces,
    ...options,
  }).format(this.asFloat);
}
```

Behavior changes: trailing zeros now render (`$10.50`, `$10.00`); `locale` is optional (undefined uses the runtime default locale); callers can override anything via `options` (e.g. `{currencyDisplay: "code"}` or looser fraction digits). Document that fraction digits follow colbert's currency data, which keeps `format` consistent with the arithmetic; and that `asFloat` may lose precision beyond 2^53 minor units (amounts that large are rejected by the constructor anyway).

### 10.2 Tests

Update the three format tests in `money_test.ts` (expected values become `"10,00 $US"`, `"10,20 $US"`, `"23,45 €"` for fr-FR). Delete the duplicated format tests from `mod_test.ts` entirely (D12); keep `mod_test.ts` as a smoke test that imports from `./mod.ts` and exercises one construction, one operation, and one comparison through the public entry point.

Add: `new Money(1050, USD).format("en-US") === "$10.50"`; `new Money(1000, USD).format("en-US") === "$10.00"`; `new Money(1000, JPY).format("en-US") === "¥1,000"`; options override: `new Money(1050, USD).format("en-US", { currencyDisplay: "code" })` contains `"USD"`. Keep normalizing non-breaking spaces in assertions as the existing tests do.

### 10.3 Definition of done

- Verification loop green.
- Commit: `fix: format renders currency decimal places and accepts Intl options`

## 11. Phase 8: documentation

Goal: fix D11, document the new API, add a changelog.

### 11.1 Fix all JSDoc drift

- `money.ts` class example: rewrite to valid code importing `{ Money, USD }` from the module and using the method API.
- `currency.ts`: `Currency` example must use `decimalPlaces` and compile; `Code` docs already fixed in Phase 5, double-check.
- `currencies.ts` header: `decimalDigits` -> `decimalPlaces`, mention `symbol`.
- Every new symbol from Phases 1-7 has JSDoc with `@example` blocks that actually run.

### 11.2 Rewrite README

Keep the logo/header. Required sections and content:

1. Pitch (existing copy is fine, tone down "eliminates floating-point errors" to what is true: integer minor-unit arithmetic with explicit rounding).
2. Install: JSR (`deno add jsr:@oleiade/colbert`, `npx jsr add @oleiade/colbert`) and npm (`npm install @oleiade/colbert`, only after Phase 9 ships; wire the README update to that release).
3. Quick start: one runnable example covering construction (`new Money(1050, "USD")`, `Money.parse("10.50", "USD")`, `Money.fromDecimal(10.5, "USD")`), chained arithmetic, `percent`, comparisons, `allocate`/`split`, `format`, `toString`, JSON round trip.
4. Rounding section: the five modes, half-even default, how to pass a mode.
5. API reference tables regenerated from the actual surface (section 3 of this plan). Fix "Amount class" -> `Money`, "percentage" -> `percent`.
6. Breaking-changes note pointing at CHANGELOG.md.

Every code block must be validated by running it (copy into a scratch file, `deno run` it against the local `mod.ts`).

### 11.3 CHANGELOG.md

Create with entries for 0.11.0 and 0.12.0 (or a single 0.12.0 if released together). List every breaking change explicitly: `asDecimal` shape, constructor safe-integer rejection, `format` output, `percent` range lift, currency data corrections (name the currencies), `Code` enum -> const object.

### 11.4 Definition of done

- All README snippets run. Verification loop green.
- Commit: `docs: rewrite README, fix API doc drift, add changelog`

## 12. Phase 9: npm distribution and release

Goal: make the npm install story true (D10).

### 12.1 dnt build script

Add `@deno/dnt` to `deno.json` imports: `"@deno/dnt": "jsr:@deno/dnt@^0.42"`. Create `scripts/build_npm.ts`:

```ts
import { build, emptyDir } from "@deno/dnt";

const denoJson = JSON.parse(Deno.readTextFileSync("deno.json"));

await emptyDir("./npm");

await build({
  entryPoints: ["./mod.ts"],
  outDir: "./npm",
  shims: {},
  test: false,
  typeCheck: "both",
  package: {
    name: denoJson.name,
    version: denoJson.version,
    description:
      "Type-safe money and currency handling for TypeScript. Integer minor-unit arithmetic, ISO 4217 currencies, explicit rounding.",
    license: "MIT",
    repository: { type: "git", url: "git+https://github.com/oleiade/colbert.git" },
    bugs: { url: "https://github.com/oleiade/colbert/issues" },
    keywords: ["money", "currency", "finance", "iso4217", "typescript", "deno"],
    sideEffects: false,
    engines: { node: ">=18" },
  },
  postBuild() {
    Deno.copyFileSync("LICENSE", "npm/LICENSE");
    Deno.copyFileSync("README.md", "npm/README.md");
  },
});
```

`test: false` because the suite already runs under Deno in CI; skipping test transpilation avoids shim dependencies. Add task `"build:npm": "deno run -A scripts/build_npm.ts"` to `deno.json`. Verify locally: `deno task build:npm` succeeds and `node -e "console.log(require('./npm/script/mod.js').USD.code)"` prints `USD`.

### 12.2 Publish workflow

Append to the job in `.github/workflows/publish.yml` after the `deno publish` step:

```yaml
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          registry-url: "https://registry.npmjs.org"

      - name: Build npm package
        run: deno task build:npm

      - name: Publish to npm
        run: npm publish --provenance --access public
        working-directory: npm
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

The existing `id-token: write` permission covers `--provenance`.

### 12.3 Manual prerequisites (repo owner, not the agent)

- Ensure the `oleiade` scope exists on npm and the account can publish `@oleiade/colbert`.
- Create an npm granular access token with publish rights and add it as the `NPM_TOKEN` repository secret on GitHub.

The agent must stop and flag these if it cannot verify they are done; the workflow will fail without them.

### 12.4 Release

- Bump `deno.json` version to `0.12.0`.
- Update the README install section to include npm for real.
- Commit: `build: publish to npm via dnt`.
- Tag `v0.12.0` and push the tag. Verify the workflow publishes to both JSR and npm, then `npm view @oleiade/colbert version` shows 0.12.0.

## 13. Explicitly out of scope

- Currency conversion / exchange rates: needs a rate source; out of scope for a value-object library. Revisit only on user demand.
- BigInt amounts: safe-integer minor units cover about 90 trillion USD; the constructor guard makes the ceiling loud. Revisit if someone hits the guard in practice.
- Generating `currencies.ts` from the ISO 4217 published spreadsheet: the data changes rarely; the Phase 5.5 audit test is the guard. Revisit when ISO amends the list.
- Property-based testing (fast-check): would add a dependency; the deterministic sweep in Phase 9.4 covers the allocation invariant. Revisit if rounding bugs recur.
- Locale-aware parsing (`"1.234,56"`): `Money.parse` is intentionally strict; locale parsing is ambiguous without a locale tag. Revisit as a separate `parseLocale(input, locale, currency)` if requested.

## 14. Final acceptance checklist

Run from a clean checkout after all phases:

1. `deno task check` exits 0 (fmt, lint, type check, all tests).
2. `deno publish --dry-run` exits 0.
3. `deno task build:npm` exits 0 and the Node smoke command in 12.1 prints `USD`.
4. Smoke script (paste into `scratch.ts`, run `deno run scratch.ts`, delete after): every line must hold.

```ts
import { Money, sum, USD } from "./mod.ts";
import { assertEquals } from "@std/assert";

assertEquals(new Money(100, USD).divide(3).amount, 33);
assertEquals(new Money(100, USD).add(new Money(50, { ...USD })).amount, 150);
assertEquals(new Money(-1234, USD).asDecimal, { sign: -1, integer: 12, decimal: 34 });
assertEquals(new Money(1050, "USD").format("en-US"), "$10.50");
assertEquals(new Money(1000, USD).percent(150).amount, 1500);
assertEquals(Money.parse("10.50", "USD").toString(), "10.50 USD");
assertEquals(new Money(100, USD).allocate([1, 1, 1]).map((m) => m.amount), [34, 33, 33]);
assertEquals(Money.fromJSON(JSON.parse(JSON.stringify(new Money(42, USD)))).amount, 42);
assertEquals(sum([new Money(10, USD), new Money(20, USD)]).amount, 30);
assertEquals(new Money(105, USD).divide(2, "half-away-from-zero").amount, 53);
console.log("all good");
```

5. README code blocks all run.
6. CHANGELOG.md lists every breaking change from section 11.3.
