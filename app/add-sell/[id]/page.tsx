"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Nav from "../../components/Nav";
import type { Position } from "../../components/PositionCard";
import { computePosition } from "@/lib/pnl";
import { toPaise, toRupees } from "@/lib/money";
import { DEFAULT_RATES, ChargeRates } from "@/lib/charges";
const inr = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export default function AddSell() {
  const id = useParams().id as string;
  const today = new Date().toISOString().slice(0, 10);
  const [pos, setPos] = useState<Position | null>(null);
  const [f, setF] = useState({ qty: "", price: "", date: today, note: "" });
  const [err, setErr] = useState("");
  const [rates, setRates] = useState<Record<string, number>>(DEFAULT_RATES);
  useEffect(() => { fetch("/api/positions").then(r => { if (r.status === 401) { window.location.href = "/login"; return null; } return r.json(); }).then(d => { if (d) setPos(d.positions.find((p: Position) => p.id === id) ?? null); }); }, [id]);
  useEffect(() => { fetch("/api/settings").then(r => { if (r.status === 401) { window.location.href = "/login"; return null; } return r.json(); }).then(d => { if (d && d.rates) setRates(d.rates); }); }, []);
  const preview = (() => {
    if (!pos) return null;
    const q = Number(f.qty), pr = Number(f.price);
    if (!Number.isInteger(q) || q <= 0 || q > pos.qtyRemaining || !(pr > 0)) return null;
    try {
      const r = computePosition(
        { side: pos.side, product: pos.product, qty: q, entryPricePaise: toPaise(pos.entryPrice) },
        [{ qty: q, pricePaise: toPaise(pr) }],
        rates as unknown as ChargeRates,
      );
      return { net: toRupees(r.netPaise), gross: toRupees(r.grossPaise), charges: toRupees(r.chargesPaise) };
    } catch { return null; }
  })();
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const r = await fetch(`/api/positions/${id}/fills`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ qty: Number(f.qty), price: Number(f.price), date: f.date, note: f.note || null }) });
    if (r.ok) window.location.href = "/"; else setErr((await r.json()).error ?? "Failed");
  }
  return (
    <div className="wrap"><Nav active="log" />
      <div className="card"><h2 style={{ marginTop: 0 }}>Add sell{pos ? ` · ${pos.symbol}` : ""}</h2>
        {pos && <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 0 }}>{pos.qtyRemaining} of {pos.qty} shares remaining · entry ₹{inr(pos.entryPrice)}</p>}
        <form onSubmit={submit}>
          <div className="row2">
            <div className="field"><label>Quantity sold</label><input type="number" min="1" max={pos?.qtyRemaining} value={f.qty} onChange={e => setF({ ...f, qty: e.target.value })} required /></div>
            <div className="field"><label>Sell price ₹</label><input type="number" step="0.01" min="0" value={f.price} onChange={e => setF({ ...f, price: e.target.value })} required /></div>
          </div>
          <div className="field"><label>Sell date</label><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} required /></div>
          <div className="field"><label>Note (optional)</label><input value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></div>
          {err && <p className="neg" style={{ fontSize: 13 }}>{err}</p>}
          {preview && (
            <p style={{ fontSize: 13, color: "var(--muted)" }}>
              Est. realized P&L: <span className={preview.net > 0 ? "pos" : preview.net < 0 ? "neg" : ""} style={{ fontWeight: 700 }}>₹{inr(preview.net)}</span> net · gross ₹{inr(preview.gross)} · charges ₹{inr(preview.charges)}
            </p>
          )}
          <button className="primary" style={{ width: "100%" }} type="submit">Record sell</button>
        </form>
      </div>
    </div>
  );
}
