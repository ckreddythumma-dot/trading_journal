import { expect, test } from "vitest";
import { makeResetToken } from "../email";
test("reset tokens are unique and long", () => {
  const a = makeResetToken(), b = makeResetToken();
  expect(a).not.toBe(b);
  expect(a.length).toBeGreaterThanOrEqual(32);
});
