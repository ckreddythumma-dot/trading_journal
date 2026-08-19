import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserIdFromCookies } from "@/lib/auth";
import { listAllocation, addMonth } from "@/lib/allocRepo";
import { toRupees } from "@/lib/money";
import type { AllocConfig } from "@/lib/allocation";

function configToView(c: AllocConfig) {
  return {
    reinvestPct: c.reinvestPct, emergencyPct: c.emergencyPct,
    spendsPct: c.spendsPct, debtPct: c.debtPct,
    emergencyTargetRupees: toRupees(c.emergencyTargetPaise),
    lossCapRupees: toRupees(c.lossCapPaise),
    milestoneRupees: toRupees(c.milestonePaise),
    debtTotalRupees: toRupees(c.debtTotalPaise),
    startingCapitalRupees: toRupees(c.startingCapitalPaise),
    assets: c.assets,
  };
}

export async function GET() {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { months, summary, config } = await listAllocation(uid);
  return NextResponse.json({ months, summary, config: configToView(config) });
}

const Add = z.object({
  month: z.string().min(7),
  netPnl: z.number(),
  note: z.string().max(300).nullable().optional(),
});
export async function POST(req: Request) {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Add.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  await addMonth(uid, parsed.data);
  return NextResponse.json({ ok: true });
}
