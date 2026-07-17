import { assertEquals } from "@std/assert";
import { Money, USD } from "./mod.ts";

Deno.test("public entry point smoke test", () => {
  const price = new Money(1050, USD);
  const total = price.add(new Money(250, USD));

  assertEquals(total.amount, 1300);
  assertEquals(total.greaterThan(price), true);
});
