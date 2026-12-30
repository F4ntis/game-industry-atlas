import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import {
  getGitHubUserAccess,
  syncGitHubUser,
  type AppRoleKey,
} from "@gia/database/user-access";
import { isDatabaseConfigured } from "@gia/database";

function readProfile(profile: unknown) {
  if (!profile || typeof profile !== "object") return null;
  const value = profile as Record<string, unknown>;
  const githubUserId = typeof value.id === "number" || typeof value.id === "string" ? String(value.id) : "";
  const githubLogin = typeof value.login === "string" ? value.login : "";
  if (!githubUserId || !githubLogin) return null;
  return {
    githubUserId,
    githubLogin,
    displayName: typeof value.name === "string" ? value.name : null,
    avatarUrl: typeof value.avatar_url === "string" ? value.avatar_url : null,
  };
}

function bootstrapAdministratorIds() {
  return new Set(
    (process.env.GIA_BOOTSTRAP_ADMIN_GITHUB_IDS ?? "")
      .split(/[\s,]+/)
      .map((value) => value.trim())
      .filter((value) => /^[1-9][0-9]{0,18}$/.test(value)),
  );
}

export const { auth, handlers, signIn, signOut } = NextAuth({
  providers: [GitHub],
  trustHost: process.env.AUTH_TRUST_HOST === "true",
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60,
    updateAge: 15 * 60,
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    async signIn({ profile }) {
      if (!isDatabaseConfigured()) return false;
      const githubProfile = readProfile(profile);
      if (!githubProfile) return false;
      try {
        const account = await syncGitHubUser(
          githubProfile,
          bootstrapAdministratorIds().has(githubProfile.githubUserId),
        );
        return account.accountStatus !== "suspended";
      } catch {
        return false;
      }
    },
    async jwt({ token, user, profile }) {
      if (!token.sub && user?.id) token.sub = user.id;
      const githubProfile = readProfile(profile);
      const githubUserId = githubProfile?.githubUserId ?? token.sub;
      if (!githubUserId || !isDatabaseConfigured()) {
        token.giaUserId = undefined;
        token.giaRoles = [];
        token.giaAccountStatus = "pending";
        token.giaGithubLogin = undefined;
        return token;
      }

      try {
        const access = await getGitHubUserAccess(githubUserId);
        token.giaUserId = access?.id;
        token.giaGithubUserId = access?.githubUserId ?? githubUserId;
        token.giaGithubLogin = access?.githubLogin ?? githubProfile?.githubLogin;
        token.giaRoles = access?.roles ?? [];
        token.giaAccountStatus = access?.accountStatus ?? "pending";
      } catch {
        token.giaUserId = undefined;
        token.giaRoles = [];
        token.giaAccountStatus = "pending";
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = typeof token.giaUserId === "string" ? token.giaUserId : "";
        session.user.githubUserId = typeof token.giaGithubUserId === "string" ? token.giaGithubUserId : "";
        session.user.githubLogin = typeof token.giaGithubLogin === "string" ? token.giaGithubLogin : "";
        session.user.roles = Array.isArray(token.giaRoles)
          ? token.giaRoles.filter((role): role is AppRoleKey =>
              ["administrator", "submitter", "reviewer", "publisher", "source_manager"].includes(String(role)),
            )
          : [];
        session.user.accountStatus = token.giaAccountStatus === "active" || token.giaAccountStatus === "suspended"
          ? token.giaAccountStatus
          : "pending";
      }
      return session;
    },
  },
});
