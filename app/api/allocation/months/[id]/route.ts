import { NextResponse } from "next/server";
import { getUserIdFromCookies } from "@/lib/auth";
import { deleteMonth } from "@/lib/allocRepo";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const uid = await getUserIdFromCookies();
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  await deleteMonth(uid, (await params).id);
  return NextResponse.json({ ok: true });
}
