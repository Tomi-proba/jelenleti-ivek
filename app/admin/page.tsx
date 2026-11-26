import { redirect } from "next/navigation";
import { auth } from "@/auth";
import AdminView from "./admin-view";

export const instant = false;

export default async function AdminPage() {
  const session = await auth();
  if (!session?.user) redirect("/bejelentkezes");
  if (!session.user.isAdmin) redirect("/");

  return <AdminView />;
}
