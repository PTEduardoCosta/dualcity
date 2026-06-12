import Link from "next/link";
import { redirect } from "next/navigation";

import { signOut } from "@/app/actions/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PlayerStatusCard } from "@/components/dashboard/player-status-card";
import { DashboardSidebar } from "@/components/dashboard/sidebar";
import { ClusterStatusCard } from "@/components/dashboard/cluster-status-card";
import { ElectionCard } from "@/components/dashboard/election-card";
import { SocialCard } from "@/components/dashboard/social-card";
import { EconomyCard } from "@/components/dashboard/economy-card";
import { ActionsCard } from "@/components/dashboard/actions-card";
import { SeasonEpochBanner } from "@/components/dashboard/season-epoch-banner";
import { loadActiveElectionForPlayer } from "@/lib/game/elections-db";
import { loadPlayerMissionState } from "@/lib/game/actions-db";
import { loadPlayerEconomyState } from "@/lib/game/economy-db";
import type { PlayerEconomyState } from "@/lib/game/economy-db";
import { loadPlayerSocialState } from "@/lib/game/social-db";
import type { PlayerSocialState } from "@/lib/game/social";
import { ensurePlayerGovernance } from "@/lib/game/governance-db";
import type { ActiveElectionState } from "@/lib/game/elections-db";
import type { PlayerMissionState } from "@/lib/game/actions-db";
import type { PlayerGovernanceState } from "@/lib/game/governance";
import { DEFAULT_PLAYER_NAME } from "@/lib/game/player-defaults";
import type { EpochRow, SeasonRow } from "@/lib/game/season";
import { buildSeasonState } from "@/lib/game/season";
import { syncPlayerEnergyPressure } from "@/lib/game/player-status";

type CitySummary = {
  id: string;
  name: string;
  level: number;
  morality: number;
  population_active: number;
  economy_index: number;
};

type CityRef = {
  name: string;
  level: number;
  morality?: number;
};

type PlayerProfile = {
  id?: string;
  display_name: string;
  nationality: string | null;
  archetype: string | null;
  intelligence: number;
  strength: number;
  charisma: number;
  city_id?: string | null;
  cities?: CityRef | null;
  energy: number;
  pressure: number;
  wealth: number;
  addiction: number;
  rest_locked_until: string | null;
  rest_cooldown_until: string | null;
  energy_updated_at: string | null;
  pressure_updated_at: string | null;
  is_initialized: boolean;
};

type PlayerRow = Omit<PlayerProfile, "cities"> & {
  cities?: CityRef | CityRef[] | null;
};

const normalizePlayerRow = (row: PlayerRow): PlayerProfile => {
  const cities = row.cities;
  const city = Array.isArray(cities) ? (cities[0] ?? null) : (cities ?? null);

  return { ...row, cities: city };
};

