/**
 * Strategies for rounding a fractional value to an integer amount of
 * minor currency units.
 *
 * - "half-even": round to nearest; ties go to the even neighbor (banker's
 *   rounding). Default everywhere in colbert. Minimizes cumulative bias.
 * - "half-away-from-zero": round to nearest; ties go away from zero.
 *   Commercial rounding, required by many tax rules.
 * - "trunc": drop the fractional part (toward zero).
 * - "floor": round toward negative infinity.
 * - "ceil": round toward positive infinity.
 */
export type RoundingMode =
  | "half-even"
  | "half-away-from-zero"
  | "trunc"
  | "floor"
  | "ceil";

/**
 * Rounds a value to an integer using the given rounding mode.
 *
 * Values are first snapped to 8 decimal places to absorb floating point
 * noise from prior arithmetic (e.g. 100 * 1.005 === 100.49999999999999
 * is treated as 100.5). Callers therefore must not rely on distinctions
 * finer than 1e-8.
 */
export function round(
  value: number,
  mode: RoundingMode = "half-even",
): number {
  const snapped = +value.toFixed(8);

  // The `|| 0` on every return normalizes -0 to 0: Math.trunc(-0.5),
  // Math.floor(-0.4), and sign * 0 all produce -0 otherwise, which trips
  // strict equality checks in tests and serialization.
  switch (mode) {
    case "trunc":
      return Math.trunc(snapped) || 0;
    case "floor":
      return Math.floor(snapped) || 0;
    case "ceil":
      return Math.ceil(snapped) || 0;
  }

  const sign = snapped < 0 ? -1 : 1;
  const abs = Math.abs(snapped);
  const floor = Math.floor(abs);
  // Snap again: the subtraction reintroduces representation error.
  const fraction = +(abs - floor).toFixed(8);

  if (fraction > 0.5) return sign * (floor + 1);
  if (fraction < 0.5) return sign * floor || 0;
  if (mode === "half-away-from-zero") return sign * (floor + 1);
  return sign * (floor % 2 === 0 ? floor : floor + 1) || 0;
}
