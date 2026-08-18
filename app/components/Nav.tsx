"use client";
import Link from "next/link";
export default function Nav({ active }: { active: "log" | "add" | "settings" }) {
  return (
    <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
      <div className="nav">
        <Link className={`nav-link ${active === "log" ? "active" : ""}`} href="/">Log</Link>
        <Link className={`nav-link ${active === "add" ? "active" : ""}`} href="/add">Add</Link>
        <Link className={`nav-link ${active === "settings" ? "active" : ""}`} href="/settings">Settings</Link>
      </div>
      <form action="/api/auth/logout" method="post" onSubmit={() => { setTimeout(() => (window.location.href = "/login"), 50); }}>
        <button className="link" type="submit">Log out</button>
      </form>
    </header>
  );
}
