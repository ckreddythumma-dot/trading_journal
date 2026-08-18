import { sql } from "./db";
import { ChargeRates } from "./charges";
import { computePosition, Side } from "./pnl";
import { toRupees, toPaise } from "./money";

type PosRow = { id: string; symbol: string; side: Side; product: "delivery" | "intraday";
  qty: number; entry_price_paise: number; entry_date: string;
  stop_loss_paise: number | null; target_paise: number | null; note: string | null };
type FillRow = { id: string; qty: number; price_paise: number; fill_date: string; note: string | null };

export function mapPositionRow(p: PosRow, fills: FillRow[], rates: ChargeRates) {
  const res = computePosition(
    { side: p.side, product: p.product, qty: p.qty, entryPricePaise: Number(p.entry_price_paise) },
    fills.map(f => ({ qty: f.qty, pricePaise: Number(f.price_paise) })), rates);
  return {
    id: p.id, symbol: p.symbol, side: p.side, product: p.product, qty: p.qty,
    entryPrice: toRupees(Number(p.entry_price_paise)), entryDate: p.entry_date,
    stopLoss: p.stop_loss_paise != null ? toRupees(Number(p.stop_loss_paise)) : null,
    target: p.target_paise != null ? toRupees(Number(p.target_paise)) : null,
    note: p.note,
    fills: fills.map(f => ({ id: f.id, qty: f.qty, price: toRupees(Number(f.price_paise)), date: f.fill_date, note: f.note })),
    qtyRemaining: res.qtyRemaining, isOpen: res.isOpen,
    grossRupees: toRupees(res.grossPaise), netRupees: toRupees(res.netPaise), chargesRupees: toRupees(res.chargesPaise),
  };
}

export async function listPositions(userId: string, rates: ChargeRates) {
  const positions = await sql`select * from positions where user_id=${userId} order by entry_date desc, created_at desc` as unknown as PosRow[];
  const out = [];
  for (const p of positions) {
    const fills = await sql`select * from fills where position_id=${p.id} order by fill_date, created_at` as unknown as FillRow[];
    out.push(mapPositionRow(p, fills, rates));
  }
  return out;
}

export async function createPosition(userId: string, i: {
  symbol: string; side: Side; product: "delivery" | "intraday"; qty: number;
  entryPrice: number; entryDate: string; stopLoss?: number | null; target?: number | null; note?: string | null;
}) {
  const rows = await sql`insert into positions
    (user_id, symbol, side, product, qty, entry_price_paise, entry_date, stop_loss_paise, target_paise, note)
    values (${userId}, ${i.symbol}, ${i.side}, ${i.product}, ${i.qty}, ${toPaise(i.entryPrice)}, ${i.entryDate},
      ${i.stopLoss != null ? toPaise(i.stopLoss) : null}, ${i.target != null ? toPaise(i.target) : null}, ${i.note ?? null})
    returning id` as unknown as { id: string }[];
  return rows[0].id as string;
}

export async function deletePosition(userId: string, id: string) {
  await sql`delete from positions where id=${id} and user_id=${userId}`;
}

export async function addFill(userId: string, positionId: string, i: { qty: number; price: number; date: string; note?: string | null }) {
  const pos = await sql`select qty from positions where id=${positionId} and user_id=${userId}` as unknown as { qty: number }[];
  if (!pos[0]) throw new Error("not_found");
  const sold = await sql`select coalesce(sum(qty),0) as s from fills where position_id=${positionId}` as unknown as { s: number }[];
  if (Number(sold[0].s) + i.qty > pos[0].qty) throw new Error("oversold");
  await sql`insert into fills (position_id, qty, price_paise, fill_date, note)
    values (${positionId}, ${i.qty}, ${toPaise(i.price)}, ${i.date}, ${i.note ?? null})`;
}

export async function deleteFill(userId: string, fillId: string) {
  await sql`delete from fills f using positions p where f.id=${fillId} and f.position_id=p.id and p.user_id=${userId}`;
}
