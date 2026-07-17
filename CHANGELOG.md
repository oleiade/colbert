# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## Unreleased - planned as 0.12.0

### Added

- Comparison API on `Money`: `equals`, `compare`, `lessThan`, `lessThanOrEqual`, `greaterThan`, `greaterThanOrEqual`, `isZero`, `isPositive`, `isNegative`.
- Fluent arithmetic methods on `Money`: `add`, `subtract`, `multiply`, `divide`, `percent`, `negate`, `abs`. The free functions in `operations.ts` are now thin wrappers around these methods.
- Rounding modes: a new `RoundingMode` type (`"half-even"`, `"half-away-from-zero"`, `"trunc"`, `"floor"`, `"ceil"`) and a `round` function, threaded through `multiply`, `divide`, and `percent`. Default is `"half-even"` everywhere, unchanged from before.
- `Money.parse` to build a `Money` from an exact decimal string (e.g. `"10.50"`), using string/BigInt arithmetic so no floating point noise is introduced.
- `Money.fromDecimal` to build a `Money` from a decimal `number`, routed through `Money.parse` so float dust rounds correctly.
- Serialization: `Money.prototype.toString`, `Money.prototype.toJSON`, and `Money.fromJSON` for a lossless round trip through `JSON.stringify`/`JSON.parse`.
- Allocation: `Money.prototype.allocate(ratios)` and `Money.prototype.split(parts)`, using the largest-remainder method so shares always sum exactly to the original amount.
- `sum(monies)` free function to add up an array of `Money` values.
- A currency registry: `CURRENCIES` (every currency keyed by its code), `currencyFromCode` (case-insensitive lookup, throws `UnknownCurrencyError` on an unknown code), and `isCurrencyCode` (strict type guard).
- `Money` and `Money.parse`/`Money.fromDecimal` now accept a plain ISO 4217 code string (e.g. `"USD"`) anywhere a `Currency` object was accepted, resolved through the registry.
- `TRY` (Turkish lira) currency constant.
- New `UnknownCurrencyError` error class.

### Changed

- **Breaking:** `Money.prototype.asDecimal` now returns `{ sign: 1 | -1, integer: number, decimal: number }` instead of `{ integer: number, decimal: number }`. `integer` and `decimal` are always non-negative; the sign is carried separately. The previous shape was wrong for negative amounts (it returned negative `integer`/`decimal` values via `Math.floor` and `%`).
- **Breaking:** the `Money` constructor now rejects any amount that is not a safe integer (`Number.isSafeInteger`), throwing `TypeError("Amount must be a safe integer")`. Previously only non-integers were rejected, so amounts beyond `2 ** 53` were silently accepted and lost precision.
- **Breaking:** `Money.prototype.format` now renders trailing zeros consistently with the currency's `decimalPlaces` (e.g. `"$10.50"` instead of `"$10.5"`, `"$10.00"` instead of `"$10"`). The `locale` parameter is now optional (defaults to the runtime's locale), and a second `options` parameter accepts any `Intl.NumberFormatOptions` to override the defaults.
- **Breaking:** `percent` no longer restricts its input to the 0..100 range. Percentages above 100 (markups) and negative percentages (discounts) are now valid. `percent` is also now a method on `Money` (`money.percent(10)`) in addition to matching the free-function style of the other operations.
- **Breaking:** ISO 4217 `decimalPlaces` corrections: `BIF`, `KRW`, `UGX`, `XAF`, `XOF`, `XPF` changed from 2 to 0; `UYI` changed from 3 to 0; `KWD` changed from 2 to 3; `UYW` changed from 2 to 4; `LAK` changed from 0 to 2; `XPD`, `XPT`, `XBA`, `XBB`, `XBC`, `XBD`, `XDR`, `XSU`, `XUA`, `XTS`, `XXX` changed from 2 to 0 (metal, fund, and special codes have no minor unit per ISO 4217; colbert represents that as 0, matching the existing `XAU`/`XAG` entries).
- **Breaking:** `Code` changed from a numeric-looking string enum to a `const` object plus a derived type (`Code.USD` still works; a plain `"USD"` literal is now also assignable wherever `Code` is expected).
- Currency compatibility between two `Money` values is now determined by comparing `currency.code`, not by comparing currency object references. Structurally identical currency objects (spread copies, JSON round trips) are now treated as compatible instead of throwing `IncompatibleCurrenciesError`.

### Fixed

- `divide` no longer throws on a non-exact division (e.g. `divide(new Money(100, USD), 3)`). The quotient is rounded to an integer minor unit instead of to the currency's decimal places.
- `multiply` and `divide` now validate their numeric argument up front, throwing a clear `TypeError` for `NaN` or `Infinity` instead of failing later with a misleading "Amount must be an integer" error.
