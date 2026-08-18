import { neon } from "@neondatabase/serverless";

let _sql: ReturnType<typeof neon> | null = null;

function client() {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL not set");
    _sql = neon(url);
  }
  return _sql;
}

// tagged-template passthrough so callers keep using sql`...`
export const sql = ((strings: TemplateStringsArray, ...values: unknown[]) =>
  (client() as any)(strings, ...values)) as ReturnType<typeof neon>;
