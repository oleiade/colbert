import { assertEquals } from "@std/assert";
import { round, type RoundingMode } from "./rounding.ts";

const cases: {
  value: number;
  "half-even": number;
  "half-away-from-zero": number;
  trunc: number;
  floor: number;
  ceil: number;
}[] = [
  {
    value: 2.5,
    "half-even": 2,
    "half-away-from-zero": 3,
    trunc: 2,
    floor: 2,
    ceil: 3,
  },
  {
    value: 3.5,
    "half-even": 4,
    "half-away-from-zero": 4,
    trunc: 3,
    floor: 3,
    ceil: 4,
  },
  {
    value: -2.5,
    "half-even": -2,
    "half-away-from-zero": -3,
    trunc: -2,
    floor: -3,
    ceil: -2,
  },
  {
    value: -3.5,
    "half-even": -4,
    "half-away-from-zero": -4,
    trunc: -3,
    floor: -4,
    ceil: -3,
  },
  {
    value: 2.4,
    "half-even": 2,
    "half-away-from-zero": 2,
    trunc: 2,
    floor: 2,
    ceil: 3,
  },
  {
    value: 2.6,
    "half-even": 3,
    "half-away-from-zero": 3,
    trunc: 2,
    floor: 2,
    ceil: 3,
  },
  {
    value: -2.4,
    "half-even": -2,
    "half-away-from-zero": -2,
    trunc: -2,
    floor: -3,
    ceil: -2,
  },
  {
    value: -2.6,
    "half-even": -3,
    "half-away-from-zero": -3,
    trunc: -2,
    floor: -3,
    ceil: -2,
  },
  {
    value: 7,
    "half-even": 7,
    "half-away-from-zero": 7,
    trunc: 7,
    floor: 7,
    ceil: 7,
  },
  {
    value: 0.5,
    "half-even": 0,
    "half-away-from-zero": 1,
    trunc: 0,
    floor: 0,
    ceil: 1,
  },
  {
    value: -0.5,
    "half-even": 0,
    "half-away-from-zero": -1,
    trunc: 0,
    floor: -1,
    ceil: 0,
  },
];

const modes: RoundingMode[] = [
  "half-even",
  "half-away-from-zero",
  "trunc",
  "floor",
  "ceil",
];

Deno.test("round", async (t) => {
  for (const testCase of cases) {
    for (const mode of modes) {
      await t.step(
        `round(${testCase.value}, "${mode}") === ${testCase[mode]}`,
        () => {
          assertEquals(round(testCase.value, mode), testCase[mode]);
        },
      );
    }
  }

  await t.step(
    "float noise: round(100 * 1.005) snaps to the half-even tie",
    () => {
      assertEquals(round(100 * 1.005), 100);
    },
  );

  await t.step(
    "float noise: round(100 * 1.005) away from zero rounds up",
    () => {
      assertEquals(round(100 * 1.005, "half-away-from-zero"), 101);
    },
  );
});
