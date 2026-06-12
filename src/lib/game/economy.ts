import { clamp, round2 } from "@/lib/game/math";

export type BusinessScale = "small" | "medium" | "large";
export type BusinessAlignment = "law" | "underworld" | "neutral";

export type BusinessTypeRow = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  alignment: BusinessAlignment;
  scale: BusinessScale;
  setup_cost: number;
  hourly_profit: number;
  risk_pct: number;
  min_city_level: number;
};

export type PlayerBusinessRow = {
  id: string;
  player_id: string;
  business_type_id: string;
  city_id: string;
  acquired_at: string;
  last_collected_at: string;
  status: "active" | "seized";
};

export type CityEventRow = {
  id: string;
  city_id: string | null;
  scope: string;
  title: string;
  description: string | null;
  morality_impact: number;
  economy_impact: number;
  starts_at: string;
  ends_at: string | null;
};

export const BASE_TAX_RATE = 0.1;
export const MAX_CORRUPTION_TAX = 0.1;
export const DANGEROUS_MORALITY_THRESHOLD = 40;
export const STABLE_MORALITY_THRESHOLD = 70;

export const scaleLabel = (scale: BusinessScale) => {
  if (scale === "small") return "Pequeno";
  if (scale === "medium") return "Médio";
  return "Grande";
};

export const computeTaxRate = (cityMorality: number) => {
  if (cityMorality >= STABLE_MORALITY_THRESHOLD) {
    return BASE_TAX_RATE;
  }

  if (cityMorality <= DANGEROUS_MORALITY_THRESHOLD) {
    return BASE_TAX_RATE + MAX_CORRUPTION_TAX;
  }

  const factor =
    (STABLE_MORALITY_THRESHOLD - cityMorality) /
    (STABLE_MORALITY_THRESHOLD - DANGEROUS_MORALITY_THRESHOLD);

  return round2(BASE_TAX_RATE + MAX_CORRUPTION_TAX * clamp(factor, 0, 1));
};

export const computeEconomyMultiplier = (economyIndex: number) =>
  clamp(0.85 + economyIndex / 5000, 0.85, 1.35);

export const computeHourlyYield = (
  business: BusinessTypeRow,
  economyIndex: number,
  cityMorality: number,
) => {
  const moralityFactor =
    business.alignment === "law"
      ? clamp(0.9 + cityMorality / 200, 0.9, 1.2)
      : business.alignment === "underworld"
        ? clamp(1.1 - cityMorality / 250, 0.85, 1.25)
        : 1;

  return round2(
    business.hourly_profit *
      computeEconomyMultiplier(economyIndex) *
      moralityFactor,
  );
};

export const computePendingIncome = (
  business: BusinessTypeRow,
  lastCollectedAt: string,
  economyIndex: number,
  cityMorality: number,
  now = new Date(),
) => {
  const elapsedMs = Math.max(
    0,
    now.getTime() - new Date(lastCollectedAt).getTime(),
  );
  const hours = elapsedMs / 3_600_000;
  if (hours < 0.01) {
    return 0;
  }

  const gross = computeHourlyYield(business, economyIndex, cityMorality) * hours;
  const taxRate = computeTaxRate(cityMorality);
  return round2(gross * (1 - taxRate));
};

export type PurchaseEligibility =
  | { ok: true }
  | { ok: false; reason: string };

export const canPurchaseBusiness = (
  wealth: number,
  cityLevel: number,
  hasActiveBusiness: boolean,
  business: BusinessTypeRow,
): PurchaseEligibility => {
  if (hasActiveBusiness) {
    return { ok: false, reason: "Já tens um negócio activo." };
  }

  if (cityLevel < business.min_city_level) {
    return {
      ok: false,
      reason: `Requer cidade nível ${business.min_city_level}.`,
    };
  }

  if (wealth < business.setup_cost) {
    return {
      ok: false,
      reason: `Créditos insuficientes (necessário ${business.setup_cost}).`,
    };
  }

  return { ok: true };
};

export const filterAvailableBusinesses = (
  catalog: BusinessTypeRow[],
  cityLevel: number,
) => catalog.filter((business) => business.min_city_level <= cityLevel);

export const rollSeizure = (riskPct: number, roll = Math.random()) =>
  riskPct > 0 && roll < riskPct / 100;
