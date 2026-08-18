"use client";
import { useState } from "react";
type Fill = { id: string; qty: number; price: number; date: string; note: string | null };
export type Position = { id: string; symbol: string; side: "long"|"short"; product: "delivery"|"intraday";
  qty: number; entryPrice: number; entryDate: string; stopLoss: number|null; target: number|null; note: string|null;
  fills: Fill[]; qtyRemaining: number; isOpen: boolean; grossRupees: number; netRupees: number; chargesRupees: number };
const inr = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export default function PositionCard({ p, onChange }: { p: Position; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const cls = p.netRupees > 0 ? "pos" : p.netRupees < 0 ? "neg" : "";
  async function del() { if (confirm(`Delete ${p.symbol} position?`)) { await fetch(`/api/positions/${p.id}`, { method: "DELETE" }); onChange(); } }
  async function delFill(id: string) { await fetch(`/api/fills/${id}`, { method: "DELETE" }); onChange(); }
  return (
    <div className="card" style={{ marginBottom: 12, padding: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }} onClick={() => setOpen(!open)}>
        <strong style={{ fontSize: 16 }}>{p.symbol}</strong>
        <span className={`badge badge-${p.side}`}>{p.side}</span>
        <span className={`badge badge-${p.product}`}>{p.product}</span>
        <span className="num" style={{ marginLeft: "auto", fontWeight: 700 }}>
          <span className={cls} style={{ fontSize: 16 }}>₹{inr(p.netRupees)}</span>
          <span style={{ color: "var(--faint)", fontSize: 11, marginLeft: 6 }}>gross ₹{inr(p.grossRupees)}</span>
        </span>
      </div>
      <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
        {p.qtyRemaining > 0 ? `${p.qtyRemaining}/${p.qty} open` : `${p.qty} closed`} · entry ₹{inr(p.entryPrice)} · {p.entryDate}
      </div>
      {open && (
        <div style={{ marginTop: 10, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
          {(p.stopLoss || p.target) && <div style={{ fontSize: 12, color: "var(--muted)" }}>
            {p.stopLoss ? `SL ₹${inr(p.stopLoss)}` : ""} {p.target ? `· Target ₹${inr(p.target)}` : ""}</div>}
          {p.note && <div style={{ fontSize: 13, margin: "6px 0" }}>{p.note}</div>}
          <div style={{ fontSize: 12, color: "var(--muted)", margin: "8px 0 4px" }}>Charges: ₹{inr(p.chargesRupees)}</div>
          {p.fills.map(f => (
            <div key={f.id} className="num" style={{ display: "flex", gap: 8, fontSize: 13, padding: "3px 0" }}>
              <span>Sold {f.qty} @ ₹{inr(f.price)}</span><span style={{ color: "var(--faint)" }}>{f.date}</span>
              <button className="danger" style={{ marginLeft: "auto" }} onClick={() => delFill(f.id)}>✕</button>
            </div>
          ))}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            {p.isOpen && <a href={`/add-sell/${p.id}`}><button className="ghost">＋ Add sell</button></a>}
            <button className="danger" onClick={del} style={{ marginLeft: "auto" }}>Delete position</button>
          </div>
        </div>
      )}
    </div>
  );
}
