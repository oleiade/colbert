import type { Currency } from "./currency.ts";
import { DivisionByZeroError, IncompatibleCurrenciesError } from "./errors.ts";
import { round, type RoundingMode } from "./rounding.ts";

/**
 * Represents a monetary value with a specific currency.
 *
 * @example
 * ```typescript
 * import { Money, add, subtract, multiply, divide, IncompatibleCurrenciesError, DivisionByZeroError } from "./money.ts";
 * import { Currency } from "./currency.ts";
 *
 * const usd = new Currency("USD");
 * const money1 = new Money(100, usd);
 * const money2 = new Money(50, usd);
 *
 * const sum = add(money1, money2); // Money { amount: 150, currency: Currency { code: "USD" } }
 * const difference = subtract(money1, money2); // Money { amount: 50, currency: Currency { code: "USD" } }
 * const product = multiply(money1, 2); // Money { amount: 200, currency: Currency { code: "USD" } }
 * const quotient = divide(money1, 2); // Money { amount: 50, currency: Currency { code: "USD" } }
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
   * @param amount - The amount of money, expressed as a safe integer number
   * of minor currency units (e.g. cents).
   * @param currency - The currency of the money.
   * @throws TypeError if the amount is not a safe integer.
   */
  constructor(amount: number, currency: Currency) {
    if (!Number.isSafeInteger(amount)) {
      throw new TypeError("Amount must be a safe integer");
    }

    this._amount = amount;
    this._currency = currency;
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

  format(locale: string): string {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: this._currency.code,
      minimumFractionDigits: 0,
      maximumFractionDigits: this._currency.decimalPlaces,
    }).format(this._amount / Math.pow(10, this._currency.decimalPlaces));
  }
}
