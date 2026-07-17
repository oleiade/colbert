import { Money } from "./money.ts";
import { DivisionByZeroError, IncompatibleCurrenciesError } from "./errors.ts";
import { round } from "./rounding.ts";

/**
 * Adds two Money objects together.
 *
 * @param lhs - The left-hand side Money object.
 * @param rhs - The right-hand side Money object.
 * @returns A new Money object representing the sum of the two Money objects.
 * @throws IncompatibleCurrenciesError if the currencies of the two Money objects do not match.
 */
export function add(lhs: Money, rhs: Money): Money {
  if (lhs.currency.code !== rhs.currency.code) {
    throw new IncompatibleCurrenciesError(
      "Cannot add two moneys with different currencies",
    );
  }

  return new Money(lhs.amount + rhs.amount, lhs.currency);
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
  if (lhs.currency.code !== rhs.currency.code) {
    throw new IncompatibleCurrenciesError(
      "Cannot subtract two moneys with different currencies",
    );
  }

  return new Money(lhs.amount - rhs.amount, lhs.currency);
}

/**
 * Multiplies a given amount of money by a specified factor.
 *
 * @param money - The Money object containing the amount and currency to be multiplied.
 * @param factor - The number by which to multiply the money amount.
 * @returns A new Money object with the multiplied amount and the same currency.
 * @throws TypeError if the factor is not a finite number.
 */
export function multiply(money: Money, factor: number): Money {
  if (!Number.isFinite(factor)) {
    throw new TypeError("Factor must be a finite number");
  }

  const multiplied = money.amount * factor;
  const rounded = bankersRounding(multiplied, 0);

  return new Money(
    rounded,
    money.currency,
  );
}

/**
 * Divides a given amount of money by a specified divisor.
 *
 * @param money - The Money object to be divided.
 * @param divisor - The number by which to divide the money amount.
 * @returns A new Money object with the divided amount, rounded to the
 * nearest integer minor unit.
 * @throws TypeError if the divisor is not a finite number.
 * @throws DivisionByZeroError - If the divisor is zero.
 */
export function divide(money: Money, divisor: number): Money {
  if (!Number.isFinite(divisor)) {
    throw new TypeError("Divisor must be a finite number");
  }
  if (divisor === 0) {
    throw new DivisionByZeroError("Cannot divide by zero");
  }

  return new Money(round(money.amount / divisor), money.currency);
}

/**
 * @deprecated Use {@linkcode round} with mode "half-even" instead.
 */
export function bankersRounding(value: number, decimalPlaces: number): number {
  const multiplier = 10 ** decimalPlaces;
  return round(value * multiplier) / multiplier;
}
