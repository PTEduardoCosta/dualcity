"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { completeOnboarding } from "@/app/actions/player";

const TOTAL_POINTS = 10;
const ATTRIBUTE_MAX = 10;

const NATIONALITIES = [
  "Portugal",
  "Brasil",
  "Espanha",
  "França",
  "Reino Unido",
  "Alemanha",
  "Itália",
  "Polónia",
  "Estados Unidos",
  "Canadá",
] as const;

type AttributeKey = "intelligence" | "strength" | "charisma";

type AttributeState = Record<AttributeKey, number>;

type Props = {
  defaultName: string;
  defaultNationality: string;
  defaultAttributes: AttributeState;
  defaultCityId: string | null;
  availableCities: { id: string; name: string; level: number; morality: number }[];
};

const archetypeLabel: Record<string, string> = {
  monster: "Monstro",
  sub_monster: "Sub-monstro",
  dual: "Dual",
  chameleon: "Camaleão",
};

const describeArchetype = (archetype: string) => {
  switch (archetype) {
    case "monster":
      return "Especialista extremo: poder máximo num único atributo.";
    case "sub_monster":
      return "Especialista flexível: foco principal com apoio secundário.";
    case "dual":
      return "Perfil híbrido: dois atributos fortes, um sacrificado.";
    default:
      return "Equilibrado: adaptação e consistência a longo prazo.";
  }
};

const determineArchetype = (attributes: AttributeState) => {
  const values = Object.values(attributes).sort((a, b) => b - a);
  const [highest, middle, lowest] = values;

  if (highest >= 9 && middle <= 1 && lowest <= 1) {
    return "monster";
  }

  if (highest >= 7 && lowest <= 2) {
    return "sub_monster";
  }

  if (lowest <= 1) {
    return "dual";
  }

  return "chameleon";
};

