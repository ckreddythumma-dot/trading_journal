import { expect, test } from "vitest";
const run = process.env.DATABASE_URL ? test : test.skip;
run("db connects and selects 1", async () => {
  const { sql } = await import("../db");
  const rows = (await sql`select 1 as ok`) as { ok: number }[];
  expect(rows[0].ok).toBe(1);
});
