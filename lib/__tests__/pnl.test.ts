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
