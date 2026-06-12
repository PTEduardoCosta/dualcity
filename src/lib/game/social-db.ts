import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  resolveReputationProfile,
  type JuntaMemberRow,
  type OfficeHolderRow,
  type PlayerSocialState,
} from "@/lib/game/social";

const isMissingRelation = (message?: string) =>
  message?.toLowerCase().includes("does not exist") ?? false;

const mapOfficeHolder = (
  row: Record<string, unknown>,
  playerId: string,
): OfficeHolderRow => {
  const playerRef = row.players;
  const playerRow = Array.isArray(playerRef) ? playerRef[0] : playerRef;
  const typeRef = row.office_types;
  const typeRow = Array.isArray(typeRef) ? typeRef[0] : typeRef;

  return {
    id: String(row.id),
    office_type_code: String(row.office_type_code),
    office_name: typeRow ? String(typeRow.name) : String(row.office_type_code),
    office_description: typeRow ? String(typeRow.description ?? "") : "",
    scope_type: String(row.scope_type),
    scope_id: String(row.scope_id),
    player_id: String(row.player_id),
    player_name: playerRow ? String(playerRow.display_name) : "—",
    term_starts_at: String(row.term_starts_at),
    term_ends_at: String(row.term_ends_at),
    status: row.status as OfficeHolderRow["status"],
    is_self: String(row.player_id) === playerId,
  };
};

export async function expireDueOffices(cityId: string) {
  const admin = createSupabaseAdminClient();
  const nowIso = new Date().toISOString();

  const { data: expired } = await admin
    .from("office_holders")
    .select("id")
    .eq("status", "active")
    .lte("term_ends_at", nowIso);

  if (!expired?.length) {
    return 0;
  }

  await admin
    .from("office_holders")
    .update({ status: "expired" })
    .in(
      "id",
      expired.map((row) => row.id),
    );

  return expired.length;
}

export async function loadPlayerSocialState(
  playerId: string,
  cityId: string,
  juntaId: string | null,
): Promise<PlayerSocialState | null> {
  try {
    const admin = createSupabaseAdminClient();
    await expireDueOffices(cityId);

    const { data: player } = await admin
      .from("players")
      .select(
        "id, display_name, legal_reputation, criminal_reputation, junta_id, cities(morality)",
      )
      .eq("id", playerId)
      .maybeSingle();

    if (!player) {
      return null;
    }

    const cityRef = player.cities;
    const city = Array.isArray(cityRef) ? cityRef[0] : cityRef;
    const effectiveJuntaId = juntaId ?? player.junta_id;

    const { data: influence } = await admin
      .from("player_influence")
      .select("balance, cap")
      .eq("player_id", playerId)
      .maybeSingle();

    let juntaName: string | null = null;
    let juntaMembers: JuntaMemberRow[] = [];
    let juntaOffices: OfficeHolderRow[] = [];

    if (effectiveJuntaId) {
      const { data: junta } = await admin
        .from("juntas")
        .select("name")
        .eq("id", effectiveJuntaId)
        .maybeSingle();

      juntaName = junta?.name ?? null;

      const { data: members } = await admin
        .from("players")
        .select(
          "id, display_name, archetype, legal_reputation, criminal_reputation",
        )
        .eq("junta_id", effectiveJuntaId)
        .eq("is_initialized", true)
        .order("display_name", { ascending: true });

      juntaMembers =
        members?.map((member) => ({
          id: member.id,
          display_name: member.display_name,
          archetype: member.archetype,
          legal_reputation: member.legal_reputation,
          criminal_reputation: member.criminal_reputation,
          is_self: member.id === playerId,
        })) ?? [];

      const { data: offices, error: officesError } = await admin
        .from("office_holders")
        .select(
          "id, office_type_code, scope_type, scope_id, player_id, term_starts_at, term_ends_at, status, players(display_name), office_types(name, description)",
        )
        .eq("scope_type", "junta")
        .eq("scope_id", effectiveJuntaId)
        .eq("status", "active")
        .order("term_starts_at", { ascending: false });

      if (!officesError) {
        juntaOffices = (offices ?? []).map((row) =>
          mapOfficeHolder(row, playerId),
        );
      }
    }

    const { data: heldOffices, error: heldError } = await admin
      .from("office_holders")
      .select(
        "id, office_type_code, scope_type, scope_id, player_id, term_starts_at, term_ends_at, status, players(display_name), office_types(name, description)",
      )
      .eq("player_id", playerId)
      .eq("status", "active");

    const legal = Number(player.legal_reputation);
    const criminal = Number(player.criminal_reputation);

    return {
      legalReputation: legal,
      criminalReputation: criminal,
      reputationProfile: resolveReputationProfile(legal, criminal),
      influenceBalance: influence?.balance ?? null,
      influenceCap: influence?.cap ?? 10,
      heldOffices: heldError
        ? []
        : (heldOffices ?? []).map((row) => mapOfficeHolder(row, playerId)),
      juntaOffices,
      juntaMembers,
      juntaName,
      cityMorality:
        typeof city?.morality === "number" ? Number(city.morality) : 50,
    };
  } catch {
    if (isMissingRelation("")) {
      return null;
    }
    return null;
  }
}
