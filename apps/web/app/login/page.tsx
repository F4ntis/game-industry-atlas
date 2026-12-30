import { signIn } from "@/auth";

export const metadata = {
  title: "Sign in · GAME INDUSTRY ATLAS",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#09090b] px-4 text-zinc-100">
      <section className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#111114] p-7">
        <p className="text-[9px] font-semibold tracking-[0.18em] text-sky-300/70">GAME INDUSTRY ATLAS</p>
        <h1 className="mt-3 text-2xl font-semibold">Sign in</h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-500">
          Use your GitHub account. Access to review and publication tools is granted separately by an administrator.
        </p>
        <form
          className="mt-6"
          action={async () => {
            "use server";
            await signIn("github", { redirectTo: "/" });
          }}
        >
          <button type="submit" className="w-full rounded-lg border border-white/[0.1] bg-white/[0.07] px-4 py-3 text-sm font-medium text-zinc-100 transition hover:bg-white/[0.11]">
            Continue with GitHub
          </button>
        </form>
        <p className="mt-5 text-[10px] leading-relaxed text-zinc-600">
          New accounts start without application roles. An administrator must grant the required access before protected actions are available.
        </p>
      </section>
    </main>
  );
}
