import { signIn } from "@/auth";

export default function SignInPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Élő Jelenléti Ív</h1>
        <p className="mt-2 text-sm text-slate-500">
          Jelentkezz be a Microsoft-fiókoddal (munkahelyi/iskolai vagy személyes fiók egyaránt jó).
        </p>
        <div className="mt-4 rounded-lg bg-amber-50 p-3 text-left text-xs leading-relaxed text-amber-800">
          A bejelentkezéskor kapott <strong>neved és e-mail címed</strong>, valamint a
          <strong> belépés időpontja</strong> és a <strong>jelenlét-ellenőrzés köreire adott válaszaid</strong> a
          kreditek jóváírásához szükségesek, és bekerülnek a jelenléti ívbe.
        </div>
        <form
          className="mt-6"
          action={async () => {
            "use server";
            await signIn("microsoft-entra-id", { redirectTo: "/" });
          }}
        >
          <button
            type="submit"
            className="w-full rounded-lg bg-cyan-700 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-800"
          >
            Bejelentkezés Microsoft-fiókkal
          </button>
        </form>
      </div>
    </main>
  );
}
