import type { Code, Currency } from "./currency.ts";
import { currencyFromCode } from "./currencies.ts";
import { DivisionByZeroError, IncompatibleCurrenciesError } from "./errors.ts";
import { round, type RoundingMode } from "./rounding.ts";

/**
 * Represents a monetary value with a specific currency.
 *
 * Amounts are stored as safe integers in minor currency units (e.g. cents
 * for USD), never as floating point decimals. Every method returns a new
 * Money instance; existing instances are never mutated.
 *
 * @example
 * ```typescript
 * import { Money, USD } from "./mod.ts";
 *
 * const money1 = new Money(100, USD);
 * const money2 = new Money(50, USD);
 *
 * const sum = money1.add(money2); // Money { amount: 150, currency: USD }
 * const difference = money1.subtract(money2); // Money { amount: 50, currency: USD }
 * const product = money1.multiply(2); // Money { amount: 200, currency: USD }
 * const quotient = money1.divide(2); // Money { amount: 50, currency: USD }
 * ```
 */
export class Money {
  /**
   * The amount of money.
   */
  private readonly _amount: number;

  /**
   * The currency of the money.
   */
  private readonly _currency: Currency;

  /**
   * Creates an instance of Money.
   *
   * @param amount - The amount of money, expressed as a safe integer number
   * of minor currency units (e.g. cents).
   * @param currency - The currency of the money, either a Currency object
   * or an ISO 4217 code string (resolved through the currency registry).
   * @throws TypeError if the amount is not a safe integer.
   * @throws UnknownCurrencyError if `currency` is a string that does not
   * match a known currency code.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(100, USD).currency.code; // "USD"
   * new Money(100, "USD").currency.code; // "USD", resolved through the registry
   * ```
   */
  constructor(amount: number, currency: Currency | Code) {
    if (!Number.isSafeInteger(amount)) {
      throw new TypeError("Amount must be a safe integer");
    }

    this._amount = amount;
    this._currency = typeof currency === "string"
      ? currencyFromCode(currency)
      : currency;
  }

  /**
   * Parses a decimal string into a Money, using exact string/BigInt
   * arithmetic so no floating point noise is ever introduced.
   *
   * The input must be an optionally-signed sequence of digits, with an
   * optional decimal point followed by more digits (e.g. `"10.50"`,
   * `"-0.34"`, `"10"`). Thousands separators, currency symbols, exponent
   * notation, and leading/trailing dots are rejected. Fractional digits
   * beyond the currency's `decimalPlaces` are rounded away using `mode`.
   *
   * @param input - The decimal string to parse.
   * @param currency - The currency of the money, either a Currency object
   * or an ISO 4217 code string.
   * @param mode - The rounding mode applied to any digits beyond
   * `decimalPlaces`. Defaults to "half-even".
   * @returns A new Money instance holding the parsed amount.
   * @throws SyntaxError if `input` is not a valid monetary amount string.
   * @throws TypeError if the parsed amount is not a safe integer.
   * @throws UnknownCurrencyError if `currency` is a string that does not
   * match a known currency code.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * Money.parse("10.50", USD).amount; // 1050
   * Money.parse("-0.34", USD).amount; // -34
   * ```
   */
  static parse(
    input: string,
    currency: Currency | Code,
    mode: RoundingMode = "half-even",
  ): Money {
    const resolvedCurrency = typeof currency === "string"
      ? currencyFromCode(currency)
      : currency;
    const dp = resolvedCurrency.decimalPlaces;

    const match = input.trim().match(/^([+-])?(\d+)(?:\.(\d+))?$/);
    if (!match) {
      throw new SyntaxError(`Invalid monetary amount: "${input}"`);
    }

    const sign = match[1] === "-" ? -1 : 1;
    const intDigits = match[2];
    const fracDigits = match[3] ?? "";

    const kept = fracDigits.slice(0, dp).padEnd(dp, "0");
    const remainder = fracDigits.slice(dp);

    let magnitude = BigInt(intDigits + kept);

    const trimmedRemainder = remainder.replace(/0+$/, "");
    if (trimmedRemainder.length > 0) {
      const firstDigit = trimmedRemainder[0];
      const classification = firstDigit > "5"
        ? "above"
        : firstDigit === "5"
        ? (trimmedRemainder.length > 1 ? "above" : "half")
        : "below";

      let bump: boolean;
      switch (mode) {
        case "trunc":
          bump = false;
          break;
        case "floor":
          bump = sign < 0;
          break;
        case "ceil":
          bump = sign > 0;
          break;
        case "half-away-from-zero":
          bump = classification !== "below";
          break;
        case "half-even":
        default:
          bump = classification === "above" ||
            (classification === "half" && magnitude % 2n === 1n);
          break;
      }

      if (bump) magnitude += 1n;
    }

    const amount = sign * Number(magnitude);
    if (!Number.isSafeInteger(amount)) {
      throw new TypeError("Amount must be a safe integer");
    }

    return new Money(amount, resolvedCurrency);
  }

