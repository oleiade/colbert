import { assertEquals, assertThrows } from "@std/assert";
import type { Code } from "./currency.ts";
import { BHD, EUR, JPY, USD } from "./currencies.ts";
import { Money } from "./money.ts";
import {
  DivisionByZeroError,
  IncompatibleCurrenciesError,
  UnknownCurrencyError,
} from "./errors.ts";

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

  await t.step("accepts an ISO 4217 code string in place of a Currency", () => {
    assertEquals(new Money(100, "USD").currency.code, "USD");
  });

  await t.step(
    "resolves a lowercase code string at runtime (type only admits uppercase)",
    () => {
      assertEquals(new Money(100, "usd" as Code).currency.code, "USD");
    },
  );

  await t.step("throws UnknownCurrencyError for an unknown code string", () => {
    assertThrows(
      () => new Money(100, "ZZZ" as Code),
      UnknownCurrencyError,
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

  await t.step("percent allows values above 100 (markup)", () => {
    const m = new Money(1000, USD);

    assertEquals(m.percent(150).amount, 1500);
  });

  await t.step("percent allows negative values (discount)", () => {
    const m = new Money(1000, USD);

    assertEquals(m.percent(-10).amount, -100);
  });

  await t.step("percent throws TypeError if percent is not finite", () => {
    const m = new Money(1000, USD);

    assertThrows(
      () => m.percent(NaN),
      TypeError,
      "Percent must be a finite number",
    );
  });
});

Deno.test("Money arithmetic", async (t) => {
  await t.step("add returns the sum in a new instance", () => {
    const lhs = new Money(100, USD);
    const rhs = new Money(50, USD);

    assertEquals(lhs.add(rhs).amount, 150);
  });

  await t.step("add throws on currency mismatch", () => {
    assertThrows(
      () => new Money(100, USD).add(new Money(50, EUR)),
      IncompatibleCurrenciesError,
      "Cannot add two moneys with different currencies",
    );
  });

  await t.step("subtract returns the difference in a new instance", () => {
    const lhs = new Money(100, USD);
    const rhs = new Money(50, USD);

    assertEquals(lhs.subtract(rhs).amount, 50);
  });

  await t.step("subtract throws on currency mismatch", () => {
    assertThrows(
      () => new Money(100, USD).subtract(new Money(50, EUR)),
      IncompatibleCurrenciesError,
      "Cannot subtract two moneys with different currencies",
    );
  });

  await t.step("multiply throws TypeError for a non-finite factor", () => {
    assertThrows(
      () => new Money(100, USD).multiply(NaN),
      TypeError,
      "Factor must be a finite number",
    );
  });

  await t.step("divide throws TypeError for a non-finite divisor", () => {
    assertThrows(
      () => new Money(100, USD).divide(Infinity),
      TypeError,
      "Divisor must be a finite number",
    );
  });

  await t.step("divide throws DivisionByZeroError for a zero divisor", () => {
    assertThrows(
      () => new Money(100, USD).divide(0),
      DivisionByZeroError,
      "Cannot divide by zero",
    );
  });

  await t.step("chains fluently across operations", () => {
    const result = new Money(1000, USD)
      .add(new Money(500, USD))
      .multiply(2)
      .divide(4);

    assertEquals(result.amount, 750);
  });

  await t.step("operations do not mutate the receiver", () => {
    const m = new Money(1000, USD);

    m.add(new Money(500, USD));

    assertEquals(m.amount, 1000);
  });

  await t.step("divide threads the rounding mode", () => {
    assertEquals(new Money(105, USD).divide(2).amount, 52);
    assertEquals(
      new Money(105, USD).divide(2, "half-away-from-zero").amount,
      53,
    );
  });

  await t.step("multiply threads the rounding mode", () => {
    assertEquals(new Money(1, USD).multiply(0.5, "ceil").amount, 1);
  });

  await t.step("negate flips the sign", () => {
    assertEquals(new Money(100, USD).negate().amount, -100);
    assertEquals(new Money(-100, USD).negate().amount, 100);
  });

  await t.step("negate of zero is zero, not negative zero", () => {
    const result = new Money(0, USD).negate();

    assertEquals(result.amount, 0);
    assertEquals(Object.is(result.amount, 0), true);
  });

  await t.step("abs returns the absolute value", () => {
    assertEquals(new Money(100, USD).abs().amount, 100);
    assertEquals(new Money(-100, USD).abs().amount, 100);
    assertEquals(new Money(0, USD).abs().amount, 0);
  });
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

  await t.step("format renders trailing zeros for a whole amount", () => {
    const m = new Money(1000, USD);
    const wantFormat = "10,00 $US";

    // Normalize spaces produced by Intl.NumberFormat for comparison
    const gotFormat = m.format(testLocale).replace(/\u00A0/g, " ");

    assertEquals(gotFormat, wantFormat);
  });

  await t.step("format displays the full decimal places", () => {
    const m = new Money(1020, USD);
    const wantFormat = "10,20 $US";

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

  await t.step("format defaults to en-US style output", () => {
    assertEquals(new Money(1050, USD).format("en-US"), "$10.50");
  });

  await t.step("format renders trailing zeros in en-US too", () => {
    assertEquals(new Money(1000, USD).format("en-US"), "$10.00");
  });

  await t.step(
    "format renders zero-decimal currencies without a decimal point",
    () => {
      const gotFormat = new Money(1000, JPY).format("en-US").replace(
        /\u00A0/g,
        " ",
      );

      assertEquals(gotFormat, "¥1,000");
    },
  );

  await t.step("format options override colbert's defaults", () => {
    const gotFormat = new Money(1050, USD).format("en-US", {
      currencyDisplay: "code",
    });

    assertEquals(gotFormat.includes("USD"), true);
  });
});

Deno.test("Money.parse", async (t) => {
  const cases: Array<[input: string, expected: number]> = [
    ["10.50", 1050],
    ["10.5", 1050],
    ["10", 1000],
    ["+10.50", 1050],
    ["-0.34", -34],
    ["0.005", 0],
    ["0.015", 2],
    ["10.505", 1050],
    ["10.515", 1052],
    ["10.5051", 1051],
    ["10.5049", 1050],
  ];

  for (const [input, expected] of cases) {
    await t.step(`parses "${input}" (USD, half-even) to ${expected}`, () => {
      assertEquals(Money.parse(input, USD).amount, expected);
    });
  }

  await t.step('"10.005" with mode "half-away-from-zero" is 1001', () => {
    assertEquals(
      Money.parse("10.005", USD, "half-away-from-zero").amount,
      1001,
    );
  });

  await t.step('"-10.005" with mode "floor" is -1001', () => {
    assertEquals(Money.parse("-10.005", USD, "floor").amount, -1001);
  });

  await t.step('"-10.005" with mode "trunc" is -1000', () => {
    assertEquals(Money.parse("-10.005", USD, "trunc").amount, -1000);
  });

  await t.step('"100" JPY is 100', () => {
    assertEquals(Money.parse("100", JPY).amount, 100);
  });

  await t.step('"100.5" JPY ties to even (100)', () => {
    assertEquals(Money.parse("100.5", JPY).amount, 100);
  });

  await t.step('"101.5" JPY ties to even (102)', () => {
    assertEquals(Money.parse("101.5", JPY).amount, 102);
  });

  await t.step('"12.3456" BHD (3 dp) rounds above half to 12346', () => {
    assertEquals(Money.parse("12.3456", BHD).amount, 12346);
  });

  const rejects = [
    "",
    "1,000.00",
    "10.00 USD",
    "$10",
    ".5",
    "10.",
    "1e5",
    "NaN",
  ];

  for (const input of rejects) {
    await t.step(`rejects "${input}" with SyntaxError`, () => {
      assertThrows(
        () => Money.parse(input, USD),
        SyntaxError,
        `Invalid monetary amount: "${input}"`,
      );
    });
  }

  await t.step(
    "throws UnknownCurrencyError for an unknown currency code",
    () => {
      assertThrows(
        () => Money.parse("10", "ZZZ" as Code),
        UnknownCurrencyError,
      );
    },
  );
});

Deno.test("Money.fromDecimal", async (t) => {
  await t.step("converts a simple decimal", () => {
    assertEquals(Money.fromDecimal(10.5, USD).amount, 1050);
  });

  await t.step("absorbs float addition noise exactly", () => {
    assertEquals(Money.fromDecimal(0.1 + 0.2, USD).amount, 30);
  });

  await t.step("ties on the kept digits round to even", () => {
    assertEquals(Money.fromDecimal(-12.345, USD).amount, -1234);
  });

  await t.step("zero-decimal currency", () => {
    assertEquals(Money.fromDecimal(10, JPY).amount, 10);
  });

  await t.step("throws TypeError for NaN", () => {
    assertThrows(
      () => Money.fromDecimal(NaN, USD),
      TypeError,
      "Value must be a finite number",
    );
  });

  await t.step("throws TypeError for Infinity", () => {
    assertThrows(
      () => Money.fromDecimal(Infinity, USD),
      TypeError,
      "Value must be a finite number",
    );
  });
});

Deno.test("Money.toString", async (t) => {
  await t.step("renders decimal places and the currency code", () => {
    assertEquals(new Money(1050, USD).toString(), "10.50 USD");
  });

  await t.step("renders negative amounts with a leading minus", () => {
    assertEquals(new Money(-34, USD).toString(), "-0.34 USD");
  });

  await t.step("renders zero with full decimal places", () => {
    assertEquals(new Money(0, USD).toString(), "0.00 USD");
  });

  await t.step("renders zero-decimal currencies with no decimal point", () => {
    assertEquals(new Money(100, JPY).toString(), "100 JPY");
  });

  await t.step("renders three-decimal currencies", () => {
    assertEquals(new Money(12345, BHD).toString(), "12.345 BHD");
  });

  await t.step("template literal interpolation calls toString", () => {
    assertEquals(`${new Money(1050, USD)}`, "10.50 USD");
  });
});

Deno.test("Money.allocate", async (t) => {
  const cases: Array<
    [amount: number, ratios: number[], expected: number[]]
  > = [
    [100, [1, 1, 1], [34, 33, 33]],
    [100, [70, 30], [70, 30]],
    [101, [1, 1], [51, 50]],
    [5, [3, 7], [2, 3]],
    [-100, [1, 1, 1], [-34, -33, -33]],
    [0, [1, 2], [0, 0]],
    [100, [0, 1], [0, 100]],
  ];

  for (const [amount, ratios, expected] of cases) {
    await t.step(
      `allocates ${amount} over [${ratios}] as [${expected}]`,
      () => {
        const got = new Money(amount, USD).allocate(ratios).map((m) =>
          m.amount
        );

        assertEquals(got, expected);
      },
    );
  }

  await t.step("split(3) matches allocate([1, 1, 1])", () => {
    assertEquals(
      new Money(100, USD).split(3).map((m) => m.amount),
      [34, 33, 33],
    );
  });

  await t.step("split(7) sums exactly and stays within one unit", () => {
    const parts = new Money(1000, JPY).split(7);
    const amounts = parts.map((m) => m.amount);

    assertEquals(amounts.reduce((a, b) => a + b, 0), 1000);
    for (const a of amounts) {
      assertEquals(a === 142 || a === 143, true);
    }
  });

  await t.step("allocate throws RangeError for an empty array", () => {
    assertThrows(
      () => new Money(100, USD).allocate([]),
      RangeError,
      "Ratios must be a non-empty array of non-negative finite numbers with a positive sum",
    );
  });

  await t.step("allocate throws RangeError for a negative ratio", () => {
    assertThrows(
      () => new Money(100, USD).allocate([-1, 2]),
      RangeError,
      "Ratios must be a non-empty array of non-negative finite numbers with a positive sum",
    );
  });

  await t.step("allocate throws RangeError when ratios sum to zero", () => {
    assertThrows(
      () => new Money(100, USD).allocate([0, 0]),
      RangeError,
      "Ratios must be a non-empty array of non-negative finite numbers with a positive sum",
    );
  });

  await t.step("allocate throws RangeError for a non-finite ratio", () => {
    assertThrows(
      () => new Money(100, USD).allocate([NaN, 1]),
      RangeError,
      "Ratios must be a non-empty array of non-negative finite numbers with a positive sum",
    );
  });

  await t.step("split throws RangeError for zero parts", () => {
    assertThrows(
      () => new Money(100, USD).split(0),
      RangeError,
      "Parts must be a positive integer",
    );
  });

  await t.step("split throws RangeError for negative parts", () => {
    assertThrows(
      () => new Money(100, USD).split(-1),
      RangeError,
      "Parts must be a positive integer",
    );
  });

  await t.step("split throws RangeError for a non-integer parts count", () => {
    assertThrows(
      () => new Money(100, USD).split(2.5),
      RangeError,
      "Parts must be a positive integer",
    );
  });

  await t.step(
    "exactness sweep: allocated parts always sum to the original amount",
    () => {
      const amounts = [1, 7, 99, 100, 101, 999, 12345, 982451];
      const ratioSets = [
        [1, 1, 1],
        [1, 2, 3],
        [7, 3],
        [1, 1, 1, 1, 1, 1, 1],
        [2, 5, 93],
      ];

      for (const amount of amounts) {
        for (const ratios of ratioSets) {
          const parts = new Money(amount, USD).allocate(ratios);
          const total = parts.reduce((acc, m) => acc + m.amount, 0);

          assertEquals(total, amount);
          for (const m of parts) {
            assertEquals(Number.isInteger(m.amount), true);
          }
        }
      }
    },
  );
});

Deno.test("Money JSON round trip", async (t) => {
  await t.step(
    "toJSON/JSON.stringify produces amount and currency code",
    () => {
      assertEquals(
        JSON.stringify(new Money(1050, USD)),
        '{"amount":1050,"currency":"USD"}',
      );
    },
  );

  await t.step("fromJSON reconstructs an equal Money", () => {
    const original = new Money(1050, USD);
    const roundTripped = Money.fromJSON(JSON.parse(JSON.stringify(original)));

    assertEquals(roundTripped.equals(original), true);
  });

  await t.step("fromJSON throws TypeError for a non-integer amount", () => {
    assertThrows(
      () => Money.fromJSON({ amount: 10.5, currency: "USD" }),
      TypeError,
      "Invalid Money JSON",
    );
  });

  await t.step(
    "fromJSON throws UnknownCurrencyError for an unknown currency code",
    () => {
      assertThrows(
        () => Money.fromJSON({ amount: 100, currency: "ZZZ" }),
        UnknownCurrencyError,
      );
    },
  );

  await t.step("fromJSON throws TypeError for null", () => {
    assertThrows(
      () => Money.fromJSON(null),
      TypeError,
      "Invalid Money JSON",
    );
  });

  await t.step("fromJSON throws TypeError for a non-object", () => {
    assertThrows(
      () => Money.fromJSON("x"),
      TypeError,
      "Invalid Money JSON",
    );
  });
});
