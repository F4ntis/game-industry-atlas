import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";

export default async function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  const session = await auth();
  if (!session?.user?.githubUserId) redirect("/login");
  if (session.user.accountStatus !== "active" || session.user.roles.length === 0) {
    redirect("/access-pending");
  }
  return <DashboardShell session={session}>{children}</DashboardShell>;
}
