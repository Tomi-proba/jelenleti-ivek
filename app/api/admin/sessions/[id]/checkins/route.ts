import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/require-admin";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdminApi();
  if (error) return error;

  const { id } = await params;
  const checkIns = await prisma.checkIn.findMany({
    where: { sessionId: id },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({ checkIns });
}