  /**
   * Builds a Money from a decimal number, by routing it through
   * {@linkcode Money.parse} via `String(value)`. This makes float dust
   * behave correctly: `String(0.1 + 0.2)` is `"0.30000000000000004"`,
   * which parses to exactly 30 cents rather than misrounding.
   *
   * Limitation: values whose `String()` form uses exponent notation
   * (roughly `|value| >= 1e21`, or very small fractions) throw
   * SyntaxError, since `Money.parse` rejects exponent notation. Such
   * values are outside the safe money range anyway.
   *
   * @param value - The decimal number to convert. Must be finite.
   * @param currency - The currency of the money, either a Currency object
   * or an ISO 4217 code string.
   * @param mode - The rounding mode applied to any digits beyond
   * `decimalPlaces`. Defaults to "half-even".
   * @returns A new Money instance holding the converted amount.
   * @throws TypeError if `value` is not a finite number.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * Money.fromDecimal(10.5, USD).amount; // 1050
   * Money.fromDecimal(0.1 + 0.2, USD).amount; // 30, not 29 or 31
   * ```
   */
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

  /**
   * Reconstructs a Money from the shape produced by {@linkcode Money.toJSON},
   * typically the result of `JSON.parse`. Accepts `unknown` deliberately,
   * since that is the type of a `JSON.parse` result.
   *
   * @param value - The value to reconstruct a Money from.
   * @returns A new Money instance.
   * @throws TypeError if `value` is not a well-formed {@linkcode MoneyJSON}.
   * @throws UnknownCurrencyError if `value.currency` does not match a known
   * currency code.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * const original = new Money(1050, USD);
   * const roundTripped = Money.fromJSON(JSON.parse(JSON.stringify(original)));
   * roundTripped.equals(original); // true
   * ```
   */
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

  /**
   * Throws if `other` does not share this money's currency code. Used
   * internally by every method that combines or orders two Money values.
   *
   * @param other - The Money to compare currencies against.
   * @param verb - The action being attempted, used to phrase the error
   * message (e.g. "compare", "add").
   * @throws IncompatibleCurrenciesError if the currency codes differ.
   */
  private assertSameCurrency(other: Money, verb: string): void {
    if (this._currency.code !== other.currency.code) {
      throw new IncompatibleCurrenciesError(
        `Cannot ${verb} two moneys with different currencies`,
      );
    }
  }

  /**
   * Returns the amount of money.
   *
   * @returns The amount of money.
   */
  get amount(): number {
    return this._amount;
  }

  /**
   * Returns the amount as a floating point decimal number (e.g. 10.5 for
   * 1050 minor units of USD). Prefer {@linkcode Money.asDecimal} or
   * {@linkcode Money.toString} for display or serialization: dividing by a
   * power of ten can reintroduce floating point imprecision, and precision
   * can degrade beyond 2^53 minor units (amounts that large are already
   * rejected by the constructor).
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(1050, USD).asFloat; // 10.5
   * ```
   */
  get asFloat(): number {
    return Number(this._amount) / Math.pow(10, this._currency.decimalPlaces);
  }

  /**
   * asDecimal returns the amount of money as its decimal parts: a sign and
   * a non-negative integer part and decimal part.
   *
   * `integer` and `decimal` are always non-negative; the sign of the
   * amount is carried separately in `sign` (1 for zero and positive
   * amounts, -1 for negative amounts).
   *
   * For example new Money(1234, usd).asDecimal returns
   * { sign: 1, integer: 12, decimal: 34 }, and
   * new Money(-1234, usd).asDecimal returns
   * { sign: -1, integer: 12, decimal: 34 }.
   */
  get asDecimal(): { sign: 1 | -1; integer: number; decimal: number } {
    const scale = 10 ** this._currency.decimalPlaces;
    const abs = Math.abs(this._amount);

    return {
      sign: this._amount < 0 ? -1 : 1,
      integer: Math.floor(abs / scale),
      decimal: abs % scale,
    };
  }

