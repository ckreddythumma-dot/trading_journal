import { randomBytes } from "crypto";
import { Resend } from "resend";
export const makeResetToken = (): string => randomBytes(24).toString("hex");
export async function sendResetEmail(to: string, link: string): Promise<void> {
  const resend = new Resend(process.env.RESEND_API_KEY!);
  await resend.emails.send({
    from: process.env.RESET_FROM_EMAIL!, to,
    subject: "Reset your Trading Journal password",
    text: `Reset your password: ${link}\nThis link expires in 1 hour. If you didn't request it, ignore this email.`,
  });
}
