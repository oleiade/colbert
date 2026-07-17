import type { Money } from "./money.ts";
import { round } from "./rounding.ts";
import type { RoundingMode } from "./rounding.ts";

/**
 * Adds two Money objects together.
 *
 * @param lhs - The left-hand side Money object.
 * @param rhs - The right-hand side Money object.
 * @returns A new Money object representing the sum of the two Money objects.
 * @throws IncompatibleCurrenciesError if the currencies of the two Money objects do not match.
 */
export function add(lhs: Money, rhs: Money): Money {
  return lhs.add(rhs);
}

/**
 * Subtracts one Money object from another.
 *
 * @param lhs - The Money object to subtract from.
 * @param rhs - The Money object to subtract.
 * @returns A new Money object representing the result of the subtraction.
 * @throws IncompatibleCurrenciesError - If the currencies of the two Money objects do not match.
 */
export function subtract(lhs: Money, rhs: Money): Money {
  return lhs.subtract(rhs);
}

/**
 * Multiplies a given amount of money by a specified factor.
 *
 * @param money - The Money object containing the amount and currency to be multiplied.
 * @param factor - The number by which to multiply the money amount.
 * @param mode - The rounding mode applied to the fractional result. Defaults to "half-even".
 * @returns A new Money object with the multiplied amount and the same currency.
 * @throws TypeError if the factor is not a finite number.
 */
export function multiply(
  money: Money,
  factor: number,
  mode?: RoundingMode,
): Money {
  return money.multiply(factor, mode);
}

/**
 * Divides a given amount of money by a specified divisor.
 *
 * @param money - The Money object to be divided.
 * @param divisor - The number by which to divide the money amount.
 * @param mode - The rounding mode applied to the fractional result. Defaults to "half-even".
 * @returns A new Money object with the divided amount, rounded to the
 * nearest integer minor unit.
 * @throws TypeError if the divisor is not a finite number.
 * @throws DivisionByZeroError - If the divisor is zero.
 */
export function divide(
  money: Money,
  divisor: number,
  mode?: RoundingMode,
): Money {
  return money.divide(divisor, mode);
}

/**
 * @deprecated Use {@linkcode round} with mode "half-even" instead.
 */
export function bankersRounding(value: number, decimalPlaces: number): number {
  const multiplier = 10 ** decimalPlaces;
  return round(value * multiplier) / multiplier;
}

/**
 * Adds up an array of Money objects, all of which must share a currency
 * code.
 *
 * @param monies - The Money objects to sum. Must be non-empty.
 * @returns A new Money object holding the total.
 * @throws TypeError if `monies` is empty.
 * @throws IncompatibleCurrenciesError if any two elements have different
 * currency codes (surfaced from {@linkcode Money.add}).
 *
 * @example
 * ```typescript
 * import { sum } from "./operations.ts";
 * import { Money } from "./money.ts";
 * import { USD } from "./currencies.ts";
 *
 * sum([new Money(10, USD), new Money(20, USD), new Money(30, USD)]).amount; // 60
 * ```
 */
export function sum(monies: readonly Money[]): Money {
  if (monies.length === 0) {
    throw new TypeError("Cannot sum an empty array of moneys");
  }

  return monies.reduce((acc, money) => acc.add(money));
}