  /**
   * Returns the currency of the money.
   *
   * @returns The currency of the money.
   */
  get currency(): Currency {
    return this._currency;
  }

  /**
   * Adds `other` to this money, returning a new Money instance. Both
   * operands must share a currency code; the result carries the same
   * currency as `this`.
   *
   * @param other - The Money to add.
   * @returns A new Money instance holding the sum.
   * @throws IncompatibleCurrenciesError if the currency codes differ.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(100, USD).add(new Money(50, USD)).amount; // 150
   * ```
   */
  add(other: Money): Money {
    this.assertSameCurrency(other, "add");
    return new Money(this._amount + other.amount, this._currency);
  }

  /**
   * Subtracts `other` from this money, returning a new Money instance.
   * Both operands must share a currency code; the result carries the same
   * currency as `this`.
   *
   * @param other - The Money to subtract.
   * @returns A new Money instance holding the difference.
   * @throws IncompatibleCurrenciesError if the currency codes differ.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(100, USD).subtract(new Money(50, USD)).amount; // 50
   * ```
   */
  subtract(other: Money): Money {
    this.assertSameCurrency(other, "subtract");
    return new Money(this._amount - other.amount, this._currency);
  }

  /**
   * Multiplies this money by `factor`, rounding the fractional result to
   * an integer minor unit using `mode`.
   *
   * @param factor - The multiplier. Must be a finite number.
   * @param mode - The rounding mode applied to the fractional result.
   * Defaults to "half-even".
   * @returns A new Money instance holding the product.
   * @throws TypeError if `factor` is not a finite number.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(1000, USD).multiply(2.5).amount; // 2500
   * ```
   */
  multiply(factor: number, mode: RoundingMode = "half-even"): Money {
    if (!Number.isFinite(factor)) {
      throw new TypeError("Factor must be a finite number");
    }

    return new Money(round(this._amount * factor, mode), this._currency);
  }

  /**
   * Divides this money by `divisor`, rounding the quotient to an integer
   * minor unit using `mode`.
   *
   * @param divisor - The divisor. Must be a finite, non-zero number.
   * @param mode - The rounding mode applied to the fractional result.
   * Defaults to "half-even".
   * @returns A new Money instance holding the quotient.
   * @throws TypeError if `divisor` is not a finite number.
   * @throws DivisionByZeroError if `divisor` is zero.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(100, USD).divide(3).amount; // 33
   * ```
   */
  divide(divisor: number, mode: RoundingMode = "half-even"): Money {
    if (!Number.isFinite(divisor)) {
      throw new TypeError("Divisor must be a finite number");
    }
    if (divisor === 0) {
      throw new DivisionByZeroError("Cannot divide by zero");
    }

    return new Money(round(this._amount / divisor, mode), this._currency);
  }

  /**
   * Checks whether this money is equal to `other`: same currency code and
   * same amount. Unlike {@linkcode Money.compare}, a currency mismatch
   * returns `false` rather than throwing.
   *
   * @param other - The Money to compare against.
   * @returns True if both the currency code and the amount match.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD, EUR } from "./currencies.ts";
   *
   * new Money(100, USD).equals(new Money(100, USD)); // true
   * new Money(100, USD).equals(new Money(100, EUR)); // false, no throw
   * ```
   */
  equals(other: Money): boolean {
    return this._currency.code === other.currency.code &&
      this._amount === other.amount;
  }

  /**
   * Compares this money to `other`, both of which must share a currency
   * code.
   *
   * @param other - The Money to compare against.
   * @returns -1 if this amount is less than `other`'s, 1 if greater, 0 if
   * equal.
   * @throws IncompatibleCurrenciesError if the currency codes differ.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(100, USD).compare(new Money(50, USD)); // 1
   * new Money(50, USD).compare(new Money(100, USD)); // -1
   * new Money(100, USD).compare(new Money(100, USD)); // 0
   * ```
   */
  compare(other: Money): -1 | 0 | 1 {
    this.assertSameCurrency(other, "compare");

    if (this._amount < other.amount) return -1;
    if (this._amount > other.amount) return 1;
    return 0;
  }

  /**
   * Checks whether this money is strictly less than `other`.
   *
   * @throws IncompatibleCurrenciesError if the currency codes differ.
   */
  lessThan(other: Money): boolean {
    return this.compare(other) === -1;
  }

