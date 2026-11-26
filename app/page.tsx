import { redirect } from "next/navigation";
import { auth } from "@/auth";
import AttendeeView from "./attendee-view";

export const instant = false;

export default async function HomePage() {
  const session = await auth();
  if (!session?.user) redirect("/bejelentkezes");
  if (session.user.isAdmin) redirect("/admin");

  return <AttendeeView name={session.user.name ?? "Névtelen"} />;
}
