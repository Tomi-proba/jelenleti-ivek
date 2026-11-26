import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const active = await prisma.session.findFirst({ where: { active: true } });
  return NextResponse.json({ session: active });
}
