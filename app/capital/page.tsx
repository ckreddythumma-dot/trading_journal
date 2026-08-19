"use client";
import { useEffect, useState } from "react";
import Nav from "../components/Nav";

const inr = (n: number) => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inr0 = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 0 });

type Flags = { milestoneHit: boolean; emergencyTargetHit: boolean; consecutiveLoss: boolean; debtCleared: boolean };
type AssetAmt = { id: string; name: string; rupees: number };
type Asset = { id: string; name: string; pct: number };
type Month = {
  id: string; month: string; note: string | null; netRupees: number; isLoss: boolean;
  reinvestRupees: number; emergencyRupees: number; spendsRupees: number; debtRupees: number;
  assets: AssetAmt[]; capitalBeforeRupees: number; capitalAfterRupees: number; flags: Flags;
};
type Summary = {
  capitalRupees: number; emergencyBalanceRupees: number; emergencyTargetRupees: number; emergencyProgressPct: number;
  debtTotalRupees: number; debtRemainingRupees: number;
  runReinvestRupees: number; runSpendsRupees: number; runDebtRupees: number;
  assetTotals: AssetAmt[]; consecutiveLossStreak: number;
};
type Config = {
  reinvestPct: number; emergencyPct: number; spendsPct: number; debtPct: number;
  emergencyTargetRupees: number; lossCapRupees: number; milestoneRupees: number;
  debtTotalRupees: number; startingCapitalRupees: number; assets: Asset[];
};

const ASSET_COLORS = ["#c084fc", "#38bdf8", "#fb923c", "#facc15", "#4ade80", "#f472b6"];

const BUCKETS = [
  { key: "reinvestRupees", name: "Reinvest → capital", color: "#6b8cff", pctKey: "reinvestPct" },
  { key: "emergencyRupees", name: "Emergency fund", color: "#34d399", pctKey: "emergencyPct" },
  { key: "spendsRupees", name: "Rational spends", color: "#f5b74e", pctKey: "spendsPct" },
  { key: "debtRupees", name: "Debt repayment", color: "#f2555a", pctKey: "debtPct" },
] as const;

