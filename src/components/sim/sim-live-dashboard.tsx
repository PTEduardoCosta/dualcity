"use client";

import { useEffect, useState } from "react";

type SimTimelineEntry = { at: string; message: string };

type SimMetrics = {
  players?: number;
  cityLevel?: number;
  morality?: number;
  economyIndex?: number;
  avgWealth?: number;
  avgLegalRep?: number;
  avgCriminalRep?: number;
  repRatio?: number | null;
  clusters?: number;
  juntas?: number;
  missionsTotal?: number;
  missionsSuccess?: number;
  missionsByAlignment?: { law: number; underworld: number; neutral: number };
  activeBusinesses?: number;
  openElections?: number;
  bots?: number;
};

type SimLiveState = {
  status: "idle" | "running" | "complete" | "error";
  phase: string;
  progress: number;
  total: number;
  message: string;
  startedAt: string | null;
  updatedAt: string | null;
  metrics: SimMetrics;
  timeline: SimTimelineEntry[];
};

const PHASES = [
  { id: "seed", label: "Bots" },
  { id: "catalog", label: "Catálogo" },
  { id: "rounds", label: "Rondas" },
  { id: "economy", label: "Economia" },
  { id: "elections", label: "Eleições" },
  { id: "done", label: "Fim" },
];

const phaseIndex = (phase: string) => {
  if (phase.includes("seed")) return 0;
  if (phase.includes("catalog")) return 1;
  if (phase.includes("round")) return 2;
  if (phase.includes("econom")) return 3;
  if (phase.includes("elect")) return 4;
  if (phase === "done" || phase.includes("final")) return 5;
  return -1;
};

