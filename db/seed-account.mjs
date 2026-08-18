import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";
const sql = neon(process.env.DATABASE_URL);
const email = process.argv[2], password = process.argv[3];
if (!email || !password) { console.error("usage: node db/seed-account.mjs <email> <password>"); process.exit(1); }
const hash = await bcrypt.hash(password, 10);
const rows = await sql`insert into users (email, password_hash) values (${email}, ${hash})
  on conflict (email) do update set password_hash = excluded.password_hash returning id`;
const userId = rows[0].id;
// DEFAULT_RATES mirrored here to avoid TS import in a plain .mjs seed:
const DEFAULT_RATES = { brokerageDeliveryFrac:0, brokerageIntradayFrac:0.0005, brokerageIntradayCapPaise:2000,
  sttDeliveryFrac:0.001, sttIntradaySellFrac:0.00025, exchDeliveryFrac:0.0000322, exchIntradayFrac:0.0000689,
  sebiFrac:0.000001, stampDeliveryFrac:0.00015, stampIntradayFrac:0.00003, gstFrac:0.18, dpDeliverySellPaise:1850 };
await sql`insert into charge_settings (user_id, rates) values (${userId}, ${JSON.stringify(DEFAULT_RATES)})
  on conflict (user_id) do nothing`;
console.log("seeded user", email, userId);
