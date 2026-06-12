import { PlayerStatusActions } from "@/components/dashboard/player-status-actions";

type PlayerStatusCardProps = {
  energy: number;
  pressure: number;
  wealth: number;
  addiction: number;
  cityMorality: number;
  restLockedUntil: string | null;
  restCooldownUntil: string | null;
  energyUpdatedAt: Date;
  pressureUpdatedAt: Date;
};

const formatTime = (date: Date) =>
  new Intl.DateTimeFormat("pt-PT", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);

const StatBar = ({
  label,
  value,
  max,
  color,
  subtitle,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
  subtitle?: string;
}) => {
  const percent = Math.round((value / max) * 100);

  return (
    <div className="grid gap-2 rounded-xl border border-zinc-200 bg-white/70 p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-zinc-700">{label}</span>
        <span className="text-sm font-semibold text-zinc-900">
          {Math.round(value)} / {max}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
        <div
          className={`h-full transition-all duration-500 ${color}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {subtitle ? (
        <span className="text-xs text-zinc-500">{subtitle}</span>
      ) : null}
    </div>
  );
};

export function PlayerStatusCard({
  energy,
  pressure,
  wealth,
  addiction,
  cityMorality,
  restLockedUntil,
  restCooldownUntil,
  energyUpdatedAt,
  pressureUpdatedAt,
}: PlayerStatusCardProps) {
  return (
    <section className="grid gap-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
      <header className="space-y-1">
        <h2 className="text-xl font-semibold text-zinc-900">
          Estado atual do cidadão
        </h2>
        <p className="text-sm text-zinc-500">
          Energia regenera 10 pts/hora. Pressão desce 5 pts/hora. Descanso ativo
          acelera a recuperação, mas tem custo e risco.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatBar
          label="Energia"
          value={energy}
          max={100}
          color="bg-emerald-500"
          subtitle={`Atualizado às ${formatTime(energyUpdatedAt)}`}
        />
        <StatBar
          label="Pressão"
          value={pressure}
          max={100}
          color="bg-rose-500"
          subtitle={`Atualizado às ${formatTime(pressureUpdatedAt)}`}
        />
        <StatBar
          label="Créditos"
          value={wealth}
          max={Math.max(1000, wealth)}
          color="bg-sky-500"
          subtitle="Usados em descanso pago e futuros negócios"
        />
        <StatBar
          label="Dependência"
          value={addiction}
          max={100}
          color="bg-amber-500"
          subtitle="Sobe com bares e estimulantes"
        />
      </div>

      <PlayerStatusActions
        wealth={wealth}
        addiction={addiction}
        pressure={pressure}
        cityMorality={cityMorality}
        restLockedUntil={restLockedUntil}
        restCooldownUntil={restCooldownUntil}
      />
    </section>
  );
}
