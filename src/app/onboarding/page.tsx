import Link from "next/link";
import { redirect } from "next/navigation";

import { CharacterOnboardingForm } from "@/components/onboarding/character-form";
import { isDefaultPlayerName } from "@/lib/game/player-defaults";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Criação de Personagem · Duality",
};

export default async function OnboardingPage() {
  const supabase = createSupabaseServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    redirect("/auth");
  }

  const { data: player, error } = await supabase
    .from("players")
    .select(
      "display_name, nationality, intelligence, strength, charisma, is_initialized, city_id",
    )
    .eq("auth_user_id", session.user.id)
    .maybeSingle();

  if (error) {
    throw new Error(`Erro a carregar perfil: ${error.message}`);
  }

  if (!player) {
    throw new Error("Perfil de jogador não encontrado.");
  }

  if (player.is_initialized) {
    redirect("/");
  }

  const initialAttributes = {
    intelligence: player.intelligence ?? 0,
    strength: player.strength ?? 0,
    charisma: player.charisma ?? 0,
  };

  const { data: cities, error: citiesError } = await supabase
    .from("cities")
    .select("id, name, level, morality")
    .order("level", { ascending: true });

  if (citiesError) {
    throw new Error(`Erro a carregar cidades: ${citiesError.message}`);
  }

  if (!cities || cities.length === 0) {
    throw new Error(
      "Nenhuma cidade disponível. Cria pelo menos uma entrada em public.cities.",
    );
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-8 px-6 py-16">
      <Link
        href="/"
        className="text-sm font-semibold text-emerald-600 transition hover:text-emerald-500"
      >
        ← Voltar
      </Link>

      <header className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-500">
          Duality
        </span>
        <h1 className="text-3xl font-semibold text-zinc-900">
          Configura a tua personagem
        </h1>
        <p className="text-sm text-zinc-600">
          Define a identidade inicial que vais usar para subir na cidade. Cada
          ponto conta: as escolhas determinam o teu perfil e o tipo de missões
          que vais desbloquear.
        </p>
      </header>

      <CharacterOnboardingForm
        defaultName={
          isDefaultPlayerName(player.display_name) ? "" : player.display_name
        }
        defaultNationality={player.nationality ?? ""}
        defaultAttributes={initialAttributes}
        defaultCityId={player.city_id ?? (cities?.[0]?.id ?? null)}
        availableCities={cities ?? []}
      />
    </main>
  );
}

