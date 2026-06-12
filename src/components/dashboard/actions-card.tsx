"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";

import { submitStartMission, type MissionActionState } from "@/app/actions/missions";
import {
  alignmentLabel,
  computeMissionDueAt,
  filterAvailableActions,
  formatRemainingTime,
  splitActionsByDuration,
  type ActionAlignment,
  type ActionLogWithType,
  type ActionTypeRow,
  type MissionFilterContext,
} from "@/lib/game/actions";

type ActionsCardProps = {
  available: ActionTypeRow[];
  catalog: ActionTypeRow[];
  activeLog: ActionLogWithType | null;
  recentLogs: ActionLogWithType[];
  player: {
    energy: number;
    pressure: number;
    wealth: number;
    legalReputation: number;
    criminalReputation: number;
    restLocked: boolean;
  };
  context: MissionFilterContext;
};

const initialState: MissionActionState = { status: null, message: null };

const ALIGNMENT_TABS: Array<{ id: ActionAlignment | "all"; label: string }> = [
  { id: "all", label: "Todas" },
  { id: "law", label: "Lei" },
  { id: "underworld", label: "Submundo" },
  { id: "neutral", label: "Neutro" },
];

const MissionRow = ({
  action,
  disabled,
  pending,
  formAction,
}: {
  action: ActionTypeRow;
  disabled: boolean;
  pending: boolean;
  formAction: (payload: FormData) => void;
}) => (
  <form
    action={formAction}
    className="grid gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3"
  >
    <input type="hidden" name="actionTypeId" value={action.id} />
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <p className="font-semibold text-zinc-900">{action.name}</p>
        <p className="text-xs text-zinc-500">{action.description}</p>
      </div>
      <span className="rounded-full bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-700">
        {alignmentLabel(action.alignment)}
      </span>
    </div>
    <div className="flex flex-wrap gap-3 text-xs text-zinc-600">
      <span>Energia {action.energy_cost}</span>
      <span>Risco {action.risk_level}/5</span>
      <span>
        Duração{" "}
        {action.duration_minutes <= 0
          ? "imediata"
          : `${action.duration_minutes} min`}
      </span>
      <span>
        Rep. {action.legal_rep_delta >= 0 ? "+" : ""}
        {action.legal_rep_delta} lei / {action.criminal_rep_delta >= 0 ? "+" : ""}
        {action.criminal_rep_delta} crime
      </span>
    </div>
    <button
      type="submit"
      disabled={disabled || pending}
      className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {pending ? "A iniciar…" : "Iniciar missão"}
    </button>
  </form>
);

export function ActionsCard({
  available,
  catalog,
  activeLog,
  recentLogs,
  player,
  context,
}: ActionsCardProps) {
  const [alignment, setAlignment] = useState<ActionAlignment | "all">("all");
  const [state, formAction, pending] = useActionState(
    submitStartMission,
    initialState,
  );

  const filtered = useMemo(
    () =>
      filterAvailableActions(catalog, {
        ...context,
        alignment,
      }),
    [catalog, context, alignment],
  );

  const { quick, operations } = useMemo(
    () => splitActionsByDuration(filtered),
    [filtered],
  );

  const blocked =
    player.restLocked || Boolean(activeLog) || player.energy <= 0;

  const dueAt = activeLog
    ? computeMissionDueAt(
        activeLog.executed_at,
        activeLog.actionType.duration_minutes,
      )
    : null;

  return (
    <section
      id="acoes"
      className="grid gap-4 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-600">
            Ações e missões
          </p>
          <h2 className="text-2xl font-semibold text-zinc-900">
            Ciclo diário da cidade
          </h2>
          <p className="text-sm text-zinc-600">
            Missões filtradas por nível da cidade (máx.{" "}
            {context.cityLevel}) e época activa
            {context.epochOrdinal ? ` (${context.epochOrdinal})` : ""}.
          </p>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-white/80 px-4 py-3 text-right text-xs text-zinc-600">
          <p>
            Energia <strong>{Math.round(player.energy)}</strong>
          </p>
          <p>
            Rep. lei <strong>{player.legalReputation}</strong> · crime{" "}
            <strong>{player.criminalReputation}</strong>
          </p>
        </div>
      </div>

      {activeLog && dueAt ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">{activeLog.actionType.name} em curso</p>
          <p className="text-xs">
            Termina em {formatRemainingTime(dueAt)} · atualiza a página para
            concluir automaticamente
          </p>
        </div>
      ) : null}

      {player.restLocked ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          Estás a descansar — missões bloqueadas até o descanso terminar.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {ALIGNMENT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setAlignment(tab.id)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              alignment === tab.id
                ? "bg-emerald-600 text-white"
                : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {quick.length > 0 ? (
        <div className="grid gap-3">
          <h3 className="text-sm font-semibold text-zinc-800">
            Rápidas ({quick.length})
          </h3>
          {quick.map((action) => (
            <MissionRow
              key={action.id}
              action={action}
              disabled={blocked || player.energy < action.energy_cost}
              pending={pending}
              formAction={formAction}
            />
          ))}
        </div>
      ) : null}

      {operations.length > 0 ? (
        <div className="grid gap-3">
          <h3 className="text-sm font-semibold text-zinc-800">
            Operações ({operations.length})
          </h3>
          {operations.map((action) => (
            <MissionRow
              key={action.id}
              action={action}
              disabled={blocked || player.energy < action.energy_cost}
              pending={pending}
              formAction={formAction}
            />
          ))}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <p className="text-sm text-zinc-500">
          Nenhuma missão disponível para este filtro. Avança na época ou sobe o
          nível da cidade.
        </p>
      ) : null}

      {state.message ? (
        <p
          className={`text-sm ${
            state.status === "error" ? "text-rose-700" : "text-emerald-700"
          }`}
        >
          {state.message}
        </p>
      ) : null}

      {recentLogs.length > 0 ? (
        <div className="grid gap-2 border-t border-zinc-100 pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Histórico recente
          </h3>
          {recentLogs.slice(0, 4).map((log) => (
            <p key={log.id} className="text-xs text-zinc-600">
              {log.actionType.name} —{" "}
              {log.status === "success" ? "sucesso" : "falhou"}
              {log.reward_credits > 0
                ? ` (+${Number(log.reward_credits).toFixed(0)} cr)`
                : ""}
            </p>
          ))}
        </div>
      ) : null}

      <p className="text-xs text-zinc-400">
        {available.length} missões desbloqueadas no catálogo de{" "}
        {catalog.length}.
      </p>
    </section>
  );
}
