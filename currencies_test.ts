import { assertEquals } from "@std/assert";
import * as currencies from "./currencies.ts";
import {
  CURRENCIES,
  currencyFromCode,
  isCurrencyCode,
  USD,
} from "./currencies.ts";
import type { Currency } from "./currency.ts";

// Data audit for ISO 4217 decimalPlaces. Pins the full set of exceptions;
// everything not listed here is expected to have 2 decimal places.
const ZERO = [
  "BIF",
  "CLP",
  "DJF",
  "GNF",
  "ISK",
  "JPY",
  "KMF",
  "KRW",
  "PYG",
  "RWF",
  "UGX",
  "UYI",
  "VND",
  "VUV",
  "XAF",
  "XOF",
  "XPF",
];
const THREE = ["BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"];
const FOUR = ["CLF", "UYW"];
const NO_MINOR_UNIT = [
  "XAU",
  "XAG",
  "XPD",
  "XPT",
  "XBA",
  "XBB",
  "XBC",
  "XBD",
  "XDR",
  "XSU",
  "XUA",
  "XTS",
  "XXX",
];

function isCurrency(value: unknown): value is Currency {
  return (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    "decimalPlaces" in value &&
    "name" in value &&
    "symbol" in value
  );
}

Deno.test("currencies decimalPlaces audit", () => {
  for (const [exportName, value] of Object.entries(currencies)) {
    if (!isCurrency(value)) continue;

    const expected =
      ZERO.includes(value.code) || NO_MINOR_UNIT.includes(value.code)
        ? 0
        : THREE.includes(value.code)
        ? 3
        : FOUR.includes(value.code)
        ? 4
        : 2;

    assertEquals(
      value.decimalPlaces,
      expected,
      `${value.code}.decimalPlaces should be ${expected}`,
    );
    assertEquals(
      value.code,
      exportName,
      `export ${exportName} should have code ${exportName}`,
    );
  }
});

Deno.test("currency registry", async (t) => {
  await t.step("currencyFromCode normalizes case", () => {
    assertEquals(currencyFromCode("eur").code, "EUR");
  });

  await t.step("isCurrencyCode is true for a known uppercase code", () => {
    assertEquals(isCurrencyCode("USD"), true);
  });

  await t.step("isCurrencyCode is false for an unknown code", () => {
    assertEquals(isCurrencyCode("ZZZ"), false);
  });

  await t.step("isCurrencyCode is strict: no case normalization", () => {
    assertEquals(isCurrencyCode("usd"), false);
  });

  await t.step("CURRENCIES.USD is the same object as the USD export", () => {
    assertEquals(CURRENCIES.USD === USD, true);
  });
});
