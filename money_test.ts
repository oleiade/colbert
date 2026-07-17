import { assertEquals, assertThrows } from "@std/assert";
import { EUR, JPY, USD } from "./currencies.ts";
import { Money } from "./money.ts";
import { IncompatibleCurrenciesError } from "./errors.ts";

Deno.test("Money.constructor", async (t) => {
  await t.step("creates a Money object with an integer amount", () => {
    const m = new Money(100, USD);

    assertEquals(m.amount, 100);
    assertEquals(m.currency, USD);
  });

  await t.step("throws TypeError if amount is not an integer", () => {
    assertThrows(
      () => new Money(100.5, USD),
      TypeError,
      "Amount must be a safe integer",
    );
  });

  await t.step("throws TypeError if amount is NaN", () => {
    assertThrows(
      () => new Money(NaN, USD),
      TypeError,
      "Amount must be a safe integer",
    );
  });

  await t.step("throws TypeError if amount is not a safe integer", () => {
    assertThrows(
      () => new Money(2 ** 53, USD),
      TypeError,
      "Amount must be a safe integer",
    );
  });
});

Deno.test("Money.amountAsFloat", async (t) => {
  await t.step("converts the exact amount of decimal places to a float", () => {
    const m = new Money(10025, USD);

    const got = m.asFloat;

    assertEquals(got, 100.25);
  });

  await t.step("no decimals in currency with decimals doesn't add them", () => {
    const m = new Money(100, USD);

    const got = m.asFloat;

    assertEquals(got, 1);
  });
});

Deno.test("Money.asDecimal", async (t) => {
  await t.step("converts the exact amount of decimal places to a float", () => {
    const m = new Money(10025, USD);

    const got = m.asDecimal;

    assertEquals(got, { sign: 1, integer: 100, decimal: 25 });
  });

  await t.step("no decimals in currency with decimals doesn't add them", () => {
    const m = new Money(100, USD);

    const got = m.asDecimal;

    assertEquals(got, { sign: 1, integer: 1, decimal: 0 });
  });

  await t.step("negative amounts keep sign separate from the parts", () => {
    const m = new Money(-1234, USD);

    const got = m.asDecimal;

    assertEquals(got, { sign: -1, integer: 12, decimal: 34 });
  });

  await t.step("negative amount smaller than one unit", () => {
    const m = new Money(-34, USD);

    const got = m.asDecimal;

    assertEquals(got, { sign: -1, integer: 0, decimal: 34 });
  });

  await t.step("currency with no decimal places", () => {
    const m = new Money(100, JPY);

    const got = m.asDecimal;

    assertEquals(got, { sign: 1, integer: 100, decimal: 0 });
  });
});

Deno.test("Money.percent", async (t) => {
  await t.step("calculates percentage of the monetary amount", () => {
    const m = new Money(1000, USD);
    const percent = 50;
    const wantAmount = 500;

    const got = m.percent(percent);

    assertEquals(got.amount, wantAmount);
  });

  await t.step(
    "calculates floating point percentage of the monetary value",
    () => {
      const m = new Money(1000, USD);
      const percent = 33.33;
      const wantAmount = 333;

      const got = m.percent(percent);

      assertEquals(got.amount, wantAmount);
    },
  );

  await t.step(
    "calculates percentage of the monetary amount with decimal places",
    () => {
      const m = new Money(3827932, USD);
      const percent = 42;
      const wantAmount = 1607731;

      const got = m.percent(percent);

      assertEquals(got.amount, wantAmount);
    },
  );

  await t.step(
    "throws RangeError if the percent is not between 0 and 100",
    () => {
      const m = new Money(100, USD);
      const percent = 101;

      try {
        m.percent(percent);
      } catch (e) {
        assertEquals(e instanceof RangeError, true);
        assertEquals(
          (e as RangeError).message,
          "Percent must be between 0 and 100",
        );
      }
    },
  );
});

