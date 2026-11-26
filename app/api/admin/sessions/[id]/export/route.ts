import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/require-admin";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdminSession();
  if (error) return error;

  const { id } = await params;
  const target = await prisma.session.findUnique({ where: { id } });
  if (!target) {
    return Response.json({ error: "not found" }, { status: 404 });
  }
  const checkIns = await prisma.checkIn.findMany({ where: { sessionId: id }, orderBy: { name: "asc" } });

  const header = ["Név", "E-mail", "Belépés időpontja"];
  for (let r = 1; r <= target.totalRounds; r++) header.push(`${r}. kör`);
  header.push("Megjelent körök", "Arány (%)", "Becsült jelenléti idő (perc)");

  const rows = checkIns.map((c) => {
    const rounds = (c.rounds as Record<string, string>) ?? {};
    let answered = 0;
    const row: (string | number)[] = [
      c.name,
      c.email ?? "",
      new Date(c.createdAt).toLocaleString("hu-HU"),
    ];
    for (let r = 1; r <= target.totalRounds; r++) {
      const t = rounds[String(r)];
      if (t) answered++;
      row.push(t ? new Date(t).toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" }) : "");
    }
    const pct = target.totalRounds > 0 ? Math.round((answered / target.totalRounds) * 100) : 0;
    const estimatedMinutes = answered * target.intervalMinutes;
    row.push(answered, pct, estimatedMinutes);
    return row;
  });

  const sheetData = [
    [target.title],
    [`Indítva: ${target.startedAt ? new Date(target.startedAt).toLocaleString("hu-HU") : "—"}`],
    [],
    header,
    ...rows,
  ];
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws["!cols"] = [
    { wch: 24 },
    { wch: 26 },
    { wch: 20 },
    ...Array(target.totalRounds).fill({ wch: 10 }),
    { wch: 16 },
    { wch: 10 },
    { wch: 14 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Jelenlét");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const body = new Uint8Array(buf);

  const filename = encodeURIComponent(`${target.title || "jelenleti-iv"}.xlsx`);
  return new Response(body, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="jelenleti-iv.xlsx"; filename*=UTF-8''${filename}`,
    },
  });
}
