import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/require-admin";
import { generateRoundTimestamps } from "@/lib/round-schedule";

const createSchema = z
  .object({
    title: z.string().min(1).max(200),
    totalRounds: z.number().int().min(1).max(50),
    intervalMode: z.enum(["fixed", "random"]),
    intervalMinutes: z.number().int().min(1).max(240).optional(),
    minIntervalMinutes: z.number().int().min(1).max(240).optional(),
    maxIntervalMinutes: z.number().int().min(1).max(240).optional(),
  })
  .refine(
    (data) =>
      data.intervalMode === "fixed"
        ? typeof data.intervalMinutes === "number"
        : typeof data.minIntervalMinutes === "number" &&
          typeof data.maxIntervalMinutes === "number" &&
          data.minIntervalMinutes <= data.maxIntervalMinutes,
    { message: "invalid interval configuration" }
  );

export async function GET() {
  const { error } = await requireAdminApi();
  if (error) return error;

  const sessions = await prisma.session.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json({ sessions });
}

export async function POST(request: Request) {
  const { error } = await requireAdminApi();
  if (error) return error;

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  const data = parsed.data;
  const startedAt = new Date();
  const roundTimestamps = generateRoundTimestamps(startedAt, {
    totalRounds: data.totalRounds,
    intervalMode: data.intervalMode,
    intervalMinutes: data.intervalMinutes,
    minIntervalMinutes: data.minIntervalMinutes,
    maxIntervalMinutes: data.maxIntervalMinutes,
  });

  const created = await prisma.$transaction(async (tx) => {
    await tx.session.updateMany({ where: { active: true }, data: { active: false } });
    return tx.session.create({
      data: {
        title: data.title,
        totalRounds: data.totalRounds,
        intervalMode: data.intervalMode,
        intervalMinutes: data.intervalMode === "fixed" ? data.intervalMinutes : null,
        minIntervalMinutes: data.intervalMode === "random" ? data.minIntervalMinutes : null,
        maxIntervalMinutes: data.intervalMode === "random" ? data.maxIntervalMinutes : null,
        roundTimestamps,
        active: true,
        startedAt,
      },
    });
  });

  return NextResponse.json({ session: created });
}
