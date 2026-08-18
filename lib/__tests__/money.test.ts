import { expect, test } from "vitest";
import { toPaise, toRupees, roundPaise, formatINR } from "../money";
test("toPaise rounds", () => { expect(toPaise(12.345)).toBe(1235); expect(toPaise(100)).toBe(10000); });
test("toRupees", () => { expect(toRupees(1235)).toBe(12.35); });
test("roundPaise", () => { expect(roundPaise(1234.6)).toBe(1235); });
test("formatINR groups and keeps sign", () => {
  expect(formatINR(123456)).toBe("1,234.56");
  expect(formatINR(-5000)).toBe("-50.00");
});