export function CharacterOnboardingForm({
  defaultName,
  defaultNationality,
  defaultAttributes,
  defaultCityId,
  availableCities,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [displayName, setDisplayName] = useState(defaultName);
  const initialNationality =
    NATIONALITIES.find((country) => country === defaultNationality) ??
    NATIONALITIES[0];
  const [nationality, setNationality] = useState<string>(initialNationality);
  const [cityId, setCityId] = useState<string>(
    defaultCityId ?? (availableCities[0]?.id ?? ""),
  );
  const [attributes, setAttributes] =
    useState<AttributeState>(defaultAttributes);
  const [error, setError] = useState<string | null>(null);

  const totalAllocated = useMemo(
    () =>
      Object.values(attributes).reduce(
        (sum: number, value: number) => sum + value,
        0,
      ),
    [attributes],
  );

  const remainingPoints = TOTAL_POINTS - totalAllocated;

  const archetype = useMemo(
    () => determineArchetype(attributes),
    [attributes],
  );

  const handleAttributeChange = (key: AttributeKey, rawValue: number) => {
    const sanitized = Math.max(0, Math.min(ATTRIBUTE_MAX, Number(rawValue)));

    setAttributes((current) => {
      const next = { ...current, [key]: sanitized };
      const sum = Object.values(next).reduce((acc, val) => acc + val, 0);

      if (sum <= TOTAL_POINTS) {
        return next;
      }

      let excess = sum - TOTAL_POINTS;
      const adjusted: AttributeState = { ...next };
      const otherKeys = (Object.keys(adjusted) as AttributeKey[]).filter(
        (attr) => attr !== key,
      );

      while (excess > 0) {
        const richest = otherKeys
          .slice()
          .sort((a, b) => adjusted[b] - adjusted[a])
          .find((attr) => adjusted[attr] > 0);

        if (!richest) {
          adjusted[key] = Math.max(0, adjusted[key] - excess);
          excess = 0;
          break;
        }

        const deduction = Math.min(excess, adjusted[richest]);
        adjusted[richest] -= deduction;
        excess -= deduction;
      }

      return adjusted;
    });
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (remainingPoints !== 0) {
      setError("Distribui exatamente 10 pontos antes de continuar.");
      return;
    }

    if (displayName.trim().length < 3) {
      setError("O nome da personagem deve ter pelo menos 3 caracteres.");
      return;
    }

    startTransition(async () => {
      const result = await completeOnboarding({
        displayName,
        nationality,
        intelligence: attributes.intelligence,
        strength: attributes.strength,
        charisma: attributes.charisma,
          cityId,
      });

      if (result.error) {
        setError(result.error);
        return;
      }

      router.replace("/");
      router.refresh();
    });
  };

  const radarPoints = useMemo(() => {
    const orderedKeys: AttributeKey[] = ["intelligence", "strength", "charisma"];
    const center = 50;
    const radius = 40;
    const scale = ATTRIBUTE_MAX/1.7;

    const getPoint = (index: number, value: number) => {
      const angle = (Math.PI * 2 * index) / orderedKeys.length - Math.PI / 2;
      const normalized = (value / scale) * radius;
      return [
        center + normalized * Math.cos(angle),
        center + normalized * Math.sin(angle),
      ];
    };

    return orderedKeys
      .map((key, index) => {
        const [x, y] = getPoint(index, attributes[key]);
        return `${x},${y}`;
      })
      .join(" ");
  }, [attributes]);

  return (
    <form
      onSubmit={handleSubmit}
      className="grid gap-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm"
    >
      <div className="grid gap-4">
        <label className="grid gap-2 text-sm text-zinc-600">
          <span className="font-medium text-zinc-500">Nome da personagem</span>
          <input
            type="text"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="Ex.: Sofia Moretti, Ivan Petrov..."
            maxLength={50}
            required
            className="h-11 rounded-xl border border-zinc-200 px-3 text-sm text-zinc-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
          />
        </label>

        <label className="grid gap-2 text-sm text-zinc-600">
          <span className="font-medium text-zinc-500">Nacionalidade</span>
          <select
            value={nationality}
            onChange={(event) => setNationality(event.target.value)}
            required
            className="h-11 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
          >
            {NATIONALITIES.map((country) => (
              <option key={country} value={country}>
                {country}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-2 text-sm text-zinc-600">
        <span className="font-medium text-zinc-500">Cidade inicial</span>
        <select
          value={cityId}
          onChange={(event) => setCityId(event.target.value)}
          required
          className="h-11 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
        >
          {availableCities.map((city) => (
            <option key={city.id} value={city.id}>
              {city.name} · Nível {city.level} · Moralidade {city.morality.toFixed(0)}
            </option>
          ))}
        </select>
        <p className="text-xs text-zinc-500">
          A tua progressão inicial ficará vinculada a esta cidade.
        </p>
      </div>

      <section className="grid gap-4">
        <header>
          <h2 className="text-lg font-semibold text-zinc-900">
            Distribuição de atributos ({remainingPoints} pts restantes)
          </h2>
          <p className="text-sm text-zinc-500">
            Cada atributo influencia as missões e a resistência ao stress.
          </p>
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_220px]">
          <div className="grid gap-3">
            {(
              [
                ["intelligence", "Inteligência"],
                ["strength", "Força"],
                ["charisma", "Carisma"],
              ] satisfies [AttributeKey, string][]
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-zinc-700">
                    {label}
                  </span>
                  <span className="text-sm font-semibold text-emerald-600">
                    {attributes[key]}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={ATTRIBUTE_MAX}
                  step={1}
                  value={attributes[key]}
                  onChange={(event) =>
                    handleAttributeChange(key, event.target.valueAsNumber)
                  }
                  className="h-2 w-full cursor-pointer appearance-none rounded-full bg-zinc-200 accent-emerald-500"
                />
              </label>
            ))}
          </div>

          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4">
            <span className="text-sm font-semibold uppercase tracking-[0.2em] text-zinc-500">
              Perfil Visual
            </span>
            <svg viewBox="0 0 100 100" className="h-40 w-40 text-emerald-500">
              <circle
                cx="50"
                cy="50"
                r="42"
                className="fill-none stroke-zinc-300"
                strokeWidth={1}
              />
              {[1.0, 0.75, 0.5, 0.25].map((ratio) => (
                <circle
                  key={ratio}
                  cx="50"
                  cy="50"
                  r={42 * ratio}
                  className="fill-none stroke-zinc-200"
                  strokeWidth={0.5}
                />
              ))}
              <polygon
                points={radarPoints}
                className="fill-emerald-500/10 stroke-emerald-500"
                strokeWidth={2}
                strokeLinejoin="round"
              />
              <g className="fill-emerald-500">
                {(
                  [
                    ["Int", 0],
                    ["For", 1],
                    ["Car", 2],
                  ] satisfies [string, number][]
                ).map(([short, index]) => {
                  const angle =
                    (Math.PI * 2 * index) / 3 - Math.PI / 2;
                  const radius = 48;
                  const labelRadius = 55;
                  const pointX = 50 + radius * Math.cos(angle);
                  const pointY = 50 + radius * Math.sin(angle);
                  const labelX = 50 + labelRadius * Math.cos(angle);
                  const labelY = 52 + labelRadius * Math.sin(angle);

                  return (
                    <g key={short}>
                      <circle cx={pointX} cy={pointY} r={2} />
                      <text
                        x={labelX}
                        y={labelY}
                        textAnchor="middle"
                        className="fill-zinc-500 text-[9px]"
                      >
                        {short}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
        </div>
      </section>

      <section className="grid gap-3 rounded-xl border border-emerald-100 bg-emerald-50 p-4">
        <h3 className="text-sm font-semibold text-emerald-700">
          Perfil preliminar: {archetypeLabel[archetype]}
        </h3>
        <p className="text-sm text-emerald-700">{describeArchetype(archetype)}</p>
        <p className="text-xs text-emerald-600">
          A classificação final é calculada automaticamente com base na
          distribuição de pontos.
        </p>
      </section>

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex h-11 items-center justify-center rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "A guardar..." : "Entrar na cidade"}
      </button>
    </form>
  );
}

