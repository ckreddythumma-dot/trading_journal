import { sql } from "./db";
import { toRupees, toPaise } from "./money";
import {
  AllocConfig, AllocState, DEFAULT_ALLOC_CONFIG, allocateMonth,
} from "./allocation";

type MonthRow = { id: string; month: string; net_pnl_paise: number; note: string | null };

export async function getConfig(userId: string): Promise<AllocConfig> {
  const rows = await sql`select config from allocation_config where user_id=${userId}` as unknown as { config: Partial<AllocConfig> }[];
  return rows[0]?.config
    ? { ...DEFAULT_ALLOC_CONFIG, ...(rows[0].config as object) }
    : DEFAULT_ALLOC_CONFIG;
}

export async function saveConfig(userId: string, patch: Partial<AllocConfig>): Promise<void> {
  const merged = { ...(await getConfig(userId)), ...patch };
  await sql`insert into allocation_config (user_id, config) values (${userId}, ${JSON.stringify(merged)})
    on conflict (user_id) do update set config = excluded.config`;
}

// A month as returned to the client (rupees).
export type MonthView = {
  id: string; month: string; note: string | null;
  netRupees: number; isLoss: boolean;
  reinvestRupees: number; emergencyRupees: number; spendsRupees: number; debtRupees: number;
  assets: { id: string; name: string; rupees: number }[];
  capitalBeforeRupees: number; capitalAfterRupees: number;
  flags: ReturnType<typeof allocateMonth>["flags"];
};

export type AllocSummary = {
  capitalRupees: number;
  emergencyBalanceRupees: number;
  emergencyTargetRupees: number;
  emergencyProgressPct: number;
  debtTotalRupees: number;
  debtRemainingRupees: number;
  runReinvestRupees: number;
  runSpendsRupees: number;
  runDebtRupees: number;
  assetTotals: { id: string; name: string; rupees: number }[];
  consecutiveLossStreak: number;
};

// Pure: replay the whole timeline from stored monthly net P&L + config.
export function computeTimeline(rows: MonthRow[], cfg: AllocConfig): { months: MonthView[]; summary: AllocSummary } {
  const asc = [...rows].sort((a, b) => a.month.localeCompare(b.month));
  const state: AllocState = { emergencyBalancePaise: 0, debtPaidPaise: 0, prevWasLoss: false };
  let capital = cfg.startingCapitalPaise;
  let runReinvest = 0, runSpends = 0, runDebt = 0, lossStreak = 0;
  const assetName = new Map(cfg.assets.map(a => [a.id, a.name]));
  const assetRun = new Map<string, number>(cfg.assets.map(a => [a.id, 0]));
  const months: MonthView[] = [];

  for (const r of asc) {
    const net = Number(r.net_pnl_paise);
    const res = allocateMonth({ netPnlPaise: net, capitalBeforePaise: capital }, cfg, state);
    months.push({
      id: r.id, month: r.month, note: r.note,
      netRupees: toRupees(net), isLoss: res.isLoss,
      reinvestRupees: toRupees(res.reinvestPaise),
      emergencyRupees: toRupees(res.emergencyPaise),
      spendsRupees: toRupees(res.spendsPaise),
      debtRupees: toRupees(res.debtPaise),
      assets: res.assetPaise.map(a => ({ id: a.id, name: assetName.get(a.id) ?? a.id, rupees: toRupees(a.paise) })),
      capitalBeforeRupees: toRupees(capital),
      capitalAfterRupees: toRupees(res.capitalAfterPaise),
      flags: res.flags,
    });
    // advance running state
    capital = res.capitalAfterPaise;
    state.emergencyBalancePaise += res.emergencyPaise;
    state.debtPaidPaise += Math.max(0, res.debtPaise);
    state.prevWasLoss = res.isLoss;
    runReinvest += res.reinvestPaise;
    runSpends += res.spendsPaise;
    runDebt += Math.max(0, res.debtPaise);
    for (const a of res.assetPaise) assetRun.set(a.id, (assetRun.get(a.id) ?? 0) + a.paise);
    lossStreak = res.isLoss ? lossStreak + 1 : 0;
  }

  const emBal = state.emergencyBalancePaise;
  const debtRemaining = Math.max(0, cfg.debtTotalPaise - state.debtPaidPaise);
  const summary: AllocSummary = {
    capitalRupees: toRupees(capital),
    emergencyBalanceRupees: toRupees(emBal),
    emergencyTargetRupees: toRupees(cfg.emergencyTargetPaise),
    emergencyProgressPct: cfg.emergencyTargetPaise > 0
      ? Math.min(100, Math.round((emBal / cfg.emergencyTargetPaise) * 100)) : 0,
    debtTotalRupees: toRupees(cfg.debtTotalPaise),
    debtRemainingRupees: toRupees(debtRemaining),
    runReinvestRupees: toRupees(runReinvest),
    runSpendsRupees: toRupees(runSpends),
    runDebtRupees: toRupees(runDebt),
    assetTotals: cfg.assets.map(a => ({ id: a.id, name: a.name, rupees: toRupees(assetRun.get(a.id) ?? 0) })),
    consecutiveLossStreak: lossStreak,
  };
  // newest month first for display
  months.reverse();
  return { months, summary };
}

export async function listAllocation(userId: string) {
  const cfg = await getConfig(userId);
  const rows = await sql`select id, to_char(month,'YYYY-MM-DD') as month, net_pnl_paise, note
    from monthly_pnl where user_id=${userId} order by month` as unknown as MonthRow[];
  return { ...computeTimeline(rows, cfg), config: cfg };
}

export async function addMonth(userId: string, i: { month: string; netPnl: number; note?: string | null }) {
  const first = i.month.slice(0, 7) + "-01"; // normalise to first of month
  await sql`insert into monthly_pnl (user_id, month, net_pnl_paise, note)
    values (${userId}, ${first}, ${toPaise(i.netPnl)}, ${i.note ?? null})
    on conflict (user_id, month) do update set net_pnl_paise = excluded.net_pnl_paise, note = excluded.note`;
}

export async function deleteMonth(userId: string, id: string) {
  await sql`delete from monthly_pnl where id=${id} and user_id=${userId}`;
}
