import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserIdFromCookies } from "@/lib/auth";
import { saveConfig } from "@/lib/allocRepo";
import { toPaise } from "@/lib/money";
import type { AllocConfig } from "@/lib/allocation";

const Body = z.object({
  reinvestPct: z.number().min(0).max(100),
  emergencyPct: z.number().min(0).max(100),
  spendsPct: z.number().min(0).max(100),
  debtPct: z.number().min(0).max(100),
  emergencyTargetRupees: z.number().nonnegative(),
  lossCapRupees: z.number().nonnegative(),
  milestoneRupees: z.number().nonnegative(),
  debtTotalRupees: z.number().nonnegative(),
  startingCapitalRupees: z.number().nonnegative(),
  assets: z.array(z.object({
    id: z.string().min(1).max(40),
    name: z.string().min(1).max(40),
    pct: z.number().min(0).max(100),
  })).max(12).optional(),
});

export async function PUT(req: Request) {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const d = parsed.data;
  const patch: Partial<AllocConfig> = {
    reinvestPct: d.reinvestPct, emergencyPct: d.emergencyPct,
    spendsPct: d.spendsPct, debtPct: d.debtPct,
    emergencyTargetPaise: toPaise(d.emergencyTargetRupees),
    lossCapPaise: toPaise(d.lossCapRupees),
    milestonePaise: toPaise(d.milestoneRupees),
    debtTotalPaise: toPaise(d.debtTotalRupees),
    startingCapitalPaise: toPaise(d.startingCapitalRupees),
    ...(d.assets ? { assets: d.assets } : {}),
  };
  await saveConfig(uid, patch);
  return NextResponse.json({ ok: true });
}
