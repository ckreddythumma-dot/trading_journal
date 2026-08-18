import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { sql } from "./db";
import { SESSION_COOKIE, verifySessionToken } from "./session";

export async function getUserIdFromCookies(): Promise<string | null> {
  const jar = await cookies();
  const tok = jar.get(SESSION_COOKIE)?.value;
  return tok ? verifySessionToken(tok) : null;
}
export async function verifyPassword(email: string, password: string): Promise<string | null> {
  const rows = (await sql`select id, password_hash from users where email = ${email}`) as any[];
  if (!rows[0]) return null;
  const ok = await bcrypt.compare(password, rows[0].password_hash as string);
  return ok ? (rows[0].id as string) : null;
}
