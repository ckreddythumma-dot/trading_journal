import { expect, test } from "vitest";
import { DEFAULT_RATES, chargesForLeg } from "../charges";

// ₹1,00,000 turnover = 10,000,000 paise
const T = 10_000_000;

test("delivery buy: brokerage 0, STT 0.1%, exch, sebi, stamp 0.015%, +GST", () => {
  // brokerage 0; exch = 0.0000322*T = 322 paise; sebi = 0.000001*T = 10 paise
  // gst = 0.18*(0+322+10) = 59.76 -> 60 paise
  // stt = 0.001*T = 10000 paise; stamp(buy) = 0.00015*T = 1500 paise
  // total = 0 + 322 + 10 + 60 + 10000 + 1500 = 11892 paise
  expect(chargesForLeg({ turnoverPaise: T, product: "delivery", leg: "buy", rates: DEFAULT_RATES })).toBe(11892);
});

test("delivery sell: no stamp, STT 0.1%, +DP flat ₹18.50, GST incl DP", () => {
  // brokerage 0; exch 322; sebi 10; dp 1850
  // gst = 0.18*(0+322+10+1850) = 0.18*2182 = 392.76 -> 393
  // stt = 10000; stamp 0
  // total = 322 + 10 + 1850 + 393 + 10000 = 12575 paise
  expect(chargesForLeg({ turnoverPaise: T, product: "delivery", leg: "sell", rates: DEFAULT_RATES })).toBe(12575);
});

test("intraday buy: brokerage capped ₹20, no STT (buy), stamp 0.003%", () => {
  // brokerage = min(0.0005*T=5000, 2000) = 2000; exch = 0.0000689*T = 689; sebi 10
  // gst = 0.18*(2000+689+10) = 0.18*2699 = 485.82 -> 486
  // stt 0 (buy intraday); stamp(buy) = 0.00003*T = 300
  // total = 2000 + 689 + 10 + 486 + 0 + 300 = 3485 paise
  expect(chargesForLeg({ turnoverPaise: T, product: "intraday", leg: "buy", rates: DEFAULT_RATES })).toBe(3485);
});

test("intraday sell: STT 0.025% sell, no stamp, no DP", () => {
  // brokerage 2000; exch 689; sebi 10; gst = 0.18*(2000+689+10)=486
  // stt = 0.00025*T = 2500; stamp 0; dp 0
  // total = 2000 + 689 + 10 + 486 + 2500 = 5685 paise
  expect(chargesForLeg({ turnoverPaise: T, product: "intraday", leg: "sell", rates: DEFAULT_RATES })).toBe(5685);
});
