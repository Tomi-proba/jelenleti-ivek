import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/require-admin";

const createSchema = z.object({
  title: z.string().min(1).max(200),
  intervalMinutes: z.number().int().min(1).max(240),
  totalRounds: z.number().int().min(1).max(50),
});

export async function GET() {
  const { error } = await requireAdminSession();
  if (error) return error;

  const sessions = await prisma.session.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json({ sessions });
}

export async function POST(request: Request) {
  const { error } = await requireAdminSession();
  if (error) return error;

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  const created = await prisma.$transaction(async (tx) => {
    await tx.session.updateMany({ where: { active: true }, data: { active: false } });
    return tx.session.create({
      data: {
        title: parsed.data.title,
        intervalMinutes: parsed.data.intervalMinutes,
        totalRounds: parsed.data.totalRounds,
        active: true,
        startedAt: new Date(),
      },
    });
  });

  return NextResponse.json({ session: created });
}
