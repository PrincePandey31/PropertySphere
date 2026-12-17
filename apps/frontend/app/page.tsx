export const dynamic = "force-dynamic";
type Checks = { status: string; dependencies?: { database: boolean; redis: boolean } };
async function status(): Promise<Checks> {
  try {
    const response = await fetch(`${process.env.API_INTERNAL_URL ?? "http://127.0.0.1:5286"}/ready`, { cache: "no-store", signal: AbortSignal.timeout(2500) });
    return await response.json();
  } catch {
    return { status: "unreachable" };
  }
}
export default async function Home() {
  const ready = await status();
  const checks = [
    { label: "Next.js frontend", running: true },
    { label: "Express API", running: ready.status !== "unreachable" },
    { label: "PostgreSQL", running: ready.dependencies?.database ?? false },
    { label: "Redis", running: ready.dependencies?.redis ?? false },
  ];
  return <main className="min-h-screen">
    <header className="border-b border-emerald-950/10 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <strong className="text-xl tracking-tight">PropertySphere<span className="text-emerald-700">.</span></strong>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-900">Development</span>
      </div>
    </header>
    <section className="mx-auto max-w-5xl px-6 py-16">
      <div className="rounded-2xl bg-[#163b32] px-8 py-10 text-white sm:px-12">
        <p className="mb-4 text-sm text-emerald-100">Phase 1 · Project foundation</p>
        <h1 className="max-w-xl text-4xl font-semibold tracking-tight sm:text-5xl">Manage property with confidence.</h1>
        <p className="mt-5 max-w-lg text-emerald-100">PropertySphere will connect property listings, rental operations and facilities in one workspace.</p>
      </div>
      <div className="mt-8 rounded-xl border border-emerald-950/10 bg-white p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Development services</h2>
          <span className={ready.status === "ready" ? "font-medium text-emerald-800" : "font-medium text-amber-800"}>{ready.status === "ready" ? "Ready" : "Check dependencies"}</span>
        </div>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2">{checks.map(({label,running}) =>
          <div key={label} className="flex items-center justify-between rounded-lg bg-slate-50 p-4">
            <dt>{label}</dt><dd className={running ? "text-emerald-800" : "text-amber-800"}>{running ? "Online" : "Unavailable"}</dd>
          </div>)}</dl>
        <p className="mt-5 text-sm text-slate-600">Reload this page after starting local services. Role-based sign-in and property workflows arrive in later phases.</p>
      </div>
    </section>
  </main>;
}
