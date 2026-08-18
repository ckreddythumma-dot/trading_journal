import { roundPaise } from "./money";

export type Product = "delivery" | "intraday";
export type Leg = "buy" | "sell";

export type ChargeRates = {
  brokerageDeliveryFrac: number;
  brokerageIntradayFrac: number;
  brokerageIntradayCapPaise: number;
  sttDeliveryFrac: number;
  sttIntradaySellFrac: number;
  exchDeliveryFrac: number;
  exchIntradayFrac: number;
  sebiFrac: number;
  stampDeliveryFrac: number;
  stampIntradayFrac: number;
  gstFrac: number;
  dpDeliverySellPaise: number;
};

export const DEFAULT_RATES: ChargeRates = {
  brokerageDeliveryFrac: 0,
  brokerageIntradayFrac: 0.0005,
  brokerageIntradayCapPaise: 2000,
  sttDeliveryFrac: 0.001,
  sttIntradaySellFrac: 0.00025,
  exchDeliveryFrac: 0.0000322,
  exchIntradayFrac: 0.0000689,
  sebiFrac: 0.000001,
  stampDeliveryFrac: 0.00015,
  stampIntradayFrac: 0.00003,
  gstFrac: 0.18,
  dpDeliverySellPaise: 1850,
};

export function chargesForLeg(input: {
  turnoverPaise: number; product: Product; leg: Leg; rates: ChargeRates;
}): number {
  const { turnoverPaise: T, product, leg, rates: r } = input;
  const delivery = product === "delivery";

  const brokerage = delivery
    ? r.brokerageDeliveryFrac * T
    : Math.min(r.brokerageIntradayFrac * T, r.brokerageIntradayCapPaise);

  const stt = delivery
    ? r.sttDeliveryFrac * T
    : (leg === "sell" ? r.sttIntradaySellFrac * T : 0);

  const exch = (delivery ? r.exchDeliveryFrac : r.exchIntradayFrac) * T;
  const sebi = r.sebiFrac * T;
  const stamp = leg === "buy"
    ? (delivery ? r.stampDeliveryFrac : r.stampIntradayFrac) * T
    : 0;
  const dp = (delivery && leg === "sell") ? r.dpDeliverySellPaise : 0;
  const gst = r.gstFrac * (brokerage + exch + sebi + dp);

  return roundPaise(brokerage + stt + exch + sebi + stamp + dp + gst);
}