const Bar = ({
  value,
  max,
  color,
  label,
}: {
  value: number;
  max: number;
  color: string;
  label: string;
}) => {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-zinc-400">
        <span>{label}</span>
        <span className="font-mono text-zinc-200">{value}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full rounded-full transition-all duration-500 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

const MoralityGauge = ({ value }: { value: number }) => {
  const clamped = Math.min(100, Math.max(0, value));
  const hue = Math.round((clamped / 100) * 120);
  return (
    <div className="space-y-2">
      <div className="flex items-end justify-between">
        <span className="text-xs uppercase tracking-widest text-zinc-500">
          Moralidade
        </span>
        <span
          className="text-3xl font-semibold tabular-nums"
          style={{ color: `hsl(${hue}, 70%, 55%)` }}
        >
          {clamped.toFixed(0)}
        </span>
      </div>
      <div className="relative h-4 overflow-hidden rounded-full bg-gradient-to-r from-rose-600 via-amber-400 to-emerald-500">
        <div
          className="absolute top-0 h-full w-1 bg-white shadow-lg shadow-white/50 transition-all duration-700"
          style={{ left: `calc(${clamped}% - 2px)` }}
        />
      </div>
    </div>
  );
};

export function SimLiveDashboard() {
  const [data, setData] = useState<SimLiveState | null>(null);
  const [lastFetch, setLastFetch] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`/sim-live.json?t=${Date.now()}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Ficheiro sim-live.json não encontrado");
        const json = (await res.json()) as SimLiveState;
        setData(json);
        setLastFetch(new Date());
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao carregar");
      }
    };

    load();
    const id = setInterval(load, 1500);
    return () => clearInterval(id);
  }, []);

  const m = data?.metrics ?? {};
  const pct =
    data && data.total > 0
      ? Math.min(100, Math.round((data.progress / data.total) * 100))
      : 0;
  const currentPhase = data ? phaseIndex(data.phase) : -1;
  const maxRep = Math.max(m.avgLegalRep ?? 0, m.avgCriminalRep ?? 0, 1);
  const missionTotal =
    (m.missionsByAlignment?.law ?? 0) +
    (m.missionsByAlignment?.underworld ?? 0) +
    (m.missionsByAlignment?.neutral ?? 0);

  const statusColor =
    data?.status === "running"
      ? "bg-emerald-400 animate-pulse"
      : data?.status === "complete"
        ? "bg-sky-400"
        : data?.status === "error"
          ? "bg-rose-500"
          : "bg-zinc-500";

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-emerald-400">
              Duality · Simulação
            </p>
            <h1 className="mt-2 text-3xl font-semibold">Live Dashboard</h1>
            <p className="mt-2 max-w-xl text-sm text-zinc-400">
              Abre esta página enquanto corres{" "}
              <code className="rounded bg-zinc-800 px-1.5 py-0.5 text-emerald-300">
                npm run sim:scale
              </code>{" "}
              noutro terminal. Actualiza a cada 1.5s.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-3">
            <span className={`h-3 w-3 rounded-full ${statusColor}`} />
            <div className="text-sm">
              <p className="font-medium capitalize">{data?.status ?? "…"}</p>
              <p className="text-xs text-zinc-500">
                {lastFetch ? `Sync ${lastFetch.toLocaleTimeString("pt-PT")}` : "A ligar…"}
              </p>
            </div>
          </div>
        </header>

        {error && (
          <div className="mb-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {error} — corre uma simulação para gerar{" "}
            <code className="text-amber-100">public/sim-live.json</code>
          </div>
        )}

        <div className="mb-6 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs uppercase tracking-widest text-zinc-500">
                Fase actual
              </p>
              <p className="text-xl font-semibold">{data?.phase ?? "—"}</p>
              <p className="text-sm text-zinc-400">{data?.message}</p>
            </div>
            <p className="font-mono text-2xl text-emerald-400">{pct}%</p>
          </div>

          <div className="mb-6 h-2 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-700"
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {PHASES.map((phase, index) => {
              const active = index === currentPhase;
              const done = currentPhase > index;
              return (
                <div
                  key={phase.id}
                  className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
                    active
                      ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/50"
                      : done
                        ? "bg-zinc-800 text-zinc-300"
                        : "bg-zinc-900 text-zinc-600"
                  }`}
                >
                  {phase.label}
                </div>
              );
            })}
          </div>
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Jogadores", value: m.players ?? "—" },
            { label: "Nível cidade", value: m.cityLevel ?? "—" },
            { label: "Bairros", value: m.clusters ?? "—" },
            { label: "Juntas", value: m.juntas ?? "—" },
            { label: "Missões", value: m.missionsTotal ?? "—" },
            { label: "Negócios", value: m.activeBusinesses ?? "—" },
            { label: "Eleições", value: m.openElections ?? "—" },
            {
              label: "Riqueza média",
              value: m.avgWealth != null ? `${m.avgWealth} cr` : "—",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4"
            >
              <p className="text-xs uppercase tracking-widest text-zinc-500">
                {item.label}
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {item.value}
              </p>
            </div>
          ))}
        </div>

        <div className="mb-6 grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-widest text-zinc-400">
              Equilíbrio Lei / Crime
            </h2>
            <MoralityGauge value={m.morality ?? 50} />
            <div className="mt-6 space-y-4">
              <Bar
                value={m.avgLegalRep ?? 0}
                max={maxRep}
                color="bg-sky-500"
                label="Rep. legal"
              />
              <Bar
                value={m.avgCriminalRep ?? 0}
                max={maxRep}
                color="bg-rose-500"
                label="Rep. criminal"
              />
            </div>
            {m.repRatio != null && (
              <p className="mt-4 text-sm text-zinc-400">
                Ratio crime/lei:{" "}
                <span className="font-mono text-zinc-200">{m.repRatio}x</span>
              </p>
            )}
          </div>

          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-widest text-zinc-400">
              Missões por alinhamento
            </h2>
            <div className="space-y-4">
              {(
                [
                  ["Lei", m.missionsByAlignment?.law ?? 0, "bg-sky-500"],
                  ["Crime", m.missionsByAlignment?.underworld ?? 0, "bg-rose-500"],
                  ["Neutro", m.missionsByAlignment?.neutral ?? 0, "bg-amber-500"],
                ] as const
              ).map(([label, count, color]) => (
                <Bar
                  key={label}
                  value={count}
                  max={missionTotal || 1}
                  color={color}
                  label={label}
                />
              ))}
            </div>
            {m.missionsSuccess != null && m.missionsTotal != null && (
              <p className="mt-4 text-sm text-zinc-400">
                Taxa sucesso:{" "}
                <span className="font-mono text-emerald-400">
                  {m.missionsTotal > 0
                    ? Math.round((m.missionsSuccess / m.missionsTotal) * 100)
                    : 0}
                  %
                </span>{" "}
                ({m.missionsSuccess}/{m.missionsTotal})
              </p>
            )}
          </div>
        </div>

        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-widest text-zinc-400">
            Eventos em tempo real
          </h2>
          <ul className="max-h-72 space-y-2 overflow-y-auto font-mono text-xs">
            {(data?.timeline ?? []).length === 0 && (
              <li className="text-zinc-600">À espera de eventos…</li>
            )}
            {(data?.timeline ?? []).map((entry, index) => (
              <li
                key={`${entry.at}-${index}`}
                className="flex gap-3 rounded-lg bg-zinc-950/60 px-3 py-2"
              >
                <span className="shrink-0 text-zinc-600">
                  {new Date(entry.at).toLocaleTimeString("pt-PT")}
                </span>
                <span className="text-zinc-300">{entry.message}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
