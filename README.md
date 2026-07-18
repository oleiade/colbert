<p align="center"><img src="logo.png" alt="colbert logo"/></p>
<h1 align="center">Money handling in Typescript</h1>

<p align="center">
    <a href="https://choosealicense.com/licenses/mit/"><img src="https://img.shields.io/badge/License-MIT-green.svg" alt="MIT License"></a>
</p>

Colbert is a TypeScript-first library for precise currency and monetary operations.

Money is stored as safe integer minor units (e.g. cents for USD), never as a
floating point decimal, so arithmetic never silently invents or loses a
fraction of a cent. Every operation that can produce a fraction (multiply,
divide, percent, parsing a decimal string or number) rounds explicitly to an
integer minor unit, using a configurable rounding mode with banker's rounding
(half-even) as the default.

It runs anywhere TypeScript runs: Deno, Node.js, and browsers.

## Why Colbert?

* Integer minor-unit arithmetic with explicit, configurable rounding, instead of raw floating point math.
* Built-in ISO 4217 currency data, with customizable decimal handling for your own currencies.
* Locale-aware formatting for accurate currency display worldwide.
* TypeScript-first design for full type safety and developer experience.

## Install

Colbert is published on [JSR](https://jsr.io/@oleiade/colbert). It runs in
Deno, Node.js, and browser bundlers, through JSR's npm compatibility.

**Deno:**

```bash
deno add jsr:@oleiade/colbert
```

**Node.js, or any npm-based project (Vite, Next.js, Bun, and so on):**

```bash
npx jsr add @oleiade/colbert
```

This adds `@oleiade/colbert` to your `package.json` and points your package
manager at JSR to resolve it. From there you import it like any other package,
exactly as shown throughout this README:

```typescript
import { Money } from "@oleiade/colbert";
```

## Quick start

```typescript
import { Money } from "@oleiade/colbert";

// Construction: from minor units, from a decimal string, or from a decimal number
const price = new Money(1050, "USD");
const parsed = Money.parse("10.50", "USD");
const fromNumber = Money.fromDecimal(10.5, "USD");
price.equals(parsed) && price.equals(fromNumber); // true

// Chained arithmetic: add, subtract, multiply, and divide all return a new Money
const total = price
  .add(new Money(250, "USD"))
  .multiply(2)
  .divide(4);
total.amount; // 650

// Percent, unrestricted: markups above 100 and negative discounts are both valid
price.percent(15).amount; // 158, 15% of 10.50, half-even rounded

// Comparisons
price.greaterThan(new Money(500, "USD")); // true
price.equals(new Money(1050, "USD")); // true

// Allocate and split without losing a minor unit
price.allocate([1, 1, 1]).map((m) => m.amount); // [350, 350, 350]
price.split(3).map((m) => m.amount); // [350, 350, 350]

// Formatting and string conversion
price.format("en-US"); // "$10.50"
price.toString(); // "10.50 USD"

// JSON round trip
const json = JSON.stringify(price); // '{"amount":1050,"currency":"USD"}'
Money.fromJSON(JSON.parse(json)).equals(price); // true
```

`Money` also accepts a `Currency` object anywhere it accepts a code string,
for use with a custom, non-ISO-4217 currency: `new Money(100, myCurrency)`.

## Rounding

Every operation that can produce a fraction of a minor unit takes an optional
`RoundingMode` as its last argument. There are five modes:

| Mode | Behavior |
|------|----------|
| `"half-even"` | Round to nearest; ties go to the even neighbor (banker's rounding). Default everywhere in colbert. |
| `"half-away-from-zero"` | Round to nearest; ties go away from zero. Commercial rounding, required by some tax rules. |
| `"trunc"` | Drop the fractional part (toward zero). |
| `"floor"` | Round toward negative infinity. |
| `"ceil"` | Round toward positive infinity. |

Pass a mode as the last argument to `multiply`, `divide`, `percent`,
`Money.parse`, or `Money.fromDecimal`:

```typescript
import { Money } from "@oleiade/colbert";

new Money(105, "USD").divide(2).amount; // 52, half-even (default): 52.5 ties to 52
new Money(105, "USD").divide(2, "half-away-from-zero").amount; // 53
```

## API reference

### `Money`

| Static | Signature | Description |
|--------|-----------|-------------|
| `fromDecimal` | `(value: number, currency: Currency \| Code, mode?: RoundingMode) => Money` | Builds a Money from a decimal number (e.g. `10.5`). |
| `parse` | `(input: string, currency: Currency \| Code, mode?: RoundingMode) => Money` | Builds a Money from an exact decimal string (e.g. `"10.50"`). |
| `fromJSON` | `(value: unknown) => Money` | Reconstructs a Money from the shape produced by `toJSON`. |

| Getter | Type | Description |
|--------|------|-------------|
| `amount` | `number` | The amount in integer minor units. |
| `currency` | `Currency` | The currency of the amount. |
| `asFloat` | `number` | The amount as a floating point decimal. |
| `asDecimal` | `{ sign: 1 \| -1; integer: number; decimal: number }` | The amount split into sign, integer part, and decimal part. |

| Method | Signature | Description |
|--------|-----------|-------------|
| `add` | `(other: Money) => Money` | Adds two same-currency amounts. |
| `subtract` | `(other: Money) => Money` | Subtracts two same-currency amounts. |
| `multiply` | `(factor: number, mode?: RoundingMode) => Money` | Multiplies by a scalar factor. |
| `divide` | `(divisor: number, mode?: RoundingMode) => Money` | Divides by a scalar divisor. |
| `percent` | `(percent: number, mode?: RoundingMode) => Money` | Computes a percentage of the amount. Unrestricted range. |
| `negate` | `() => Money` | Flips the sign of the amount. |
| `abs` | `() => Money` | Returns the absolute value of the amount. |
| `allocate` | `(ratios: readonly number[]) => Money[]` | Splits proportionally to `ratios`, summing exactly to the original amount. |
| `split` | `(parts: number) => Money[]` | Splits into `parts` equal shares. |
| `equals` | `(other: Money) => boolean` | True iff same currency code and amount. Never throws. |
| `compare` | `(other: Money) => -1 \| 0 \| 1` | Orders two same-currency amounts. |
| `lessThan` / `lessThanOrEqual` / `greaterThan` / `greaterThanOrEqual` | `(other: Money) => boolean` | Ordering helpers built on `compare`. |
| `isZero` / `isPositive` / `isNegative` | `() => boolean` | Sign checks. Zero is neither positive nor negative. |
| `format` | `(locale?: string \| string[], options?: Intl.NumberFormatOptions) => string` | Locale-aware currency string, via `Intl.NumberFormat`. |
| `toString` | `() => string` | Plain decimal string with currency code, e.g. `"10.50 USD"`. |
| `toJSON` | `() => MoneyJSON` | Plain-object shape used by `JSON.stringify`. |

Methods that combine or order two `Money` values (`add`, `subtract`,
`compare`, and the ordering helpers) throw `IncompatibleCurrenciesError` when
the currency codes differ. `equals` is the one exception: a currency
mismatch returns `false` instead of throwing.

### Free functions

| Function | Signature | Description |
|----------|-----------|-------------|
| `add` | `(lhs: Money, rhs: Money) => Money` | Delegates to `lhs.add(rhs)`. |
| `subtract` | `(lhs: Money, rhs: Money) => Money` | Delegates to `lhs.subtract(rhs)`. |
| `multiply` | `(money: Money, factor: number, mode?: RoundingMode) => Money` | Delegates to `money.multiply(factor, mode)`. |
| `divide` | `(money: Money, divisor: number, mode?: RoundingMode) => Money` | Delegates to `money.divide(divisor, mode)`. |
| `sum` | `(monies: readonly Money[]) => Money` | Adds up a non-empty array of same-currency amounts. |
| `round` | `(value: number, mode?: RoundingMode) => number` | Rounds a number to an integer using the given mode. |
| `currencyFromCode` | `(code: string) => Currency` | Case-insensitive currency lookup; throws `UnknownCurrencyError` on an unknown code. |
| `isCurrencyCode` | `(code: string) => code is Code` | Strict (case-sensitive) type guard for `Code`. |
| `bankersRounding` | `(value: number, decimalPlaces: number) => number` | Deprecated: use `round` with mode `"half-even"` instead. |

### Currency data

| Value | Type | Description |
|-------|------|-------------|
| `Code` | `const object` | Every ISO 4217 code as a string constant, e.g. `Code.USD === "USD"`. |
| `USD`, `EUR`, `JPY`, ... | `Currency` | One exported const per ISO 4217 currency, uppercase-named. |
| `CURRENCIES` | `Readonly<Record<Code, Currency>>` | Every currency, keyed by its code. |

### Types

`Code`, `Currency`, `RoundingMode`, `MoneyJSON`.

### Errors

| Error | Thrown when |
|-------|-------------|
| `IncompatibleCurrenciesError` | Two Money values with different currency codes are combined or ordered. |
| `DivisionByZeroError` | Dividing a Money by zero. |
| `UnknownCurrencyError` | A currency code string does not match a known ISO 4217 code. |

## Breaking changes

Colbert is pre-1.0: breaking changes ship in minor versions. See
[CHANGELOG.md](./CHANGELOG.md) for the full list of breaking changes and
additions in each release.

## License

This project is licensed under the MIT License.

## Credits & Copyright

Logo by the incredibly talented
[Lola Nun](https://www.fiverr.com/lolanun?source=order_page_summary_seller_link).
