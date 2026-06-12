"use client";

import { useActionState } from "react";

import {
  submitCollectIncome,
  submitPurchaseBusiness,
  type EconomyActionState,
} from "@/app/actions/economy";
import {
  computeHourlyYield,
  scaleLabel,
  type BusinessTypeRow,
} from "@/lib/game/economy";
import type { PlayerEconomyState } from "@/lib/game/economy-db";

type EconomyCardProps = {
  state: PlayerEconomyState;
};

const initialState: EconomyActionState = { status: null, message: null };

const alignmentBadge = (alignment: BusinessTypeRow["alignment"]) => {
  if (alignment === "law") return "Lei";
  if (alignment === "underworld") return "Submundo";
  return "Neutro";
};

export function EconomyCard({ state }: EconomyCardProps) {
  const [purchaseState, purchaseAction, purchasePending] = useActionState(
    submitPurchaseBusiness,
    initialState,
  );
  const [collectState, collectAction, collectPending] = useActionState(
    submitCollectIncome,
    initialState,
  );

  const owned = state.ownedBusiness;
  const hourlyYield = owned
    ? computeHourlyYield(
        owned.businessType,
        state.city.economy_index,
        state.city.morality,
      )
    : 0;

  return (
    <section
      id="economia"
      className="grid gap-4 rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 via-white to-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-sky-600">
            Economia
          </p>
          <h2 className="text-2xl font-semibold text-zinc-900">
            {state.city.name}
          </h2>
          <p className="text-sm text-zinc-600">
            Índice {state.city.economy_index.toFixed(0)} · Impostos{" "}
            {(state.taxRate * 100).toFixed(0)}% · Moralidade{" "}
            {state.city.morality.toFixed(0)}
          </p>
        </div>
        <div className="rounded-xl border border-sky-100 bg-white/80 px-4 py-3 text-right text-sm">
          <p className="text-xs text-zinc-500">Créditos</p>
          <p className="text-lg font-semibold text-sky-800">
            {Math.floor(state.wealth)}
          </p>
        </div>
      </div>

      {owned ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-4">
          <p className="font-semibold text-zinc-900">
            {owned.businessType.name}
          </p>
          <p className="mt-1 text-xs text-zinc-600">
            {scaleLabel(owned.businessType.scale)} ·{" "}
            {alignmentBadge(owned.businessType.alignment)} · ~
            {hourlyYield.toFixed(0)} cr/h (líquido estimado)
          </p>
          <p className="mt-2 text-sm font-medium text-emerald-800">
            Pendente: {state.pendingIncome.toFixed(0)} créditos
          </p>
          {owned.businessType.risk_pct > 0 ? (
            <p className="text-xs text-amber-700">
              Risco de apreensão: {owned.businessType.risk_pct}%
            </p>
          ) : null}
          <form action={collectAction} className="mt-3">
            <button
              type="submit"
              disabled={collectPending || state.pendingIncome <= 0}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {collectPending ? "A recolher…" : "Recolher rendimento"}
            </button>
          </form>
        </div>
      ) : (
        <div className="grid gap-3">
          <h3 className="text-sm font-semibold text-zinc-800">
            Abrir negócio ({state.availableBusinesses.length} disponíveis)
          </h3>
          {state.availableBusinesses.map((business) => (
            <form
              key={business.id}
              action={purchaseAction}
              className="grid gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3"
            >
              <input
                type="hidden"
                name="businessTypeId"
                value={business.id}
              />
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-zinc-900">{business.name}</p>
                  <p className="text-xs text-zinc-500">{business.description}</p>
                </div>
                <span className="text-xs font-medium text-zinc-600">
                  {scaleLabel(business.scale)}
                </span>
              </div>
              <p className="text-xs text-zinc-600">
                Custo {business.setup_cost} cr · ~{business.hourly_profit} cr/h
                base · {alignmentBadge(business.alignment)}
                {business.risk_pct > 0
                  ? ` · risco ${business.risk_pct}%`
                  : ""}
              </p>
              <button
                type="submit"
                disabled={
                  purchasePending || state.wealth < business.setup_cost
                }
                className="w-fit rounded-lg bg-sky-600 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                {purchasePending ? "A processar…" : "Investir"}
              </button>
            </form>
          ))}
        </div>
      )}

      {state.activeEvents.length > 0 ? (
        <div className="grid gap-2 border-t border-zinc-100 pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Eventos activos
          </h3>
          {state.activeEvents.map((event) => (
            <div
              key={event.id}
              className="rounded-lg border border-zinc-100 bg-white px-3 py-2 text-xs text-zinc-600"
            >
              <p className="font-semibold text-zinc-800">{event.title}</p>
              <p>{event.description}</p>
              <p className="mt-1">
                Moralidade {event.morality_impact >= 0 ? "+" : ""}
                {event.morality_impact} · Economia{" "}
                {event.economy_impact >= 0 ? "+" : ""}
                {event.economy_impact}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {purchaseState.message ? (
        <p
          className={`text-sm ${
            purchaseState.status === "error"
              ? "text-rose-700"
              : "text-emerald-700"
          }`}
        >
          {purchaseState.message}
        </p>
      ) : null}
      {collectState.message ? (
        <p
          className={`text-sm ${
            collectState.status === "error"
              ? "text-rose-700"
              : "text-emerald-700"
          }`}
        >
          {collectState.message}
        </p>
      ) : null}
    </section>
  );
}
