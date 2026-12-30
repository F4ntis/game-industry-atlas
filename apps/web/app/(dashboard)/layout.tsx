import type { ReactNode } from "react";
import { auth } from "@/auth";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";

export default async function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  const session = await auth();
  return <DashboardShell session={session}>{children}</DashboardShell>;
}
