import { expect, test } from "vitest";
import { mapPositionRow } from "../repo";
import { DEFAULT_RATES } from "../charges";
test("mapPositionRow computes remaining + net/gross in rupees", () => {
  const row = { id: "p1", symbol: "TCS", side: "long", product: "delivery",
    qty: 10, entry_price_paise: 10000, entry_date: "2026-08-18",
    stop_loss_paise: null, target_paise: null, note: null };
  const fills = [{ id: "f1", qty: 4, price_paise: 11000, fill_date: "2026-08-18", note: null }];
  const out = mapPositionRow(row as any, fills as any, DEFAULT_RATES);
  expect(out.symbol).toBe("TCS");
  expect(out.qtyRemaining).toBe(6);
  expect(out.isOpen).toBe(true);
  expect(out.grossRupees).toBe(40); // (110-100)*4
  expect(out.entryPrice).toBe(100);
});
