import { NextResponse } from "next/server";
import { z } from "zod";
import { sql } from "@/lib/db";
import { makeResetToken, sendResetEmail } from "@/lib/email";

const Body = z.object({ email: z.string().email() });
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: true }); // no enumeration
  const token = makeResetToken();
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const rows = (await sql`update users set reset_token=${token}, reset_expires=${expires}
    where email=${parsed.data.email} returning id`) as any[];
  if (rows[0]) {
    await sendResetEmail(parsed.data.email, `${process.env.APP_URL}/reset?token=${token}`);
  }
  return NextResponse.json({ ok: true });
}
