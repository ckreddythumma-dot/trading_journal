import { NextResponse } from "next/server";
import { getUserIdFromCookies } from "@/lib/auth";
import { deleteFill } from "@/lib/repo";
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await deleteFill(uid, (await params).id);
  return NextResponse.json({ ok: true });
}
