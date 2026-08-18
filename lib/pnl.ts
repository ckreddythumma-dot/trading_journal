import { chargesForLeg, ChargeRates, Product } from "./charges";
import { roundPaise } from "./money";

export type Side = "long" | "short";
export type PositionInput = { side: Side; product: Product; qty: number; entryPricePaise: number };
export type FillInput = { qty: number; pricePaise: number };
export type PositionResult = {
  qtyTotal: number; qtySold: number; qtyRemaining: number;
  grossPaise: number; chargesPaise: number; netPaise: number; isOpen: boolean;
};

export function computePosition(pos: PositionInput, fills: FillInput[], rates: ChargeRates): PositionResult {
  const qtySold = fills.reduce((s, f) => s + f.qty, 0);
  if (qtySold > pos.qty) throw new Error("oversold");

  let gross = 0;
  let charges = 0;

  // Entry charge is attributed proportionally to the sold quantity.
  const entryTurnoverFull = pos.entryPricePaise * pos.qty;
  const entryLeg = pos.side === "long" ? "buy" : "sell";
  const closingLeg = pos.side === "long" ? "sell" : "buy";
  const entryChargeFull = chargesForLeg({ turnoverPaise: entryTurnoverFull, product: pos.product, leg: entryLeg, rates });
  const entryChargeSold = pos.qty > 0 ? roundPaise(entryChargeFull * (qtySold / pos.qty)) : 0;
  charges += entryChargeSold;

  for (const f of fills) {
    const dir = pos.side === "long" ? 1 : -1;
    gross += dir * (f.pricePaise - pos.entryPricePaise) * f.qty;
    charges += chargesForLeg({ turnoverPaise: f.pricePaise * f.qty, product: pos.product, leg: closingLeg, rates });
  }

  const qtyRemaining = pos.qty - qtySold;
  return {
    qtyTotal: pos.qty, qtySold, qtyRemaining,
    grossPaise: roundPaise(gross),
    chargesPaise: roundPaise(charges),
    netPaise: roundPaise(gross - charges),
    isOpen: qtyRemaining > 0,
  };
}