export default function Capital() {
  const [months, setMonths] = useState<Month[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCfg, setShowCfg] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const thisMonth = new Date().toISOString().slice(0, 7);
  const [f, setF] = useState({ month: thisMonth, netPnl: "", note: "" });

  async function load() {
    setLoading(true);
    const r = await fetch("/api/allocation");
    if (r.status === 401) { window.location.href = "/login"; return; }
    const d = await r.json();
    setMonths(d.months); setSummary(d.summary); setConfig(d.config); setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function addMonth(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const r = await fetch("/api/allocation", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ month: f.month, netPnl: Number(f.netPnl), note: f.note || null }),
    });
    if (r.ok) { setF({ month: thisMonth, netPnl: "", note: "" }); load(); }
    else setErr((await r.json()).error ?? "Failed to save");
  }
  async function delMonth(id: string) {
    if (!confirm("Delete this month's entry?")) return;
    await fetch(`/api/allocation/months/${id}`, { method: "DELETE" }); load();
  }
  async function saveConfig(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    const r = await fetch("/api/allocation/config", {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(config),
    });
    setMsg(r.ok ? "Plan saved — all months recalculated." : "Save failed."); if (r.ok) load();
  }
  function addAsset() {
    if (!config) return;
    const id = "a" + Math.random().toString(36).slice(2, 8);
    setConfig({ ...config, assets: [...config.assets, { id, name: "", pct: 0 }] });
  }
  function updateAsset(id: string, patch: Partial<Asset>) {
    if (!config) return;
    setConfig({ ...config, assets: config.assets.map(a => a.id === id ? { ...a, ...patch } : a) });
  }
  function removeAsset(id: string) {
    if (!config) return;
    setConfig({ ...config, assets: config.assets.filter(a => a.id !== id) });
  }

  if (loading || !summary || !config) return <div className="wrap"><Nav active="capital" /><p style={{ color: "var(--muted)" }}>Loading…</p></div>;

  const latest = months[0];
  const pctSum = config.reinvestPct + config.emergencyPct + config.spendsPct + config.debtPct
    + config.assets.reduce((s, a) => s + a.pct, 0);

  // ---- income analysis (derived client-side from months) ----
  const asc = [...months].reverse();
  const nets = asc.map(m => m.netRupees);
  const totalNet = nets.reduce((s, n) => s + n, 0);
  const avgNet = nets.length ? totalNet / nets.length : 0;
  const totalProfit = nets.filter(n => n > 0).reduce((s, n) => s + n, 0);
  const totalLoss = nets.filter(n => n < 0).reduce((s, n) => s + n, 0);
  const winMonths = nets.filter(n => n > 0).length;
  const lossMonths = nets.filter(n => n < 0).length;
  const winRate = nets.length ? Math.round((winMonths / nets.length) * 100) : 0;
  const best = asc.reduce<Month | null>((b, m) => (!b || m.netRupees > b.netRupees ? m : b), null);
  const worst = asc.reduce<Month | null>((b, m) => (!b || m.netRupees < b.netRupees ? m : b), null);
  const maxAbs = Math.max(1, ...nets.map(n => Math.abs(n)));
  const streak = summary.consecutiveLossStreak > 0
    ? { type: "loss", n: summary.consecutiveLossStreak }
    : { type: "profit", n: (() => { let c = 0; for (const m of months) { if (m.isLoss) break; c++; } return c; })() };

  return (
    <div className="wrap"><Nav active="capital" />

      {/* Top stats */}
      <div className="row2" style={{ marginBottom: 12 }}>
        <div className="stat"><div className="label">Trading capital</div><div className="value">{inr0(summary.capitalRupees)}</div></div>
        <div className="stat"><div className="label">Emergency fund</div><div className="value pos sm">{inr0(summary.emergencyBalanceRupees)}</div></div>
      </div>

      {/* Emergency progress */}
      {summary.emergencyTargetRupees > 0 && (
        <div className="card" style={{ marginBottom: 12, padding: 15 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--muted)", marginBottom: 7 }}>
            <span>Emergency fund progress</span>
            <span className="num">{inr0(summary.emergencyBalanceRupees)} / {inr0(summary.emergencyTargetRupees)} · {summary.emergencyProgressPct}%</span>
          </div>
          <div className="bar"><span style={{ width: `${summary.emergencyProgressPct}%` }} /></div>
        </div>
      )}

      {summary.debtTotalRupees > 0 && (
        <div className="stat" style={{ marginBottom: 12 }}>
          <div className="label">Debt remaining</div>
          <div className="value neg sm">{inr0(summary.debtRemainingRupees)}<span style={{ fontSize: 12, color: "var(--faint)", fontWeight: 400 }}> of {inr0(summary.debtTotalRupees)}</span></div>
        </div>
      )}

      {/* Flags for latest month */}
      {latest && (
        <>
          {latest.flags.consecutiveLoss && <div className="flag bad">⚠ {summary.consecutiveLossStreak} consecutive loss months — review position sizing / risk per trade, not the plan.</div>}
          {latest.flags.emergencyTargetHit && <div className="flag good">✓ Emergency fund target reached — its 30% now redirects into trading capital.</div>}
          {latest.flags.milestoneHit && <div className="flag">🏁 Capital milestone hit — time to set new dilution %s (equity / bonds / cash).</div>}
          {latest.flags.debtCleared && <div className="flag good">✓ Debt fully repaid.</div>}
        </>
      )}

      {/* Add month */}
      <div className="card" style={{ marginBottom: 12 }}>
        <h2>Log a month</h2>
        <form onSubmit={addMonth}>
          <div className="row2">
            <div className="field"><label>Month</label><input type="month" value={f.month} onChange={e => setF({ ...f, month: e.target.value })} required /></div>
            <div className="field"><label>Net P&L ₹ (− for loss)</label><input type="number" step="0.01" value={f.netPnl} onChange={e => setF({ ...f, netPnl: e.target.value })} placeholder="e.g. 45000 or -12000" required /></div>
          </div>
          <div className="field"><label>Note (optional)</label><input value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></div>
          {err && <p className="neg" style={{ fontSize: 13 }}>{err}</p>}
          <button className="primary" style={{ width: "100%" }} type="submit">Split &amp; record</button>
        </form>
      </div>

      {/* Latest split */}
      {latest && (
        <div className="card" style={{ marginBottom: 12 }}>
          <h2>Latest split · {latest.month.slice(0, 7)}</h2>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>Net this month</span>
            <span className={`num ${latest.isLoss ? "neg" : "pos"}`} style={{ fontSize: 20, fontWeight: 700, marginLeft: "auto" }}>{inr(latest.netRupees)}</span>
          </div>
          {latest.isLoss ? (
            <p style={{ fontSize: 13, color: "var(--muted)", margin: "6px 0 0" }}>
              Loss month — no buckets deducted from capital. {latest.emergencyRupees < 0 ? `${inr(Math.abs(latest.emergencyRupees))} pulled from emergency fund to cover obligations.` : "No emergency-fund draw."}
            </p>
          ) : (
            <div>
              {BUCKETS.map(b => (
                <div className="bucket" key={b.key}>
                  <span className="dot" style={{ background: b.color }} />
                  <span className="name">{b.name}<span className="pct">{(config as unknown as Record<string, number>)[b.pctKey]}%</span></span>
                  <span className="amt">{inr(latest[b.key] as number)}</span>
                </div>
              ))}
              {latest.assets.map((a, i) => (
                <div className="bucket" key={a.id}>
                  <span className="dot" style={{ background: ASSET_COLORS[i % ASSET_COLORS.length] }} />
                  <span className="name">{a.name}<span className="pct">{config.assets.find(x => x.id === a.id)?.pct ?? 0}%</span></span>
                  <span className="amt">{inr(a.rupees)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Running totals */}
      <div className="card" style={{ marginBottom: 12 }}>
        <h2>All-time running totals</h2>
        <div className="bucket"><span className="dot" style={{ background: "#6b8cff" }} /><span className="name">Reinvested into capital</span><span className="amt">{inr0(summary.runReinvestRupees)}</span></div>
        <div className="bucket"><span className="dot" style={{ background: "#34d399" }} /><span className="name">Emergency fund balance</span><span className="amt">{inr0(summary.emergencyBalanceRupees)}</span></div>
        <div className="bucket"><span className="dot" style={{ background: "#f5b74e" }} /><span className="name">Rational spends</span><span className="amt">{inr0(summary.runSpendsRupees)}</span></div>
        <div className="bucket"><span className="dot" style={{ background: "#f2555a" }} /><span className="name">Debt repaid</span><span className="amt">{inr0(summary.runDebtRupees)}</span></div>
        {summary.assetTotals.map((a, i) => (
          <div className="bucket" key={a.id}><span className="dot" style={{ background: ASSET_COLORS[i % ASSET_COLORS.length] }} /><span className="name">{a.name}</span><span className="amt">{inr0(a.rupees)}</span></div>
        ))}
      </div>

      {/* Income analysis */}
      {months.length > 0 && (
        <div className="card" style={{ marginBottom: 12 }}>
          <h2>Income analysis</h2>

          {/* Net P&L trend */}
          <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 96, padding: "4px 0 0" }}>
            {asc.map(m => {
              const h = Math.round((Math.abs(m.netRupees) / maxAbs) * 42);
              return (
                <div key={m.id} title={`${m.month.slice(0, 7)}: ${inr(m.netRupees)}`}
                  style={{ flex: 1, minWidth: 6, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%" }}>
                  <div style={{ flex: 1, display: "flex", alignItems: "flex-end", width: "100%" }}>
                    {m.netRupees >= 0 && <span style={{ width: "100%", height: h, borderRadius: "3px 3px 0 0", background: "linear-gradient(180deg,#34d399,#2b9c74)" }} />}
                  </div>
                  <div style={{ height: 1, width: "100%", background: "var(--border)" }} />
                  <div style={{ flex: 1, display: "flex", alignItems: "flex-start", width: "100%" }}>
                    {m.netRupees < 0 && <span style={{ width: "100%", height: h, borderRadius: "0 0 3px 3px", background: "linear-gradient(180deg,#c0454a,#f2555a)" }} />}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ fontSize: 10.5, color: "var(--faint)", textAlign: "center", margin: "4px 0 14px" }}>
            {asc[0]?.month.slice(0, 7)} → {asc[asc.length - 1]?.month.slice(0, 7)} · net P&L per month
          </div>

          {/* Key totals */}
          <div className="row2" style={{ gap: 10 }}>
            <div className="stat"><div className="label">Cumulative net</div><div className={`value sm ${totalNet >= 0 ? "pos" : "neg"}`}>{inr0(totalNet)}</div></div>
            <div className="stat"><div className="label">Avg / month</div><div className={`value sm ${avgNet >= 0 ? "pos" : "neg"}`}>{inr0(avgNet)}</div></div>
          </div>
          <div className="row2" style={{ gap: 10, marginTop: 10 }}>
            <div className="stat"><div className="label">Best month</div><div className="value sm pos">{best ? inr0(best.netRupees) : "—"}</div><div style={{ fontSize: 10.5, color: "var(--faint)" }}>{best?.month.slice(0, 7)}</div></div>
            <div className="stat"><div className="label">Worst month</div><div className="value sm neg">{worst ? inr0(worst.netRupees) : "—"}</div><div style={{ fontSize: 10.5, color: "var(--faint)" }}>{worst?.month.slice(0, 7)}</div></div>
          </div>

          {/* Win rate */}
          <div style={{ marginTop: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--muted)", marginBottom: 7 }}>
              <span>Win rate · {winMonths}W / {lossMonths}L</span>
              <span className="num">{winRate}% · {streak.n} {streak.type} streak</span>
            </div>
            <div className="bar"><span style={{ width: `${winRate}%`, background: "linear-gradient(90deg,#5670e6,#34d399)" }} /></div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--faint)", marginTop: 8 }}>
              <span>Total profit <b className="pos num">{inr0(totalProfit)}</b></span>
              <span>Total loss <b className="neg num">{inr0(totalLoss)}</b></span>
            </div>
          </div>
        </div>
      )}

      {/* History */}
      {months.length > 0 && (
        <div className="card" style={{ marginBottom: 12 }}>
          <h2>History</h2>
          {months.map(m => (
            <div key={m.id} className="bucket" style={{ gap: 8 }}>
              <span className="name num">{m.month.slice(0, 7)}</span>
              <span className={`num ${m.isLoss ? "neg" : "pos"}`} style={{ fontWeight: 650 }}>{inr(m.netRupees)}</span>
              <span style={{ fontSize: 11, color: "var(--faint)" }} className="num">cap {inr0(m.capitalAfterRupees)}</span>
              <button className="danger" style={{ marginLeft: "auto" }} onClick={() => delMonth(m.id)}>✕</button>
            </div>
          ))}
        </div>
      )}

      {/* Allocation plan config */}
      <div className="card">
        <div style={{ display: "flex", alignItems: "center", cursor: "pointer" }} onClick={() => setShowCfg(!showCfg)}>
          <h2 style={{ margin: 0 }}>Allocation plan</h2>
          <span style={{ marginLeft: "auto", color: "var(--muted)", fontSize: 13 }}>{showCfg ? "▲" : "▼ edit"}</span>
        </div>
        {showCfg && (
          <form onSubmit={saveConfig} style={{ marginTop: 14 }}>
            <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 0 }}>Base split applies on profit months. {pctSum !== 100 && <span className="neg">Percentages sum to {pctSum}% (should be 100%).</span>}</p>
            <div className="row2">
              {(["reinvestPct", "emergencyPct", "spendsPct", "debtPct"] as const).map(k => (
                <div className="field" key={k}><label>{({ reinvestPct: "Reinvest %", emergencyPct: "Emergency %", spendsPct: "Spends %", debtPct: "Debt %" } as Record<string, string>)[k]}</label>
                  <input type="number" step="1" value={config[k]} onChange={e => setConfig({ ...config, [k]: Number(e.target.value) })} /></div>
              ))}
            </div>
            <div className="field"><label>Starting trading capital ₹ (before first month)</label><input type="number" step="0.01" value={config.startingCapitalRupees} onChange={e => setConfig({ ...config, startingCapitalRupees: Number(e.target.value) })} /></div>
            <div className="row2">
              <div className="field"><label>Emergency fund target ₹ (0 = no cap)</label><input type="number" step="0.01" value={config.emergencyTargetRupees} onChange={e => setConfig({ ...config, emergencyTargetRupees: Number(e.target.value) })} /></div>
              <div className="field"><label>Loss-month obligation cap ₹</label><input type="number" step="0.01" value={config.lossCapRupees} onChange={e => setConfig({ ...config, lossCapRupees: Number(e.target.value) })} /></div>
            </div>
            <div className="row2">
              <div className="field"><label>Capital milestone ₹ (flag; 0 = off)</label><input type="number" step="0.01" value={config.milestoneRupees} onChange={e => setConfig({ ...config, milestoneRupees: Number(e.target.value) })} /></div>
              <div className="field"><label>Total debt ₹ (0 = not tracked)</label><input type="number" step="0.01" value={config.debtTotalRupees} onChange={e => setConfig({ ...config, debtTotalRupees: Number(e.target.value) })} /></div>
            </div>
            <h3 style={{ marginTop: 6 }}>Custom asset buckets</h3>
            <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 0 }}>For milestone dilution — e.g. long-term equity, bonds, cash reserve. Each takes its % of a profit month.</p>
            {config.assets.map((a, i) => (
              <div className="row2" key={a.id} style={{ gridTemplateColumns: "1fr 90px 34px", gap: 8, alignItems: "end", marginBottom: 8 }}>
                <div><label>Name<span className="dot" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, marginLeft: 6, background: ASSET_COLORS[i % ASSET_COLORS.length] }} /></label>
                  <input value={a.name} placeholder="e.g. Equity" onChange={e => updateAsset(a.id, { name: e.target.value })} /></div>
                <div><label>%</label><input type="number" step="1" value={a.pct} onChange={e => updateAsset(a.id, { pct: Number(e.target.value) })} /></div>
                <button type="button" className="danger" style={{ marginBottom: 1 }} onClick={() => removeAsset(a.id)}>✕</button>
              </div>
            ))}
            <button type="button" className="ghost" style={{ marginBottom: 12 }} onClick={addAsset}>＋ Add asset bucket</button>
            {msg && <p style={{ fontSize: 13, color: "var(--profit)" }}>{msg}</p>}
            <button className="primary" style={{ width: "100%" }} type="submit">Save plan</button>
          </form>
        )}
      </div>
    </div>
  );
}
