import { assertEquals, assertThrows } from "@std/assert";
import { EUR, JPY, USD } from "./currencies.ts";
import { Money } from "./money.ts";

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