  /**
   * Checks whether this money is less than or equal to `other`.
   *
   * @throws IncompatibleCurrenciesError if the currency codes differ.
   */
  lessThanOrEqual(other: Money): boolean {
    return this.compare(other) !== 1;
  }

  /**
   * Checks whether this money is strictly greater than `other`.
   *
   * @throws IncompatibleCurrenciesError if the currency codes differ.
   */
  greaterThan(other: Money): boolean {
    return this.compare(other) === 1;
  }

  /**
   * Checks whether this money is greater than or equal to `other`.
   *
   * @throws IncompatibleCurrenciesError if the currency codes differ.
   */
  greaterThanOrEqual(other: Money): boolean {
    return this.compare(other) !== -1;
  }

  /**
   * Checks whether the amount is exactly zero.
   */
  isZero(): boolean {
    return this._amount === 0;
  }

  /**
   * Checks whether the amount is strictly positive. Zero is neither
   * positive nor negative: `new Money(0, USD).isPositive()` is `false`.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(5, USD).isPositive(); // true
   * new Money(0, USD).isPositive(); // false, zero is neither
   * new Money(-5, USD).isPositive(); // false
   * ```
   */
  isPositive(): boolean {
    return this._amount > 0;
  }

  /**
   * Checks whether the amount is strictly negative. Zero is neither
   * positive nor negative: `new Money(0, USD).isNegative()` is `false`.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(-5, USD).isNegative(); // true
   * new Money(0, USD).isNegative(); // false, zero is neither
   * new Money(5, USD).isNegative(); // false
   * ```
   */
  isNegative(): boolean {
    return this._amount < 0;
  }

  /**
   * Calculates a percentage of this money, routed through
   * {@linkcode Money.multiply} so float noise is absorbed by the rounding
   * snap. Unrestricted: percentages above 100 (markups) and negative
   * percentages (discounts, adjustments) are both valid.
   *
   * @param percent - The percentage to calculate. Must be a finite number.
   * @param mode - The rounding mode applied to the fractional result.
   * Defaults to "half-even".
   * @returns A new Money instance representing `percent`% of this amount.
   * @throws TypeError if `percent` is not a finite number.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(1000, USD).percent(150).amount; // 1500
   * new Money(1000, USD).percent(-10).amount; // -100
   * ```
   */
  percent(percent: number, mode: RoundingMode = "half-even"): Money {
    if (!Number.isFinite(percent)) {
      throw new TypeError("Percent must be a finite number");
    }

    return this.multiply(percent / 100, mode);
  }

  /**
   * Returns a new Money with the sign of the amount flipped. Zero maps to
   * zero, not negative zero.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(100, USD).negate().amount; // -100
   * new Money(0, USD).negate().amount; // 0
   * ```
   */
  negate(): Money {
    return new Money(-this._amount || 0, this._currency);
  }

  /**
   * Returns a new Money with the absolute value of the amount.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(-100, USD).abs().amount; // 100
   * ```
   */
  abs(): Money {
    return new Money(Math.abs(this._amount), this._currency);
  }

  /**
   * Splits this money into shares proportional to `ratios`, without
   * creating or destroying minor units.
   *
   * Uses the largest-remainder method: each share first gets the floor of
   * its exact proportional amount, then the leftover minor units (at most
   * `ratios.length - 1` of them) are handed out one at a time to the shares
   * with the largest fractional remainder, breaking ties by the lower
   * index.
   *
   * Guarantees:
   * - The returned amounts always sum to exactly `this.amount`.
   * - The returned array has the same length and order as `ratios`.
   * - Leftover units go to the largest fractional remainders first; ties
   *   are broken by lower index in `ratios`.
   *
   * A single share's amount can be off by one minor unit from its true
   * proportional share in pathological floating point cases, but the sum
   * across all shares is always exact.
   *
   * @param ratios - The relative weight of each share. Must be a
   * non-empty array of non-negative finite numbers with a positive sum.
   * @returns An array of Money instances, one per ratio, summing exactly
   * to this money's amount.
   * @throws RangeError if `ratios` is empty, contains a non-finite or
   * negative number, or sums to zero.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(100, USD).allocate([1, 1, 1]).map((m) => m.amount); // [34, 33, 33]
   * new Money(5, USD).allocate([3, 7]).map((m) => m.amount); // [2, 3]
   * ```
   */
  allocate(ratios: readonly number[]): Money[] {
    if (
      ratios.length === 0 ||
      ratios.some((r) => !Number.isFinite(r) || r < 0) ||
      ratios.reduce((a, b) => a + b, 0) <= 0
    ) {
      throw new RangeError(
        "Ratios must be a non-empty array of non-negative finite numbers with a positive sum",
      );
    }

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

    return base.map((units) =>
      new Money(negative ? -units : units, this._currency)
    );
  }