Deno.test("Money comparisons", async (t) => {
  await t.step("equals is true for same currency and amount", () => {
    assertEquals(new Money(100, USD).equals(new Money(100, USD)), true);
  });

  await t.step("equals is false for different amount", () => {
    assertEquals(new Money(100, USD).equals(new Money(50, USD)), false);
  });

  await t.step("equals is false for different currency, no throw", () => {
    assertEquals(new Money(100, USD).equals(new Money(100, EUR)), false);
  });

  await t.step("equals treats spread-copy currencies as equal", () => {
    assertEquals(
      new Money(100, USD).equals(new Money(100, { ...USD })),
      true,
    );
  });

  await t.step("compare returns 1 when this is greater", () => {
    assertEquals(new Money(100, USD).compare(new Money(50, USD)), 1);
  });

  await t.step("compare returns -1 when this is smaller", () => {
    assertEquals(new Money(50, USD).compare(new Money(100, USD)), -1);
  });

  await t.step("compare returns 0 when equal", () => {
    assertEquals(new Money(100, USD).compare(new Money(100, USD)), 0);
  });

  await t.step("compare throws on currency mismatch", () => {
    assertThrows(
      () => new Money(100, USD).compare(new Money(100, EUR)),
      IncompatibleCurrenciesError,
      "Cannot compare two moneys with different currencies",
    );
  });

  await t.step("ordering helpers truth table: 100 vs 50", () => {
    const bigger = new Money(100, USD);
    const smaller = new Money(50, USD);

    assertEquals(bigger.lessThan(smaller), false);
    assertEquals(smaller.lessThan(bigger), true);

    assertEquals(bigger.lessThanOrEqual(smaller), false);
    assertEquals(smaller.lessThanOrEqual(bigger), true);

    assertEquals(bigger.greaterThan(smaller), true);
    assertEquals(smaller.greaterThan(bigger), false);

    assertEquals(bigger.greaterThanOrEqual(smaller), true);
    assertEquals(smaller.greaterThanOrEqual(bigger), false);
  });

  await t.step("ordering helpers truth table: 100 vs 100", () => {
    const a = new Money(100, USD);
    const b = new Money(100, USD);

    assertEquals(a.lessThan(b), false);
    assertEquals(a.lessThanOrEqual(b), true);
    assertEquals(a.greaterThan(b), false);
    assertEquals(a.greaterThanOrEqual(b), true);
  });

  await t.step("isZero/isPositive/isNegative on zero", () => {
    const m = new Money(0, USD);

    assertEquals(m.isZero(), true);
    assertEquals(m.isPositive(), false);
    assertEquals(m.isNegative(), false);
  });

  await t.step("isZero/isPositive/isNegative on positive amount", () => {
    const m = new Money(5, USD);

    assertEquals(m.isZero(), false);
    assertEquals(m.isPositive(), true);
    assertEquals(m.isNegative(), false);
  });

  await t.step("isZero/isPositive/isNegative on negative amount", () => {
    const m = new Money(-5, USD);

    assertEquals(m.isZero(), false);
    assertEquals(m.isPositive(), false);
    assertEquals(m.isNegative(), true);
  });
});

Deno.test("Money.format", async (t) => {
  const testLocale = "fr-FR";

  await t.step("format ignores zero decimals", () => {
    const m = new Money(1000, USD);
    const wantFormat = "10 $US";

    // Normalize spaces produced by Intl.NumberFormat for comparison
    const gotFormat = m.format(testLocale).replace(/\u00A0/g, " ");

    assertEquals(gotFormat, wantFormat);
  });

  await t.step("format displays minimum amount of decimals", () => {
    const m = new Money(1020, USD);
    const wantFormat = "10,2 $US";

    // Normalize spaces produced by Intl.NumberFormat for comparison
    const gotFormat = m.format(testLocale).replace(/\u00A0/g, " ");

    assertEquals(gotFormat, wantFormat);
  });

  await t.step("format handles specific currency symbols", () => {
    const m = new Money(2345, EUR);
    const wantFormat = "23,45 €";

    // Normalize spaces produced by Intl.NumberFormat for comparison
    const gotFormat = m.format(testLocale).replace(/\u00A0/g, " ");

    assertEquals(gotFormat, wantFormat);
  });
});
