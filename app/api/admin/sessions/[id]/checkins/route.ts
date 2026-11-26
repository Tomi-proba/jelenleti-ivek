import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/require-admin";
import { notifyIfNewRound } from "@/lib/notify-round";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdminSession();
  if (error) return error;

  const { id } = await params;

  const session = await prisma.session.findUnique({ where: { id } });
  if (session) {
    await notifyIfNewRound(session);
  }

  const checkIns = await prisma.checkIn.findMany({
    where: { sessionId: id },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ checkIns });
}
