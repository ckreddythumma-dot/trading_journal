import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { sql } from "@/lib/db";

const Body = z.object({ token: z.string().min(10), password: z.string().min(8) });
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const hash = await bcrypt.hash(parsed.data.password, 10);
  const rows = (await sql`update users set password_hash=${hash}, reset_token=null, reset_expires=null
    where reset_token=${parsed.data.token} and reset_expires > now() returning id`) as any[];
  if (!rows[0]) return NextResponse.json({ error: "Link expired or invalid" }, { status: 400 });
  return NextResponse.json({ ok: true });
}
