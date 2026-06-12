import { clamp, round2 } from "@/lib/game/math";

export type RestKind = "home" | "bar" | "stimulant";

export const STARTING_WEALTH = 500;
export const REST_COOLDOWN_MS = 60 * 60 * 1000;
export const HOME_REST_LOCK_MS = 30 * 60 * 1000;
export const INSOMNIA_PRESSURE_THRESHOLD = 70;
export const DANGEROUS_CITY_MORALITY = 40;
export const ROBBERY_RISK_CHANCE = 0.15;
export const ROBBERY_PRESSURE_GAIN = 8;

type RestConfig = {
  label: string;
  cost: number;
  lockMs: number;
  pressureDelta: number;
  energyDelta: number;
  addictionDelta: number;
  appliesCooldown: boolean;
  description: string;
};

export const REST_OPTIONS: Record<RestKind, RestConfig> = {
  home: {
    label: "Dormir em casa",
    cost: 0,
    lockMs: HOME_REST_LOCK_MS,
    pressureDelta: -10,
    energyDelta: 0,
    addictionDelta: 0,
    appliesCooldown: true,
    description:
      "Grátis, mas bloqueia ações 30 min. Reduz pressão; em cidades perigosas há risco de assalto.",
  },
  bar: {
    label: "Bar / clube",
    cost: 150,
    lockMs: 0,
    pressureDelta: -20,
    energyDelta: 3,
    addictionDelta: 2,
    appliesCooldown: true,
    description:
      "Custa 150 créditos. Alivia pressão rapidamente, mas aumenta dependência.",
  },
  stimulant: {
    label: "Estimulante",
    cost: 80,
    lockMs: 0,
    pressureDelta: 12,
    energyDelta: 15,
    addictionDelta: 3,
    appliesCooldown: false,
    description:
      "Custa 80 créditos. Energia imediata com custo em pressão e dependência.",
  },
};

export const isTimestampActive = (
  until: string | null | undefined,
  now = new Date(),
) => {
  if (!until) return false;
  return new Date(until).getTime() > now.getTime();
};

type ResolveRestInput = {
  kind: RestKind;
  energy: number;
  pressure: number;
  wealth: number;
  addiction: number;
  cityMorality: number;
  restCooldownUntil: string | null;
  restLockedUntil: string | null;
  now?: Date;
  roll?: number;
};

export type RestOutcome =
  | {
      ok: true;
      energy: number;
      pressure: number;
      wealth: number;
      addiction: number;
      restLockedUntil: string | null;
      restCooldownUntil: string | null;
      message: string;
    }
  | { ok: false; message: string };

export const resolveRestOutcome = ({
  kind,
  energy,
  pressure,
  wealth,
  addiction,
  cityMorality,
  restCooldownUntil,
  restLockedUntil,
  now = new Date(),
  roll = Math.random(),
}: ResolveRestInput): RestOutcome => {
  const config = REST_OPTIONS[kind];

  if (isTimestampActive(restLockedUntil, now)) {
    return {
      ok: false,
      message: "Estás a descansar. Não podes agir até o descanso terminar.",
    };
  }

  if (config.appliesCooldown && isTimestampActive(restCooldownUntil, now)) {
    return {
      ok: false,
      message: "Precisas de esperar antes de voltar a descansar ativamente.",
    };
  }

  if (wealth < config.cost) {
    return {
      ok: false,
      message: `Créditos insuficientes (necessário ${config.cost}, tens ${Math.floor(wealth)}).`,
    };
  }

  let pressureDelta = config.pressureDelta;
  let message = "";

  if (kind === "home" && pressure > INSOMNIA_PRESSURE_THRESHOLD) {
    pressureDelta = pressureDelta / 2;
    message = "Insónia: o descanso rendeu metade.";
  }

  let energyNext = clamp(energy + config.energyDelta, 0, 100);
  let pressureNext = clamp(pressure + pressureDelta, 0, 100);
  const wealthNext = round2(wealth - config.cost);
  const addictionNext = clamp(addiction + config.addictionDelta, 0, 100);

  if (kind === "home" && cityMorality < DANGEROUS_CITY_MORALITY && roll < ROBBERY_RISK_CHANCE) {
    pressureNext = clamp(pressureNext + ROBBERY_PRESSURE_GAIN, 0, 100);
    message = message
      ? `${message} Assalto durante o sono: +${ROBBERY_PRESSURE_GAIN} pressão.`
      : `Assalto durante o sono: +${ROBBERY_PRESSURE_GAIN} pressão.`;
  } else if (!message) {
    if (kind === "home") {
      message = `Descansaste em casa: ${pressureDelta} pressão. Ações bloqueadas 30 min.`;
    } else if (kind === "bar") {
      message = `Noite no clube: ${config.pressureDelta} pressão, +${config.energyDelta} energia, -${config.cost} créditos.`;
    } else {
      message = `Estimulante: +${config.energyDelta} energia, +${config.pressureDelta} pressão, -${config.cost} créditos.`;
    }
  }

  const restLockedUntilNext =
    config.lockMs > 0
      ? new Date(now.getTime() + config.lockMs).toISOString()
      : restLockedUntil;

  const restCooldownUntilNext = config.appliesCooldown
    ? new Date(now.getTime() + REST_COOLDOWN_MS).toISOString()
    : restCooldownUntil;

  return {
    ok: true,
    energy: round2(energyNext),
    pressure: round2(pressureNext),
    wealth: wealthNext,
    addiction: round2(addictionNext),
    restLockedUntil: restLockedUntilNext,
    restCooldownUntil: restCooldownUntilNext,
    message,
  };
};
