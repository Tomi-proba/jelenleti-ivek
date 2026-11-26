import { cookies } from "next/headers";

const COOKIE_NAME = "admin_token";

export async function isAdminRequest(): Promise<boolean> {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const jar = await cookies();
  return jar.get(COOKIE_NAME)?.value === expected;
}

export async function requireAdminApi() {
  const ok = await isAdminRequest();
  if (!ok) {
    return { error: Response.json({ error: "unauthorized" }, { status: 401 }) };
  }
  return { error: null };
}

export { COOKIE_NAME };
