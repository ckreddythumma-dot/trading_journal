"use client";
import { useState } from "react";
import Nav from "../components/Nav";
export default function Add() {
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ symbol: "", side: "long", product: "delivery", qty: "", entryPrice: "", entryDate: today, stopLoss: "", target: "", note: "" });
  const [err, setErr] = useState("");
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const body = { symbol: f.symbol, side: f.side, product: f.product, qty: Number(f.qty), entryPrice: Number(f.entryPrice),
      entryDate: f.entryDate, stopLoss: f.stopLoss ? Number(f.stopLoss) : null, target: f.target ? Number(f.target) : null, note: f.note || null };
    const r = await fetch("/api/positions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (r.ok) window.location.href = "/"; else setErr((await r.json()).error ?? "Failed to save");
  }
  return (
    <div className="wrap"><Nav active="add" />
      <div className="card"><h2 style={{ marginTop: 0 }}>New position</h2>
        <form onSubmit={submit}>
          <div className="field"><label>Symbol</label><input value={f.symbol} onChange={e => set("symbol", e.target.value)} placeholder="e.g. TCS" required /></div>
          <div className="row2">
            <div className="field"><label>Side</label><select value={f.side} onChange={e => set("side", e.target.value)}><option value="long">Long (buy)</option><option value="short">Short (sell)</option></select></div>
            <div className="field"><label>Product</label><select value={f.product} onChange={e => set("product", e.target.value)}><option value="delivery">Delivery</option><option value="intraday">Intraday</option></select></div>
          </div>
          <div className="row2">
            <div className="field"><label>Quantity</label><input type="number" min="1" value={f.qty} onChange={e => set("qty", e.target.value)} required /></div>
            <div className="field"><label>Entry price ₹</label><input type="number" step="0.01" min="0" value={f.entryPrice} onChange={e => set("entryPrice", e.target.value)} required /></div>
          </div>
          <div className="field"><label>Entry date</label><input type="date" value={f.entryDate} onChange={e => set("entryDate", e.target.value)} required /></div>
          <div className="row2">
            <div className="field"><label>Stop-loss ₹ (optional)</label><input type="number" step="0.01" min="0" value={f.stopLoss} onChange={e => set("stopLoss", e.target.value)} /></div>
            <div className="field"><label>Target ₹ (optional)</label><input type="number" step="0.01" min="0" value={f.target} onChange={e => set("target", e.target.value)} /></div>
          </div>
          <div className="field"><label>Note (optional)</label><textarea rows={2} value={f.note} onChange={e => set("note", e.target.value)} /></div>
          {err && <p className="neg" style={{ fontSize: 13 }}>{err}</p>}
          <button className="primary" style={{ width: "100%" }} type="submit">Save position</button>
        </form>
      </div>
    </div>
  );
}
