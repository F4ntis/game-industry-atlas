import type { DefaultSession } from "next-auth";
import type { AppAccountStatus, AppRoleKey } from "@gia/database/user-access";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      githubUserId: string;
      githubLogin: string;
      roles: AppRoleKey[];
      accountStatus: AppAccountStatus;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    giaUserId?: string;
    giaGithubUserId?: string;
    giaGithubLogin?: string;
    giaRoles?: AppRoleKey[];
    giaAccountStatus?: AppAccountStatus;
  }
}
