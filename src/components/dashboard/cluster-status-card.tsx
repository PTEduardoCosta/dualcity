import {
  CITY_LEVEL_2_THRESHOLD,
  formatGovernancePhaseLabel,
  type PlayerGovernanceState,
} from "@/lib/game/governance";

type ClusterStatusCardProps = {
  state: PlayerGovernanceState;
  cityName?: string | null;
};

const triggerLabels: Record<string, string> = {
  T01_cluster_assign: "Bairro atribuído",
  T02_cluster_mature: "Bairro maduro para fusão",
  T03_city_level_2: "Cidade atingiu nível 2",
  T04_junta_formed: "Junta formada",
  T05_offices_l2_open: "Cargos locais desbloqueados",
};

export function ClusterStatusCard({ state, cityName }: ClusterStatusCardProps) {
  const phaseLabel = formatGovernancePhaseLabel(state);
  const recentUnlocks = state.unlockEvents.slice(0, 3);

  return (
    <section className="grid gap-4 rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 via-white to-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-sky-600">
            Bairro &amp; Junta
          </p>
          <h2 className="text-2xl font-semibold text-zinc-900">
            {cityName ?? "A tua cidade"}
          </h2>
          <p className="text-sm text-zinc-600">{phaseLabel}</p>
        </div>
        <div className="rounded-xl border border-sky-100 bg-white/80 px-4 py-3 text-right">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Nível da cidade
          </p>
          <p className="mt-1 text-2xl font-semibold text-sky-800">
            {state.cityLevel}
          </p>
          <p className="text-xs text-zinc-500">
            {state.cityPlayerCount} cidadãos ativos
          </p>
        </div>
      </div>

      <div className="grid gap-3 rounded-xl border border-zinc-200 bg-white/90 p-4 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-400">
            O teu bairro
          </p>
          {state.cluster ? (
            <div className="mt-2 space-y-1 text-sm text-zinc-700">
              <p className="font-semibold text-zinc-900">{state.cluster.name}</p>
              <p>
                {state.cluster.player_count ?? state.cluster.active_players} / 8
                jogadores
              </p>
              <p className="capitalize text-zinc-500">
                Estado: {state.cluster.status}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-zinc-500">A aguardar atribuição.</p>
          )}
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-400">
            Junta
          </p>
          {state.junta ? (
            <div className="mt-2 space-y-1 text-sm text-zinc-700">
              <p className="font-semibold text-zinc-900">{state.junta.name}</p>
              <p>
                {state.junta.player_count ?? state.junta.active_players} membros
              </p>
              <p className="text-emerald-700">
                Eleição local aberta quando a junta se forma.
              </p>
            </div>
          ) : state.mergePending ? (
            <p className="mt-2 text-sm font-medium text-amber-700">
              Dois bairros prontos para fundir — junta iminente.
            </p>
          ) : (
            <p className="mt-2 text-sm text-zinc-500">
              Precisas de {CITY_LEVEL_2_THRESHOLD} cidadãos e bairros maduros
              para formar junta.
            </p>
          )}
        </div>
      </div>

      {recentUnlocks.length > 0 ? (
        <ul className="grid gap-2 sm:grid-cols-3">
          {recentUnlocks.map((event) => (
            <li
              key={event.id}
              className="rounded-lg border border-sky-100 bg-sky-50/60 px-3 py-2 text-sm text-sky-900"
            >
              <span className="font-semibold">
                {triggerLabels[event.trigger_code] ?? event.trigger_code}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
