"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import {
  performRestAction,
  performTestAction,
} from "@/app/actions/player";
import {
  isTimestampActive,
  REST_OPTIONS,
  type RestKind,
} from "@/lib/game/rest-system";

type PlayerStatusActionsProps = {
  wealth: number;
  addiction: number;
  pressure: number;
  cityMorality: number;
  restLockedUntil: string | null;
  restCooldownUntil: string | null;
};

const SubmitButton = ({
  label,
  disabled,
}: {
  label: string;
  disabled?: boolean;
}) => {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="inline-flex h-11 items-center justify-center rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "A processar..." : label}
    </button>
  );
};

const Message = ({
  status,
  message,
}: {
  status: string | null;
  message: string | null;
}) => {
  if (!status || !message) return null;

  const isError = status === "error";
  const border = isError
    ? "border-rose-200 bg-rose-50 text-rose-700"
    : "border-emerald-200 bg-emerald-50 text-emerald-700";

  return (
    <p className={`rounded-lg border px-3 py-2 text-sm ${border}`}>
      {message}
    </p>
  );
};

const formatUntil = (until: string) =>
  new Intl.DateTimeFormat("pt-PT", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(until));

export function PlayerStatusActions({
  wealth,
  addiction,
  pressure,
  cityMorality,
  restLockedUntil,
  restCooldownUntil,
}: PlayerStatusActionsProps) {
  const initialActionState = { status: null, message: null } as const;
  const [actionState, actionFormAction] = useActionState(
    performTestAction,
    initialActionState,
  );
  const [restState, restFormAction] = useActionState(
    performRestAction,
    initialActionState,
  );

  const isRestLocked = isTimestampActive(restLockedUntil);
  const isCooldownActive = isTimestampActive(restCooldownUntil);

  const canAfford = (cost: number) => wealth >= cost;

  const restDisabledReason = (kind: RestKind) => {
    const config = REST_OPTIONS[kind];
    if (isRestLocked) return "A descansar";
    if (config.appliesCooldown && isCooldownActive) return "Em cooldown";
    if (!canAfford(config.cost)) return "Sem créditos";
    return null;
  };

  return (
    <div className="grid gap-4">
      <form
        action={actionFormAction}
        className="grid gap-3 rounded-xl border border-zinc-200 bg-white/80 p-4 shadow-sm"
      >
        <div>
          <h3 className="text-sm font-semibold text-zinc-900">Ação de teste</h3>
          <p className="text-xs text-zinc-500">
            Consome 10 energia e aumenta 5 pontos de pressão. Bloqueada enquanto
            descansas em casa.
          </p>
        </div>
        <SubmitButton label="Executar ação" disabled={isRestLocked} />
        <Message status={actionState.status} message={actionState.message} />
      </form>

      <div className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50/80 p-4">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900">
            Recuperação ativa
          </h3>
          <p className="text-xs text-zinc-500">
            A energia regenera 10 pts/hora automaticamente. O descanso ativo
            custa tempo, créditos ou saúde futura.
          </p>
          <p className="mt-2 text-xs text-zinc-600">
            Créditos: <strong>{Math.floor(wealth)}</strong> · Dependência:{" "}
            <strong>{Math.round(addiction)}%</strong>
            {cityMorality < 40 ? (
              <span className="text-amber-700">
                {" "}
                · Cidade perigosa (risco de assalto ao dormir)
              </span>
            ) : null}
          </p>
          {isRestLocked && restLockedUntil ? (
            <p className="mt-1 text-xs font-medium text-amber-700">
              A descansar até {formatUntil(restLockedUntil)}
            </p>
          ) : null}
          {!isRestLocked && isCooldownActive && restCooldownUntil ? (
            <p className="mt-1 text-xs text-zinc-500">
              Próximo descanso ativo às {formatUntil(restCooldownUntil)}
            </p>
          ) : null}
          {pressure > 70 ? (
            <p className="mt-1 text-xs text-rose-600">
              Pressão alta: dormir em casa rende metade do efeito (insónia).
            </p>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {(Object.keys(REST_OPTIONS) as RestKind[]).map((kind) => {
            const config = REST_OPTIONS[kind];
            const disabledReason = restDisabledReason(kind);
            const disabled = Boolean(disabledReason);

            return (
              <form
                key={kind}
                action={restFormAction}
                className="grid gap-2 rounded-xl border border-zinc-200 bg-white p-3 shadow-sm"
              >
                <input type="hidden" name="restKind" value={kind} />
                <div>
                  <h4 className="text-sm font-semibold text-zinc-900">
                    {config.label}
                  </h4>
                  <p className="text-xs text-zinc-500">{config.description}</p>
                  <p className="mt-1 text-xs font-medium text-zinc-700">
                    {config.cost > 0
                      ? `Custo: ${config.cost} créditos`
                      : "Custo: bloqueio 30 min"}
                  </p>
                </div>
                <SubmitButton
                  label={disabledReason ?? config.label}
                  disabled={disabled}
                />
              </form>
            );
          })}
        </div>

        <Message status={restState.status} message={restState.message} />
      </div>
    </div>
  );
}