  /**
   * Splits this money into `parts` equal shares (as equal as integer
   * minor units allow), using {@linkcode Money.allocate} with an array of
   * `parts` equal ratios of 1. Carries the same exactness and ordering
   * guarantees as `allocate`.
   *
   * @param parts - The number of shares to split into. Must be a
   * positive integer.
   * @returns An array of `parts` Money instances summing exactly to this
   * money's amount.
   * @throws RangeError if `parts` is not a positive integer.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * new Money(100, USD).split(3).map((m) => m.amount); // [34, 33, 33]
   * ```
   */
  split(parts: number): Money[] {
    if (!Number.isInteger(parts) || parts <= 0) {
      throw new RangeError("Parts must be a positive integer");
    }

    return this.allocate(new Array(parts).fill(1));
  }

  /**
   * Renders this money as a plain decimal string followed by its currency
   * code, e.g. `"10.50 USD"`. Currencies with no minor unit render with no
   * decimal point, e.g. `"100 JPY"`.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD, JPY } from "./currencies.ts";
   *
   * new Money(1050, USD).toString(); // "10.50 USD"
   * new Money(-34, USD).toString(); // "-0.34 USD"
   * new Money(100, JPY).toString(); // "100 JPY"
   * `${new Money(1050, USD)}`; // "10.50 USD", template literals call toString
   * ```
   */
  toString(): string {
    const { sign, integer, decimal } = this.asDecimal;
    const dp = this._currency.decimalPlaces;
    const s = sign < 0 ? "-" : "";
    const code = this._currency.code;

    return dp === 0
      ? `${s}${integer} ${code}`
      : `${s}${integer}.${String(decimal).padStart(dp, "0")} ${code}`;
  }

  /**
   * Returns the plain-object shape serialized by `JSON.stringify`: the
   * integer minor-unit amount and the currency code. Reconstruct with
   * {@linkcode Money.fromJSON}.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD } from "./currencies.ts";
   *
   * JSON.stringify(new Money(1050, USD)); // '{"amount":1050,"currency":"USD"}'
   * ```
   */
  toJSON(): MoneyJSON {
    return { amount: this._amount, currency: this._currency.code };
  }

  /**
   * Formats this money as a localized currency string using
   * `Intl.NumberFormat`. Minimum and maximum fraction digits default to
   * colbert's currency data (`decimalPlaces`), so trailing zeros always
   * render (`"$10.50"`, `"$10.00"`) and stay consistent with the rest of
   * the arithmetic. Pass `options` to override anything, e.g.
   * `{ currencyDisplay: "code" }`.
   *
   * Formats {@linkcode Money.asFloat}, which divides the integer minor-unit
   * amount by a power of ten; precision can degrade beyond 2^53 minor
   * units, but the constructor already rejects amounts that large.
   *
   * @param locale - A BCP 47 locale tag or list of tags. Optional; when
   * omitted, the runtime's default locale is used.
   * @param options - Additional `Intl.NumberFormatOptions`, spread after
   * colbert's defaults so callers can override any of them, including the
   * fraction digits.
   * @returns The formatted currency string.
   *
   * @example
   * ```typescript
   * import { Money } from "./money.ts";
   * import { USD, JPY } from "./currencies.ts";
   *
   * new Money(1050, USD).format("en-US"); // "$10.50"
   * new Money(1000, JPY).format("en-US"); // "¥1,000"
   * new Money(1050, USD).format("en-US", { currencyDisplay: "code" }); // "USD 10.50"
   * ```
   */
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
}

/**
 * The plain-object shape produced by {@linkcode Money.toJSON} and consumed
 * by {@linkcode Money.fromJSON}: an integer minor-unit amount and an ISO
 * 4217 currency code.
 *
 * @example
 * ```typescript
 * import type { MoneyJSON } from "./money.ts";
 *
 * const json: MoneyJSON = { amount: 1050, currency: "USD" };
 * ```
 */
export interface MoneyJSON {
  amount: number;
  currency: Code;
}
