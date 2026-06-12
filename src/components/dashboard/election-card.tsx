"use client";

import { useActionState } from "react";

import { submitElectionSupport, type ElectionActionState } from "@/app/actions/elections";
import {
  computeCandidateScore,
  isLateElectionPhase,
  MAX_INFLUENCE_PER_ELECTION,
  MIN_INVESTMENT,
  type ElectionCandidateRow,
  type ElectionRow,
  type PlayerInfluenceRow,
} from "@/lib/game/elections";

type ElectionCardProps = {
  election: ElectionRow;
  candidates: ElectionCandidateRow[];
  playerInfluence: PlayerInfluenceRow | null;
  selectedCandidateId: string | null;
  currentInvestment: number | null;
};

const initialState: ElectionActionState = { status: null, message: null };

export function ElectionCard({
  election,
  candidates,
  playerInfluence,
  selectedCandidateId,
  currentInvestment,
}: ElectionCardProps) {
  const [state, formAction, pending] = useActionState(
    submitElectionSupport,
    initialState,
  );

  const latePhase = isLateElectionPhase(election.closes_at, election.locks_at);
  const closesAt = new Date(election.closes_at);
  const hoursLeft = Math.max(
    0,
    Math.ceil((closesAt.getTime() - Date.now()) / (60 * 60 * 1000)),
  );

  return (
    <section className="grid gap-4 rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-violet-600">
            Eleição ativa
          </p>
          <h2 className="text-2xl font-semibold text-zinc-900">
            {election.office_name ?? election.office_type_code}
          </h2>
          <p className="text-sm text-zinc-600">
            Voto grátis + influência + investimento opcional
          </p>
        </div>
        <div className="rounded-xl border border-violet-100 bg-white/80 px-4 py-3 text-right">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            {latePhase ? "Hora decisiva ×2" : "Campanha"}
          </p>
          <p className="mt-1 text-sm font-semibold text-violet-800">
            {hoursLeft}h restantes
          </p>
          <p className="text-xs text-zinc-500">
            Influência: {playerInfluence?.balance ?? 0}
          </p>
        </div>
      </div>

      <form action={formAction} className="grid gap-4">
        <input type="hidden" name="electionId" value={election.id} />

        <div className="grid gap-2">
          {candidates.map((candidate) => {
            const score = computeCandidateScore({
              votePoints: candidate.vote_points,
              influencePoints: candidate.influence_points,
              investmentPool: Number(candidate.investment_pool),
              isOutsider: candidate.is_outsider,
            });

            return (
              <label
                key={candidate.id}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-zinc-200 bg-white px-4 py-3 hover:border-violet-300"
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="candidateId"
                    value={candidate.id}
                    defaultChecked={selectedCandidateId === candidate.id}
                    required
                  />
                  <div>
                    <p className="font-semibold text-zinc-900">
                      {candidate.display_name}
                    </p>
                    <p className="text-xs text-zinc-500">
                      Votos {candidate.vote_points} · Influência{" "}
                      {candidate.influence_points} · Pool{" "}
                      {Number(candidate.investment_pool).toFixed(0)} cr
                    </p>
                  </div>
                </div>
                <span className="text-sm font-semibold text-violet-700">
                  {score} pts
                </span>
              </label>
            );
          })}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm text-zinc-700">
            Influência (0–{MAX_INFLUENCE_PER_ELECTION})
            <input
              type="number"
              name="influenceSpend"
              min={0}
              max={MAX_INFLUENCE_PER_ELECTION}
              defaultValue={0}
              className="rounded-lg border border-zinc-200 px-3 py-2"
            />
          </label>
          <label className="grid gap-1 text-sm text-zinc-700">
            Investir créditos ({MIN_INVESTMENT}+)
            <input
              type="number"
              name="investmentAmount"
              min={0}
              step={50}
              defaultValue={currentInvestment ?? 0}
              className="rounded-lg border border-zinc-200 px-3 py-2"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
        >
          {pending ? "A registar..." : "Votar / Apoiar"}
        </button>

        {state.message ? (
          <p
            className={`text-sm ${
              state.status === "error" ? "text-rose-700" : "text-emerald-700"
            }`}
          >
            {state.message}
          </p>
        ) : null}
      </form>
    </section>
  );
}
