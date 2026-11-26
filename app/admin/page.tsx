import { isAdminRequest } from "@/lib/require-admin";
import AdminView from "./admin-view";
import AdminLoginForm from "./admin-login-form";

export const instant = false;

export default async function AdminPage() {
  const ok = await isAdminRequest();
  if (!ok) return <AdminLoginForm />;

  return <AdminView />;
}
