import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/require-admin";
import { parseTeamsAttendanceCsv } from "@/lib/teams-attendance";

const schema = z.object({ csvText: z.string().min(1) });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdminApi();
  if (error) return error;

  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  const { rows, warning } = parseTeamsAttendanceCsv(parsed.data.csvText);
  if (rows.length === 0) {
    return NextResponse.json({ error: warning ?? "nem sikerült beolvasni" }, { status: 422 });
  }

  await prisma.$transaction([
    prisma.teamsAttendance.deleteMany({ where: { sessionId: id } }),
    prisma.teamsAttendance.createMany({
      data: rows.map((row) => ({
        sessionId: id,
        name: row.name,
        email: row.email,
        joinTimeRaw: row.joinTimeRaw,
        leaveTimeRaw: row.leaveTimeRaw,
        durationRaw: row.durationRaw,
      })),
    }),
  ]);

  return NextResponse.json({ imported: rows.length, warning });
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdminApi();
  if (error) return error;

  const { id } = await params;
  const rows = await prisma.teamsAttendance.findMany({ where: { sessionId: id }, orderBy: { name: "asc" } });
  return NextResponse.json({ rows });
}
