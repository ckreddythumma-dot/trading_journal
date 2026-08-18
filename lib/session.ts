import { SignJWT, jwtVerify } from "jose";
export const SESSION_COOKIE = "tj_session";
const secret = () => new TextEncoder().encode(process.env.SESSION_SECRET!);
export async function createSessionToken(userId: string): Promise<string> {
  return new SignJWT({ uid: userId }).setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("7d").sign(secret());
}
export async function verifySessionToken(token: string): Promise<string | null> {
  try { const { payload } = await jwtVerify(token, secret()); return (payload.uid as string) ?? null; }
  catch { return null; }
}
