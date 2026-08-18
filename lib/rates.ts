import { sql } from "./db";
import { ChargeRates, DEFAULT_RATES } from "./charges";
export async function getRates(userId: string): Promise<ChargeRates> {
  const rows = await sql`select rates from charge_settings where user_id=${userId}` as unknown as { rates: object | null }[];
  return rows[0]?.rates ? { ...DEFAULT_RATES, ...(rows[0].rates as object) } : DEFAULT_RATES;
}
