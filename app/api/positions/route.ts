import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserIdFromCookies } from "@/lib/auth";
import { getRates } from "@/lib/rates";
import { listPositions, createPosition } from "@/lib/repo";

export async function GET() {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const rates = await getRates(uid);
  return NextResponse.json({ positions: await listPositions(uid, rates) });
}

const Create = z.object({
  symbol: z.string().min(1).max(20), side: z.enum(["long", "short"]), product: z.enum(["delivery", "intraday"]),
  qty: z.number().int().positive(), entryPrice: z.number().nonnegative(), entryDate: z.string().min(8),
  stopLoss: z.number().nonnegative().nullable().optional(), target: z.number().nonnegative().nullable().optional(),
  note: z.string().max(500).nullable().optional(),
});
export async function POST(req: Request) {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Create.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const id = await createPosition(uid, { ...parsed.data, symbol: parsed.data.symbol.toUpperCase() });
  return NextResponse.json({ id });
}
