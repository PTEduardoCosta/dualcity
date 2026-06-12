"use client";

import {
  formatTermRemaining,
  leanColorClass,
  officePerkSummary,
  reputationBarPercent,
  type PlayerSocialState,
} from "@/lib/game/social";

type SocialCardProps = {
  state: PlayerSocialState;
};

export function SocialCard({ state }: SocialCardProps) {
  const legalPct = reputationBarPercent(state.legalReputation);
  const criminalPct = reputationBarPercent(state.criminalReputation);
  const profileClass = leanColorClass(state.reputationProfile.lean);

  return (
    <section
      id="rede"
      className="grid gap-4 rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-violet-600">
            Rede social &amp; cargos
          </p>
          <h2 className="text-2xl font-semibold text-zinc-900">
            {state.juntaName ?? "Comunidade local"}
          </h2>
          <p className="text-sm text-zinc-600">
            Reputação, influência e mandatos na tua junta.
          </p>
        </div>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${profileClass}`}
        >
          {state.reputationProfile.label}
        </span>
      </div>

      <div className="grid gap-4 rounded-xl border border-zinc-200 bg-white/90 p-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Reputação legal
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${legalPct}%` }}
            />
          </div>
          <p className="text-sm font-medium text-zinc-800">
            {state.legalReputation.toLocaleString("pt-PT")} pts
          </p>
        </div>
        <div className="grid gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Reputação criminal
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
            <div
              className="h-full rounded-full bg-rose-500"
              style={{ width: `${criminalPct}%` }}
            />
          </div>
          <p className="text-sm font-medium text-zinc-800">
            {state.criminalReputation.toLocaleString("pt-PT")} pts
          </p>
        </div>
      </div>

      <p className="text-xs text-zinc-500">
        Influência política: {state.influenceBalance ?? 0} /{" "}
        {state.influenceCap} · Moralidade da cidade {state.cityMorality.toFixed(0)}
      </p>

      {state.heldOffices.length > 0 ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
          <p className="text-sm font-semibold text-emerald-900">Os teus cargos</p>
          {state.heldOffices.map((office) => (
            <p key={office.id} className="mt-1 text-sm text-emerald-800">
              {office.office_name} — {formatTermRemaining(office.term_ends_at)}
            </p>
          ))}
        </div>
      ) : null}

      <div className="grid gap-3">
        <h3 className="text-sm font-semibold text-zinc-800">
          Cargos da junta ({state.juntaOffices.length})
        </h3>
        {state.juntaOffices.length > 0 ? (
          state.juntaOffices.map((office) => (
            <div
              key={office.id}
              className="rounded-xl border border-zinc-200 bg-white px-4 py-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-zinc-900">
                    {office.office_name}
                    {office.is_self ? (
                      <span className="ml-2 text-xs text-emerald-600">(tu)</span>
                    ) : null}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {office.player_name} ·{" "}
                    {officePerkSummary(office.office_type_code)}
                  </p>
                </div>
                <span className="text-xs text-zinc-500">
                  {formatTermRemaining(office.term_ends_at)}
                </span>
              </div>
            </div>
          ))
        ) : (
          <p className="text-sm text-zinc-500">
            Nenhum cargo ocupado — participa na eleição activa para conquistar
            mandato.
          </p>
        )}
      </div>

      <div className="grid gap-2 border-t border-zinc-100 pt-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
          Membros da junta ({state.juntaMembers.length})
        </h3>
        {state.juntaMembers.length > 0 ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {state.juntaMembers.map((member) => (
              <li
                key={member.id}
                className={`rounded-lg border px-3 py-2 text-sm ${
                  member.is_self
                    ? "border-violet-200 bg-violet-50"
                    : "border-zinc-100 bg-zinc-50/80"
                }`}
              >
                <p className="font-semibold text-zinc-900">
                  {member.display_name}
                  {member.is_self ? " (tu)" : ""}
                </p>
                <p className="text-xs capitalize text-zinc-500">
                  {member.archetype} · lei {member.legal_reputation} · crime{" "}
                  {member.criminal_reputation}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-500">
            Ainda não pertences a uma junta. A cidade precisa de fundir bairros
            maduros.
          </p>
        )}
      </div>
    </section>
  );
}
