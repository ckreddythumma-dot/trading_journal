import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { getUserIdFromCookies } from "@/lib/auth";
import { getRates } from "@/lib/rates";
import { sql } from "@/lib/db";

export async function GET() {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ rates: await getRates(uid) });
}

const Body = z.object({
  rates: z.record(z.string(), z.number()).optional(),
  newPassword: z.string().min(8).optional(),
});
export async function PUT(req: Request) {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  if (parsed.data.rates) {
    await sql`insert into charge_settings (user_id, rates) values (${uid}, ${JSON.stringify(parsed.data.rates)})
      on conflict (user_id) do update set rates = excluded.rates`;
  }
  if (parsed.data.newPassword) {
    const hash = await bcrypt.hash(parsed.data.newPassword, 10);
    await sql`update users set password_hash=${hash} where id=${uid}`;
  }
  return NextResponse.json({ ok: true });
}
