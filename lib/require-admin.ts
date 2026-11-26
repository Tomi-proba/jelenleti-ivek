import { auth } from "@/auth";

export async function requireAdminSession() {
  const session = await auth();
  if (!session?.user) {
    return { session: null, error: Response.json({ error: "unauthorized" }, { status: 401 }) };
  }
  if (!session.user.isAdmin) {
    return { session: null, error: Response.json({ error: "forbidden" }, { status: 403 }) };
  }
  return { session, error: null };
}
