import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserIdFromCookies } from "@/lib/auth";
import { addFill } from "@/lib/repo";
const Fill = z.object({ qty: z.number().int().positive(), price: z.number().nonnegative(), date: z.string().min(8), note: z.string().max(500).nullable().optional() });
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Fill.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  try { await addFill(uid, (await params).id, parsed.data); }
  catch (e) {
    const msg = (e as Error).message;
    if (msg === "oversold") return NextResponse.json({ error: "Sell quantity exceeds remaining shares" }, { status: 422 });
    if (msg === "not_found") return NextResponse.json({ error: "Position not found" }, { status: 404 });
    throw e;
  }
  return NextResponse.json({ ok: true });
}
