import {
  buildSeasonState,
  formatSeasonPhaseLabel,
  type EpochRow,
  type SeasonRow,
} from "@/lib/game/season";

type SeasonEpochBannerProps = {
  season: SeasonRow;
  epochs: EpochRow[];
};

export function SeasonEpochBanner({ season, epochs }: SeasonEpochBannerProps) {
  const state = buildSeasonState(season, epochs);
  const { timeline, currentEpoch } = state;

  const epochDay =
    timeline.phase === "active" && currentEpoch
      ? timeline.seasonDay - currentEpoch.day_offset
      : null;

  return (
    <section className="grid gap-4 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-600">
            Ronda · 3 semanas
          </p>
          <h2 className="text-2xl font-semibold text-zinc-900">{season.name}</h2>
          <p className="text-sm text-zinc-600">{season.tagline}</p>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-white/80 px-4 py-3 text-right">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            {formatSeasonPhaseLabel(timeline)}
          </p>
          {timeline.phase === "countdown" ? (
            <p className="mt-1 text-sm font-semibold text-rose-700">
              Fim da ronda em {timeline.daysUntilEnd} dia
              {timeline.daysUntilEnd === 1 ? "" : "s"}
            </p>
          ) : timeline.phase === "active" ? (
            <p className="mt-1 text-sm font-semibold text-emerald-800">
              Countdown em {timeline.daysUntilCountdown} dia
              {timeline.daysUntilCountdown === 1 ? "" : "s"}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-zinc-500">
          <span>Progresso da ronda</span>
          <span>{timeline.progressPercent}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-emerald-100">
          <div
            className={`h-full transition-all duration-500 ${
              timeline.phase === "countdown" ? "bg-rose-500" : "bg-emerald-500"
            }`}
            style={{ width: `${timeline.progressPercent}%` }}
          />
        </div>
      </div>

      {timeline.phase === "countdown" ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-4">
          <p className="text-sm font-semibold text-rose-900">
            Countdown final — a ronda fecha em breve
          </p>
          <p className="mt-1 text-sm text-rose-800">
            Últimos dias para consolidar reputação, créditos e legado antes do
            reset da cidade.
          </p>
        </div>
      ) : currentEpoch ? (
        <div className="grid gap-4 rounded-xl border border-zinc-200 bg-white/90 p-4 md:grid-cols-[1fr_auto]">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-400">
              Época {currentEpoch.ordinal} · {currentEpoch.name}
            </p>
            <h3 className="text-lg font-semibold text-zinc-900">
              {currentEpoch.theme_title}
            </h3>
            <p className="text-sm text-zinc-600">{currentEpoch.theme_subtitle}</p>
            <p className="text-sm italic text-zinc-700">
              {currentEpoch.narrator_intro}
            </p>
          </div>
          <div className="grid gap-2 text-sm text-zinc-600">
            <p>
              <span className="font-medium text-zinc-800">Aprendes:</span>{" "}
              {currentEpoch.teaches}
            </p>
            <p>
              <span className="font-medium text-zinc-800">Dilema:</span>{" "}
              {currentEpoch.dilemma_teaser}
            </p>
            {epochDay ? (
              <p className="text-xs text-zinc-500">
                Dia {epochDay} de {currentEpoch.duration_days} nesta época
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {timeline.phase === "active" ? (
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {state.epochs.map((epoch) => {
            const isCurrent = currentEpoch?.id === epoch.id;
            const isPast =
              timeline.seasonDay > epoch.day_offset + epoch.duration_days;

            return (
              <li
                key={epoch.id}
                className={`rounded-lg border px-3 py-2 text-sm ${
                  isCurrent
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                    : isPast
                      ? "border-zinc-100 bg-zinc-50 text-zinc-400"
                      : "border-zinc-200 bg-white text-zinc-600"
                }`}
              >
                <span className="font-semibold">
                  {epoch.ordinal}. {epoch.name}
                </span>
                <span className="block text-xs">{epoch.theme_title}</span>
              </li>
            );
          })}
          <li className="rounded-lg border border-dashed border-rose-200 bg-rose-50/50 px-3 py-2 text-sm text-rose-800">
            <span className="font-semibold">Countdown</span>
            <span className="block text-xs">3 dias finais</span>
          </li>
        </ol>
      ) : null}
    </section>
  );
}