export default async function Home() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAuthenticated = Boolean(user);

  let playerProfile: PlayerProfile | null = null;
  let governanceState: PlayerGovernanceState | null = null;
  let electionState: ActiveElectionState | null = null;
  let missionState: PlayerMissionState | null = null;
  let economyState: PlayerEconomyState | null = null;
  let socialState: PlayerSocialState | null = null;

  if (isAuthenticated && user) {
    const { data: player, error: playerError } = await supabase
      .from("players")
      .select(
        "id, display_name, nationality, archetype, intelligence, strength, charisma, is_initialized, city_id, cities(name, level, morality), energy, pressure, wealth, addiction, rest_locked_until, rest_cooldown_until, energy_updated_at, pressure_updated_at",
      )
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (playerError && playerError.code !== "PGRST116") {
      console.error("Erro ao carregar perfil:", playerError.message);
    }

    if (!player) {
      const { data: defaultCity } = await supabase
        .from("cities")
        .select("id")
        .order("level", { ascending: true })
        .limit(1)
        .maybeSingle();

      const { data: createdPlayer, error: createError } = await supabase
        .from("players")
        .insert({
          auth_user_id: user.id,
          display_name: DEFAULT_PLAYER_NAME,
          nationality: null,
          archetype: "chameleon",
          intelligence: 0,
          strength: 0,
          charisma: 0,
          city_id: defaultCity?.id ?? null,
          is_initialized: false,
        })
        .select(
          "id, display_name, nationality, archetype, intelligence, strength, charisma, is_initialized, city_id, cities(name, level, morality), energy, pressure, wealth, addiction, rest_locked_until, rest_cooldown_until, energy_updated_at, pressure_updated_at",
        )
        .single();

      if (createError) {
        console.error("Erro ao criar perfil:", createError.message);
      } else if (createdPlayer) {
        playerProfile = normalizePlayerRow(createdPlayer);
      }
    } else {
      playerProfile = normalizePlayerRow(player);
    }

    if (playerProfile && !playerProfile.is_initialized) {
      redirect("/onboarding");
    }

    if (!playerProfile) {
      console.warn(
        "Perfil de jogador não encontrado ou não pôde ser criado automaticamente.",
      );
    }

  }

  if (isAuthenticated && user && !playerProfile) {
    const { data: fallbackPlayer } = await supabase
      .from("players")
      .select(
        "id, display_name, nationality, archetype, intelligence, strength, charisma, is_initialized, city_id, cities(name, level, morality), energy, pressure, wealth, addiction, rest_locked_until, rest_cooldown_until, energy_updated_at, pressure_updated_at",
      )
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (fallbackPlayer) {
      playerProfile = normalizePlayerRow(fallbackPlayer);
      if (!playerProfile.is_initialized) {
        redirect("/onboarding");
      }
    }
  }

  if (isAuthenticated && user && playerProfile) {
    const synced = await syncPlayerEnergyPressure(supabase, user.id, {
      energy: playerProfile.energy,
      energy_updated_at: playerProfile.energy_updated_at,
      pressure: playerProfile.pressure,
      pressure_updated_at: playerProfile.pressure_updated_at,
    });

    playerProfile = {
      ...playerProfile,
      energy: synced.energy,
      pressure: synced.pressure,
      energy_updated_at: synced.energyUpdatedAt.toISOString(),
      pressure_updated_at: synced.pressureUpdatedAt.toISOString(),
    };

    if (playerProfile.id && playerProfile.city_id) {
      governanceState = await ensurePlayerGovernance(
        playerProfile.id,
        playerProfile.city_id,
      );

      electionState = await loadActiveElectionForPlayer(
        playerProfile.id,
        governanceState?.junta?.id ?? null,
        playerProfile.city_id,
      );
    }
  }

  let cities: CitySummary[] = [];
  let schemaReady = true;
  let connectionError = false;

  const { data, error } = await supabase
    .from("city_overview")
    .select("id,name,level,morality,population_active,economy_index")
    .order("level", { ascending: false })
    .limit(5);

  if (error) {
    const relationMissing =
      error.code === "42P01" ||
      error.message?.toLowerCase().includes("does not exist");
    const networkFailure = error.message?.toLowerCase().includes("fetch failed");

    if (relationMissing) {
      schemaReady = false;
    } else if (networkFailure) {
      connectionError = true;
    } else {
      console.error("Erro ao consultar cidades:", error.message);
    }
  } else if (data) {
    cities = data;
  }

  let activeSeason: SeasonRow | null = null;
  let seasonEpochs: EpochRow[] = [];

  const { data: seasonData, error: seasonError } = await supabase
    .from("seasons")
    .select(
      "id, code, name, tagline, duration_days, epoch_length_days, countdown_days, starts_at, ends_at, is_active",
    )
    .eq("is_active", true)
    .order("starts_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (seasonError) {
    const relationMissing =
      seasonError.code === "42P01" ||
      seasonError.message?.toLowerCase().includes("does not exist");
    if (relationMissing) {
      schemaReady = false;
    } else {
      console.error("Erro ao consultar temporada:", seasonError.message);
    }
  } else if (seasonData) {
    activeSeason = seasonData;

    const { data: epochData, error: epochError } = await supabase
      .from("epochs")
      .select(
        "id, season_id, ordinal, code, name, theme_title, theme_subtitle, narrator_intro, teaches, dilemma_teaser, day_offset, duration_days",
      )
      .eq("season_id", seasonData.id)
      .order("ordinal", { ascending: true });

    if (epochError) {
      console.error("Erro ao consultar épocas:", epochError.message);
    } else if (epochData) {
      seasonEpochs = epochData;
    }
  }

  if (playerProfile?.id && playerProfile.city_id) {
    const cityLevel = playerProfile.cities?.level ?? 1;
    const seasonState =
      activeSeason && seasonEpochs.length > 0
        ? buildSeasonState(activeSeason, seasonEpochs)
        : null;

    missionState = await loadPlayerMissionState(
      playerProfile.id,
      playerProfile.city_id,
      {
        cityLevel,
        cityMorality: playerProfile.cities?.morality ?? 50,
        epochOrdinal: seasonState?.currentEpoch?.ordinal ?? null,
      },
    );

    economyState = await loadPlayerEconomyState(
      playerProfile.id,
      playerProfile.city_id,
    );

    socialState = await loadPlayerSocialState(
      playerProfile.id,
      playerProfile.city_id,
      governanceState?.junta?.id ?? null,
    );
  }

  return (
    <div className="mx-auto min-h-screen w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-10">
      <div className="grid gap-8 lg:grid-cols-[320px_minmax(0,1fr)]">
        <DashboardSidebar />

        <main className="flex flex-col gap-10 pb-16">
          <header className="flex flex-col gap-3 rounded-3xl border border-zinc-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.4em] text-emerald-500">
                MVP · Duality
              </span>
              <h1 className="text-3xl font-semibold text-zinc-900">
                Centro de Controlo da Cidade
              </h1>
            </div>
            <p className="text-sm text-zinc-600">
              Esta página concentra o estado do servidor Supabase, o perfil do
              cidadão e os protótipos do core loop (energia/pressão). À medida
              que desenvolvermos Economia, Ações e Rede Social, os módulos serão
              ligados através da sidebar.
            </p>
          </header>

          {activeSeason && seasonEpochs.length > 0 ? (
            <SeasonEpochBanner season={activeSeason} epochs={seasonEpochs} />
          ) : null}

          {governanceState ? (
            <ClusterStatusCard
              state={governanceState}
              cityName={playerProfile?.cities?.name ?? null}
            />
          ) : null}

          {electionState ? (
            <ElectionCard
              election={electionState.election}
              candidates={electionState.candidates}
              playerInfluence={electionState.playerInfluence}
              selectedCandidateId={electionState.playerBallotCandidateId}
              currentInvestment={electionState.playerInvestment}
            />
          ) : null}

          {missionState ? (
            <ActionsCard
              available={missionState.available}
              catalog={missionState.catalog}
              activeLog={missionState.activeLog}
              recentLogs={missionState.recentLogs}
              player={missionState.player}
              context={missionState.context}
            />
          ) : null}

          {economyState ? <EconomyCard state={economyState} /> : null}

          {socialState ? <SocialCard state={socialState} /> : null}

          <section className="grid gap-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-zinc-900">
              Estado da ligação
            </h2>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-4">
                <dt className="text-sm font-medium text-zinc-500">
                  Project URL
                </dt>
                <dd className="mt-1 break-words text-sm font-semibold text-zinc-800">
                  {process.env.NEXT_PUBLIC_SUPABASE_URL}
                </dd>
              </div>
              <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-4">
                <dt className="text-sm font-medium text-zinc-500">
                  Sessão autenticada
                </dt>
                <dd className="mt-1 text-sm font-semibold text-zinc-800">
                  {isAuthenticated ? "Ligado" : "Anónimo"}
                </dd>
              </div>
            </dl>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              {isAuthenticated ? (
                <form action={signOut}>
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center justify-center rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-white transition hover:bg-emerald-600"
                  >
                    Terminar sessão
                  </button>
                </form>
              ) : (
                <Link
                  href="/auth"
                  className="inline-flex h-10 items-center justify-center rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-white transition hover:bg-emerald-600"
                >
                  Entrar / Criar conta
                </Link>
              )}
              <span className="text-xs text-zinc-400">
              {user?.email ?? "Visitante"}
              </span>
            </div>
            <p className="text-sm text-zinc-500">
              Os clientes browser/servidor utilizam{" "}
              <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-xs text-zinc-700">
                @supabase/ssr
              </code>{" "}
              para sincronizar sessão, energia e pressão. Ideal para portar para
              monorepos Expo/React Native no futuro.
            </p>
            {connectionError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                Não foi possível ligar ao Supabase. Verifica a ligação à internet,
                se o projeto no painel está ativo (não pausado) e se o{" "}
                <code className="font-mono text-xs">.env.local</code> aponta para
                o projeto correto.
              </div>
            )}
            {!schemaReady && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
                🚧 A base de dados ainda não foi preparada. Executa o script{" "}
                <code className="font-mono text-xs">supabase/schema.sql</code>{" "}
                no editor SQL do Supabase para criar as tabelas necessárias.
              </div>
            )}
          </section>

          <section
            id="perfil"
            className="grid gap-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-zinc-900">
                Perfil da personagem
              </h2>
              <span className="text-xs uppercase tracking-[0.3em] text-zinc-400">
                Secção ativa
              </span>
            </div>
            {isAuthenticated && playerProfile ? (
              <>
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                  <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-4">
                    <dt className="text-sm font-medium text-zinc-500">
                      Nome de exibição
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-zinc-800">
                      {playerProfile.display_name}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-4">
                    <dt className="text-sm font-medium text-zinc-500">
                      Nacionalidade
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-zinc-800">
                      {playerProfile.nationality ?? "Ainda não definida"}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-4">
                    <dt className="text-sm font-medium text-zinc-500">
                      Arquetipo
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-zinc-800 capitalize">
                      {playerProfile.archetype ?? "—"}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-zinc-100 bg-zinc-50/70 p-4">
                    <dt className="text-sm font-medium text-zinc-500">
                      Cidade
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-zinc-800">
                      {playerProfile.cities
                        ? `${playerProfile.cities.name} (Nível ${playerProfile.cities.level})`
                        : playerProfile.city_id ?? "—"}
                    </dd>
                  </div>
                </dl>
                <PlayerStatusCard
                  energy={playerProfile.energy}
                  pressure={playerProfile.pressure}
                  wealth={playerProfile.wealth ?? 0}
                  addiction={playerProfile.addiction ?? 0}
                  cityMorality={playerProfile.cities?.morality ?? 50}
                  restLockedUntil={playerProfile.rest_locked_until}
                  restCooldownUntil={playerProfile.rest_cooldown_until}
                  energyUpdatedAt={
                    playerProfile.energy_updated_at
                      ? new Date(playerProfile.energy_updated_at)
                      : new Date()
                  }
                  pressureUpdatedAt={
                    playerProfile.pressure_updated_at
                      ? new Date(playerProfile.pressure_updated_at)
                      : new Date()
                  }
                />
              </>
            ) : (
              <p className="text-sm text-zinc-500">
                Autentica-te para ver o perfil detalhado da personagem.
              </p>
            )}
          </section>

          <section
            id="acoes-fallback"
            className={`grid gap-4 rounded-2xl border border-dashed border-zinc-300 bg-white/70 p-6 text-sm text-zinc-500 ${
              missionState ? "hidden" : ""
            }`}
          >
            <h2 className="text-lg font-semibold text-zinc-700">
              Ações e Missões (brevemente)
            </h2>
            <p>
              Esta área receberá o gerador de missões, listas filtradas por
              moralidade e o planeamento offline. Será alimentada pelos seeds
              de <code className="font-mono text-xs">action_types</code>.
            </p>
          </section>

          <section
            id="economia-fallback"
            className={`grid gap-4 rounded-2xl border border-dashed border-zinc-300 bg-white/70 p-6 text-sm text-zinc-500 ${
              economyState ? "hidden" : ""
            }`}
          >
            <h2 className="text-lg font-semibold text-zinc-700">
              Economia e Negócios (brevemente)
            </h2>
            <p>
              Painel futuro para gerir negócios legais/ilegais, impostos e
              investimentos partilhados. Será integrado com gráficos da tabela{" "}
              <code className="font-mono text-xs">events</code> e histórico da
              moralidade.
            </p>
          </section>

          <section
            id="rede-fallback"
            className={`grid gap-4 rounded-2xl border border-dashed border-zinc-300 bg-white/70 p-6 text-sm text-zinc-500 ${
              socialState ? "hidden" : ""
            }`}
          >
            <h2 className="text-lg font-semibold text-zinc-700">
              Rede Social & Cargos (brevemente)
            </h2>
            <p>
              Interface para alianças, cargos políticos e eventos colectivos. O
              roadmap prevê ligação com chat, eleições e histórico de
              reputação.
            </p>
          </section>

          {schemaReady && (
            <section className="grid gap-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-zinc-900">
                  Cidades registadas
                </h2>
                <span className="text-xs uppercase tracking-[0.2em] text-zinc-400">
                  Vista city_overview
                </span>
              </div>
              {cities.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  Ainda não existem cidades. Cria pelo menos uma entrada em{" "}
                  <strong>Table Editor → cities</strong> para testar a ligação.
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-zinc-100">
                  <table className="min-w-full divide-y divide-zinc-100 text-left text-sm text-zinc-600">
                    <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">Nome</th>
                        <th className="px-4 py-3 font-medium">Nível</th>
                        <th className="px-4 py-3 font-medium">Moralidade</th>
                        <th className="px-4 py-3 font-medium">População</th>
                        <th className="px-4 py-3 font-medium">
                          Índice Económico
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 bg-white">
                      {cities.map((city) => (
                        <tr key={city.id}>
                          <td className="px-4 py-3 font-semibold text-zinc-900">
                            {city.name}
                          </td>
                          <td className="px-4 py-3">{city.level}</td>
                          <td className="px-4 py-3">{city.morality.toFixed(1)}</td>
                          <td className="px-4 py-3">{city.population_active}</td>
                          <td className="px-4 py-3">
                            {city.economy_index.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          <section className="grid gap-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-zinc-900">
              Documentação e próximos passos
            </h2>
            <ul className="list-disc space-y-2 pl-6 text-sm text-zinc-600">
              <li>
                Continua a iterar no core loop (energia/pressão) com dados reais
                via Supabase.
              </li>
              <li>
                Prepara a camada de Economia e Ações com base nos seeds de
                teste.
              </li>
              <li>
                Integra a UI com sistemas reais à medida que a API evoluir.
              </li>
            </ul>
            <Link
              href="/docs/setup"
              className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-emerald-600 transition hover:text-emerald-500"
            >
              Ver documentação de setup →
            </Link>
          </section>
        </main>
      </div>
    </div>
  );
}
