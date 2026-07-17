/**
 * @file mod.ts
 * @module colbert
 *
 * This module is the main entry point for the colbert library. It re-exports
 * everything needed to construct, manipulate, compare, and format monetary
 * values.
 *
 * @exports {Code, Currency} from "./currency.ts" - Currency code constant and interface.
 * @exports * from "./currencies.ts" - Per-currency consts, the CURRENCIES registry, and lookup helpers.
 * @exports {Money, MoneyJSON} from "./money.ts" - The Money class and its JSON shape.
 * @exports {add, subtract, multiply, divide, sum} from "./operations.ts" - Free-function wrappers around Money's arithmetic methods.
 * @exports {IncompatibleCurrenciesError, DivisionByZeroError, UnknownCurrencyError} from "./errors.ts" - Error classes thrown by Money and the currency registry.
 * @exports {round, RoundingMode} from "./rounding.ts" - The rounding primitive and its mode type.
 */
export { Code, type Currency } from "./currency.ts";
export * from "./currencies.ts";
export { Money, type MoneyJSON } from "./money.ts";
export { add, divide, multiply, subtract, sum } from "./operations.ts";
export {
  DivisionByZeroError,
  IncompatibleCurrenciesError,
  UnknownCurrencyError,
} from "./errors.ts";
export { round, type RoundingMode } from "./rounding.ts";
