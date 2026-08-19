import { expect, test } from "vitest";
import { allocateMonth, DEFAULT_ALLOC_CONFIG, AllocConfig, AllocState } from "../allocation";

const cfg = (o: Partial<AllocConfig> = {}): AllocConfig => ({ ...DEFAULT_ALLOC_CONFIG, ...o });
const st = (o: Partial<AllocState> = {}): AllocState => ({ emergencyBalancePaise: 0, debtPaidPaise: 0, prevWasLoss: false, ...o });

test("profit month splits 35/30/10/25", () => {
  // net ₹1,00,000 = 10,000,000 paise
  const r = allocateMonth({ netPnlPaise: 10_000_000, capitalBeforePaise: 50_000_000 }, cfg(), st());
  expect(r.reinvestPaise).toBe(3_500_000);
  expect(r.emergencyPaise).toBe(3_000_000);
  expect(r.spendsPaise).toBe(1_000_000);
  expect(r.debtPaise).toBe(2_500_000);
  // capital grows only by the reinvested portion
  expect(r.capitalAfterPaise).toBe(53_500_000);
  expect(r.isLoss).toBe(false);
});

test("emergency full → its 30% redirects into reinvest (65% total)", () => {
  const r = allocateMonth(
    { netPnlPaise: 10_000_000, capitalBeforePaise: 0 },
    cfg({ emergencyTargetPaise: 1_000_000 }),
    st({ emergencyBalancePaise: 1_000_000 }),
  );
  expect(r.emergencyPaise).toBe(0);
  expect(r.reinvestPaise).toBe(6_500_000); // 35% + 30%
});

test("emergency overflow is capped at target, remainder to reinvest, flags target hit", () => {
  // target 40,00,000; balance 38,00,000 → room 2,00,000. 30% share = 30,00,000.
  const r = allocateMonth(
    { netPnlPaise: 10_000_000, capitalBeforePaise: 0 },
    cfg({ emergencyTargetPaise: 40_00_000 }),
    st({ emergencyBalancePaise: 38_00_000 }),
  );
  expect(r.emergencyPaise).toBe(2_00_000);           // only fills the room
  expect(r.reinvestPaise).toBe(3_500_000 + 28_00_000); // base + overflow
  expect(r.flags.emergencyTargetHit).toBe(true);
});

test("loss month: no bucket deductions, loss hits capital, emergency covers cap", () => {
  const r = allocateMonth(
    { netPnlPaise: -2_000_000, capitalBeforePaise: 50_000_000 },
    cfg({ lossCapPaise: 500_000 }),
    st({ emergencyBalancePaise: 3_000_000 }),
  );
  expect(r.isLoss).toBe(true);
  expect(r.reinvestPaise).toBe(0);
  expect(r.spendsPaise).toBe(0);
  expect(r.debtPaise).toBe(0);
  expect(r.emergencyPaise).toBe(-500_000);          // pulled from emergency
  expect(r.capitalAfterPaise).toBe(48_000_000);     // capital reduced by the loss only
});

test("loss month: emergency pull never goes below zero", () => {
  const r = allocateMonth(
    { netPnlPaise: -1_000_000, capitalBeforePaise: 10_000_000 },
    cfg({ lossCapPaise: 500_000 }),
    st({ emergencyBalancePaise: 200_000 }),
  );
  expect(r.emergencyPaise).toBe(-200_000);
});

test("consecutive loss flag", () => {
  const r = allocateMonth({ netPnlPaise: -100, capitalBeforePaise: 100 }, cfg(), st({ prevWasLoss: true }));
  expect(r.flags.consecutiveLoss).toBe(true);
});

test("capital milestone flag fires on crossing", () => {
  const r = allocateMonth(
    { netPnlPaise: 10_000_000, capitalBeforePaise: 98_00_000 },
    cfg({ milestonePaise: 1_00_00_000 }),
    st(),
  );
  expect(r.capitalAfterPaise).toBe(98_00_000 + 3_500_000);
  expect(r.flags.milestoneHit).toBe(true);
});

test("custom asset buckets take their % on profit months, nothing on losses", () => {
  const assets = [{ id: "eq", name: "Equity", pct: 10 }, { id: "bond", name: "Bonds", pct: 5 }];
  const profit = allocateMonth({ netPnlPaise: 10_000_000, capitalBeforePaise: 0 }, cfg({ assets }), st());
  expect(profit.assetPaise).toEqual([{ id: "eq", paise: 1_000_000 }, { id: "bond", paise: 500_000 }]);
  const loss = allocateMonth({ netPnlPaise: -10_000_000, capitalBeforePaise: 5_000_000 }, cfg({ assets }), st());
  expect(loss.assetPaise).toEqual([{ id: "eq", paise: 0 }, { id: "bond", paise: 0 }]);
});

test("debt cleared flag", () => {
  const r = allocateMonth(
    { netPnlPaise: 10_000_000, capitalBeforePaise: 0 },
    cfg({ debtTotalPaise: 3_000_000 }),
    st({ debtPaidPaise: 1_000_000 }),
  );
  // debt bucket = 25,00,000; 10,00,000 already paid → clears the 30,00,000 total
  expect(r.flags.debtCleared).toBe(true);
});
