import { expect, test, beforeAll } from "vitest";
beforeAll(() => { process.env.SESSION_SECRET = "test-secret-test-secret-1234567890"; });
test("session token round-trips", async () => {
  const { createSessionToken, verifySessionToken } = await import("../session");
  const tok = await createSessionToken("user-123");
  expect(await verifySessionToken(tok)).toBe("user-123");
  expect(await verifySessionToken("garbage")).toBe(null);
});
