import { expect, test } from "vitest";
import { computePosition } from "../pnl";
import { DEFAULT_RATES } from "../charges";

test("long delivery, sold in two fills, remaining tracked", () => {
  // Buy 10 @ ₹100 (10000 paise). Sell 4 @ ₹110, 6 @ ₹120.
  const res = computePosition(
    { side: "long", product: "delivery", qty: 10, entryPricePaise: 10000 },
    [ { qty: 4, pricePaise: 11000 }, { qty: 6, pricePaise: 12000 } ],
    DEFAULT_RATES,
  );
  expect(res.qtyTotal).toBe(10);
  expect(res.qtySold).toBe(10);
  expect(res.qtyRemaining).toBe(0);
  expect(res.isOpen).toBe(false);
  // gross = (110-100)*4 + (120-100)*6 = 40 + 120 = ₹160 = 16000 paise
  expect(res.grossPaise).toBe(16000);
  // net = gross - charges; charges > 0
  expect(res.chargesPaise).toBeGreaterThan(0);
  expect(res.netPaise).toBe(16000 - res.chargesPaise);
});

test("short: profit when price falls", () => {
  const res = computePosition(
    { side: "short", product: "intraday", qty: 5, entryPricePaise: 20000 },
    [ { qty: 5, pricePaise: 18000 } ],
    DEFAULT_RATES,
  );
  // gross = (200-180)*5 = ₹100 = 10000 paise
  expect(res.grossPaise).toBe(10000);
  expect(res.qtyRemaining).toBe(0);
});

test("short intraday: entry charged as sell leg, close charged as buy leg (regression for backwards-leg bug)", () => {
  // Short opens with a SELL (entry leg = sell) and closes with a BUY (fill leg = buy).
  // side short, product intraday, qty 5, entry 20000 paise (₹200), fill: sell->buy qty 5 @ 18000 paise (₹180)
  //
  // Entry turnover = 20000*5 = 100000 paise, leg = sell (intraday):
  //   brokerage = min(0.0005*100000, 2000) = 50
  //   exch = 0.0000689*100000 = 6.89
  //   sebi = 0.000001*100000 = 0.1
  //   stt (sell, intraday) = 0.00025*100000 = 25
  //   stamp (sell) = 0
  //   dp (intraday) = 0
  //   gst = 0.18*(50+6.89+0.1+0) = 0.18*56.99 = 10.2582
  //   total = 50+25+6.89+0.1+0+0+10.2582 = 92.2482 -> round 92
  //   entryChargeFull = 92; qtySold=5/qty=5 -> entryChargeSold = 92
  //
  // Fill turnover = 18000*5 = 90000 paise, leg = buy (intraday):
  //   brokerage = min(0.0005*90000, 2000) = 45
  //   exch = 0.0000689*90000 = 6.201
  //   sebi = 0.000001*90000 = 0.09
  //   stt (buy, intraday) = 0
  //   stamp (buy, intraday) = 0.00003*90000 = 2.7
  //   dp = 0
  //   gst = 0.18*(45+6.201+0.09+0) = 0.18*51.291 = 9.23238
  //   total = 45+0+6.201+0.09+2.7+0+9.23238 = 63.22338 -> round 63
  //
  // chargesPaise = entryChargeSold(92) + fillCharge(63) = 155
  // gross = (20000-18000)*5 = 10000
  // net = 10000 - 155 = 9845
  const res = computePosition(
    { side: "short", product: "intraday", qty: 5, entryPricePaise: 20000 },
    [ { qty: 5, pricePaise: 18000 } ],
    DEFAULT_RATES,
  );
  expect(res.chargesPaise).toBe(155);
  expect(res.netPaise).toBe(9845);
});

test("partial: only some sold stays open", () => {
  const res = computePosition(
    { side: "long", product: "delivery", qty: 10, entryPricePaise: 10000 },
    [ { qty: 3, pricePaise: 11000 } ],
    DEFAULT_RATES,
  );
  expect(res.qtyRemaining).toBe(7);
  expect(res.isOpen).toBe(true);
  expect(res.grossPaise).toBe(3000); // (110-100)*3
});

test("oversold throws", () => {
  expect(() => computePosition(
    { side: "long", product: "delivery", qty: 2, entryPricePaise: 10000 },
    [ { qty: 3, pricePaise: 11000 } ],
    DEFAULT_RATES,
  )).toThrow("oversold");
});
