import { auth, signOut } from "@/auth";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Access pending · GAME INDUSTRY ATLAS",
  robots: { index: false, follow: false },
};

export default async function AccessPendingPage() {
  const session = await auth();
  if (!session?.user?.githubUserId) redirect("/login");
  if (session.user.accountStatus === "active" && session.user.roles.length > 0) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 text-zinc-100">
      <section className="w-full max-w-lg rounded-2xl border border-white/[0.08] bg-[#111114] p-7">
        <p className="text-[9px] font-semibold tracking-[0.18em] text-amber-300/70">ACCOUNT ACCESS</p>
        <h1 className="mt-3 text-2xl font-semibold">Access pending</h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-500">
          GitHub sign-in succeeded, but this account has not been granted an application role. Contact a GAME INDUSTRY ATLAS administrator.
        </p>
        <div className="mt-5 rounded-lg border border-white/[0.06] bg-black/20 p-3 text-xs text-zinc-400">
          Signed in as <span className="font-semibold text-zinc-200">@{session.user.githubLogin}</span>
        </div>
        <form
          className="mt-5"
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/login" });
          }}
        >
          <button type="submit" className="rounded-lg border border-white/[0.1] px-4 py-2.5 text-xs text-zinc-300 hover:bg-white/[0.05]">
            Sign out
          </button>
        </form>
      </section>
    </main>
  );
}
