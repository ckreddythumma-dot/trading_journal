import { roundPaise } from "./money";

// A user-defined asset bucket (e.g. long-term equity, bonds, cash reserve) that
// takes a fixed % of a profit month, on top of the four core buckets.
export type AssetBucket = { id: string; name: string; pct: number };

// All amounts in integer paise. Percentages are 0-100 whole numbers.
export type AllocConfig = {
  reinvestPct: number;      // 35 — back into trading capital
  emergencyPct: number;     // 30 — emergency fund (until target reached)
  spendsPct: number;        // 10 — rational/discretionary spends
  debtPct: number;          // 25 — debt / loan repayment
  emergencyTargetPaise: number; // cap: once emergency fund reaches this, its % redirects to reinvest
  lossCapPaise: number;     // max pulled from emergency to cover obligations in a loss month
  milestonePaise: number;   // trading-capital growth milestone to flag (0 = off)
  debtTotalPaise: number;   // starting total debt to amortise (0 = not tracked)
  startingCapitalPaise: number; // trading capital before the very first logged month
  assets: AssetBucket[];    // custom asset buckets (equity / bonds / cash / …)
};

export const DEFAULT_ALLOC_CONFIG: AllocConfig = {
  reinvestPct: 35,
  emergencyPct: 30,
  spendsPct: 10,
  debtPct: 25,
  emergencyTargetPaise: 0,
  lossCapPaise: 0,
  milestonePaise: 0,
  debtTotalPaise: 0,
  startingCapitalPaise: 0,
  assets: [],
};

// Running state carried in from all prior months.
export type AllocState = {
  emergencyBalancePaise: number; // current emergency-fund balance
  debtPaidPaise: number;         // cumulative debt repaid
  prevWasLoss: boolean;          // was the immediately preceding month a loss?
};

export type MonthInput = {
  netPnlPaise: number;      // this month's realized net P&L (can be negative)
  capitalBeforePaise: number; // trading capital before this month's split
};

export type MonthResult = {
  isLoss: boolean;
  reinvestPaise: number;
  emergencyPaise: number;   // signed: +deposit on profit, -withdrawal on loss month
  spendsPaise: number;
  debtPaise: number;
  assetPaise: { id: string; paise: number }[]; // per custom asset bucket
  capitalAfterPaise: number;
  flags: {
    milestoneHit: boolean;       // trading capital crossed milestonePaise this month
    emergencyTargetHit: boolean; // emergency fund reached target this month
    consecutiveLoss: boolean;    // this month is a loss AND the previous month was too
    debtCleared: boolean;        // debt fully repaid this month
  };
};

/**
 * Split one month's net P&L per the fixed personal allocation rules.
 * Pure and deterministic given (input, config, state).
 */
export function allocateMonth(input: MonthInput, config: AllocConfig, state: AllocState): MonthResult {
  const { netPnlPaise: net, capitalBeforePaise: capBefore } = input;
  const isLoss = net < 0;

  let reinvest = 0, emergency = 0, spends = 0, debt = 0;
  let emergencyBalAfter = state.emergencyBalancePaise;
  let capAfter = capBefore;
  // Custom asset buckets only receive an allocation on profit months.
  const assetPaise = config.assets.map(a => ({
    id: a.id,
    paise: isLoss ? 0 : roundPaise((a.pct / 100) * net),
  }));

  if (isLoss) {
    // LOSS MONTH: the loss reduces trading capital directly; no allocation buckets are
    // deducted from capital. Fixed obligations are covered from the emergency fund only,
    // up to lossCapPaise (never below zero).
    capAfter = capBefore + net; // net is negative
    const pull = Math.min(config.lossCapPaise, state.emergencyBalancePaise);
    emergency = -pull;
    emergencyBalAfter = state.emergencyBalancePaise - pull;
  } else {
    // PROFIT MONTH: split the profit.
    const targetReached = config.emergencyTargetPaise > 0
      && state.emergencyBalancePaise >= config.emergencyTargetPaise;

    reinvest = roundPaise((config.reinvestPct / 100) * net);
    spends = roundPaise((config.spendsPct / 100) * net);
    debt = roundPaise((config.debtPct / 100) * net);
    let emShare = roundPaise((config.emergencyPct / 100) * net);

    if (targetReached) {
      // Emergency full → its whole share redirects into reinvest.
      reinvest += emShare;
      emShare = 0;
    } else if (config.emergencyTargetPaise > 0) {
      // Don't overfill past the target; redirect any overflow to reinvest.
      const room = config.emergencyTargetPaise - state.emergencyBalancePaise;
      if (emShare > room) {
        reinvest += emShare - room;
        emShare = room;
      }
    }
    emergency = emShare;
    emergencyBalAfter = state.emergencyBalancePaise + emShare;
    capAfter = capBefore + reinvest;
  }

  const debtPaidAfter = state.debtPaidPaise + Math.max(0, debt);

  return {
    isLoss,
    reinvestPaise: reinvest,
    emergencyPaise: emergency,
    spendsPaise: spends,
    debtPaise: debt,
    assetPaise,
    capitalAfterPaise: capAfter,
    flags: {
      milestoneHit: config.milestonePaise > 0
        && capBefore < config.milestonePaise && capAfter >= config.milestonePaise,
      emergencyTargetHit: config.emergencyTargetPaise > 0
        && state.emergencyBalancePaise < config.emergencyTargetPaise
        && emergencyBalAfter >= config.emergencyTargetPaise,
      consecutiveLoss: isLoss && state.prevWasLoss,
      debtCleared: config.debtTotalPaise > 0
        && state.debtPaidPaise < config.debtTotalPaise
        && debtPaidAfter >= config.debtTotalPaise,
    },
  };
}
