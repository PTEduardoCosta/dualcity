import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { round2 } from "@/lib/game/math";
import {
  canPurchaseBusiness,
  computePendingIncome,
  computeTaxRate,
  filterAvailableBusinesses,
  rollSeizure,
  type BusinessTypeRow,
  type CityEventRow,
  type PlayerBusinessRow,
} from "@/lib/game/economy";

const isMissingRelation = (message?: string) =>
  message?.toLowerCase().includes("does not exist") ?? false;

export type PlayerEconomyState = {
  wealth: number;
  city: {
    id: string;
    name: string;
    level: number;
    morality: number;
    economy_index: number;
  };
  availableBusinesses: BusinessTypeRow[];
  ownedBusiness: (PlayerBusinessRow & { businessType: BusinessTypeRow }) | null;
  pendingIncome: number;
  taxRate: number;
  activeEvents: CityEventRow[];
};

const mapBusinessType = (row: Record<string, unknown>): BusinessTypeRow => ({
  id: String(row.id),
  code: String(row.code),
  name: String(row.name),
  description: row.description ? String(row.description) : null,
  alignment: row.alignment as BusinessTypeRow["alignment"],
  scale: row.scale as BusinessTypeRow["scale"],
  setup_cost: Number(row.setup_cost),
  hourly_profit: Number(row.hourly_profit),
  risk_pct: Number(row.risk_pct),
  min_city_level: Number(row.min_city_level),
});

const mapPlayerBusiness = (row: Record<string, unknown>): PlayerBusinessRow => ({
  id: String(row.id),
  player_id: String(row.player_id),
  business_type_id: String(row.business_type_id),
  city_id: String(row.city_id),
  acquired_at: String(row.acquired_at),
  last_collected_at: String(row.last_collected_at),
  status: row.status as PlayerBusinessRow["status"],
});

export async function loadBusinessCatalog(): Promise<BusinessTypeRow[]> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("business_types")
    .select(
      "id, code, name, description, alignment, scale, setup_cost, hourly_profit, risk_pct, min_city_level",
    )
    .order("setup_cost", { ascending: true });

  if (error) {
    if (isMissingRelation(error.message)) {
      return [];
    }
    throw error;
  }

  return (data ?? []).map((row) => mapBusinessType(row));
}

export async function loadCityActiveEvents(
  cityId: string,
): Promise<CityEventRow[]> {
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin
    .from("city_events_active")
    .select(
      "id, city_id, scope, title, description, morality_impact, economy_impact, starts_at, ends_at",
    )
    .eq("city_id", cityId)
    .order("starts_at", { ascending: false });

  if (error) {
    if (isMissingRelation(error.message)) {
      const { data: fallback } = await admin
        .from("events")
        .select(
          "id, city_id, scope, title, description, morality_impact, economy_impact, starts_at, ends_at",
        )
        .eq("city_id", cityId)
        .lte("starts_at", new Date().toISOString())
        .order("starts_at", { ascending: false });

      return (fallback ?? []) as CityEventRow[];
    }
    return [];
  }

  return (data ?? []) as CityEventRow[];
}

export async function loadPlayerEconomyState(
  playerId: string,
  cityId: string,
): Promise<PlayerEconomyState | null> {
  try {
    const admin = createSupabaseAdminClient();
    const catalog = await loadBusinessCatalog();
    if (catalog.length === 0) {
      return null;
    }

    const { data: player } = await admin
      .from("players")
      .select("wealth")
      .eq("id", playerId)
      .maybeSingle();

    const { data: city } = await admin
      .from("cities")
      .select("id, name, level, morality, economy_index")
      .eq("id", cityId)
      .maybeSingle();

    if (!player || !city) {
      return null;
    }

    const { data: owned } = await admin
      .from("player_businesses")
      .select(
        "id, player_id, business_type_id, city_id, acquired_at, last_collected_at, status, business_types(id, code, name, description, alignment, scale, setup_cost, hourly_profit, risk_pct, min_city_level)",
      )
      .eq("player_id", playerId)
      .eq("status", "active")
      .maybeSingle();

    let ownedBusiness: PlayerEconomyState["ownedBusiness"] = null;
    let pendingIncome = 0;

    if (owned) {
      const typeRef = owned.business_types;
      const typeRow = Array.isArray(typeRef) ? typeRef[0] : typeRef;
      if (typeRow) {
        const businessType = mapBusinessType(typeRow);
        ownedBusiness = {
          ...mapPlayerBusiness(owned),
          businessType,
        };
        pendingIncome = computePendingIncome(
          businessType,
          owned.last_collected_at,
          Number(city.economy_index),
          Number(city.morality),
        );
      }
    }

    const activeEvents = await loadCityActiveEvents(cityId);

    return {
      wealth: Number(player.wealth),
      city: {
        id: city.id,
        name: city.name,
        level: Number(city.level),
        morality: Number(city.morality),
        economy_index: Number(city.economy_index),
      },
      availableBusinesses: filterAvailableBusinesses(
        catalog,
        Number(city.level),
      ),
      ownedBusiness,
      pendingIncome,
      taxRate: computeTaxRate(Number(city.morality)),
      activeEvents,
    };
  } catch {
    return null;
  }
}

export async function purchaseBusiness(input: {
  playerId: string;
  cityId: string;
  businessTypeId: string;
}) {
  const admin = createSupabaseAdminClient();

  const { data: player } = await admin
    .from("players")
    .select("wealth")
    .eq("id", input.playerId)
    .maybeSingle();

  const { data: city } = await admin
    .from("cities")
    .select("level")
    .eq("id", input.cityId)
    .maybeSingle();

  const { data: existing } = await admin
    .from("player_businesses")
    .select("id")
    .eq("player_id", input.playerId)
    .eq("status", "active")
    .maybeSingle();

  const { data: businessType } = await admin
    .from("business_types")
    .select(
      "id, code, name, description, alignment, scale, setup_cost, hourly_profit, risk_pct, min_city_level",
    )
    .eq("id", input.businessTypeId)
    .maybeSingle();

  if (!player || !city || !businessType) {
    return { error: "Dados inválidos." };
  }

  const mapped = mapBusinessType(businessType);
  const eligibility = canPurchaseBusiness(
    Number(player.wealth),
    Number(city.level),
    Boolean(existing),
    mapped,
  );

  if (!eligibility.ok) {
    return { error: eligibility.reason };
  }

  const nowIso = new Date().toISOString();
  const wealthAfter = round2(Number(player.wealth) - mapped.setup_cost);

  const { error: businessError } = await admin.from("player_businesses").insert({
    player_id: input.playerId,
    business_type_id: mapped.id,
    city_id: input.cityId,
    acquired_at: nowIso,
    last_collected_at: nowIso,
    status: "active",
  });

  if (businessError) {
    return { error: businessError.message };
  }

  await admin
    .from("players")
    .update({ wealth: wealthAfter })
    .eq("id", input.playerId);

  return {
    success: true as const,
    message: `Negócio "${mapped.name}" adquirido por ${mapped.setup_cost} créditos.`,
  };
}

export async function collectBusinessIncome(input: {
  playerId: string;
  cityId: string;
  roll?: number;
}) {
  const admin = createSupabaseAdminClient();

  const { data: owned } = await admin
    .from("player_businesses")
    .select(
      "id, player_id, business_type_id, city_id, acquired_at, last_collected_at, status, business_types(id, code, name, description, alignment, scale, setup_cost, hourly_profit, risk_pct, min_city_level)",
    )
    .eq("player_id", input.playerId)
    .eq("status", "active")
    .maybeSingle();

  if (!owned) {
    return { error: "Não tens negócio activo." };
  }

  const typeRef = owned.business_types;
  const typeRow = Array.isArray(typeRef) ? typeRef[0] : typeRef;
  if (!typeRow) {
    return { error: "Tipo de negócio inválido." };
  }

  const businessType = mapBusinessType(typeRow);

  const { data: city } = await admin
    .from("cities")
    .select("morality, economy_index")
    .eq("id", input.cityId)
    .maybeSingle();

  const { data: player } = await admin
    .from("players")
    .select("wealth")
    .eq("id", input.playerId)
    .maybeSingle();

  if (!city || !player) {
    return { error: "Dados inválidos." };
  }

  const pending = computePendingIncome(
    businessType,
    owned.last_collected_at,
    Number(city.economy_index),
    Number(city.morality),
  );

  if (pending <= 0) {
    return { error: "Ainda não há rendimento para recolher." };
  }

  const nowIso = new Date().toISOString();
  const seized = rollSeizure(businessType.risk_pct, input.roll);

  if (seized) {
    await admin
      .from("player_businesses")
      .update({
        status: "seized",
        last_collected_at: nowIso,
      })
      .eq("id", owned.id);

    return {
      success: true as const,
      seized: true,
      message: `Operação apreendida! Perdeste ${pending.toFixed(0)} créditos pendentes.`,
    };
  }

  const wealthAfter = round2(Number(player.wealth) + pending);

  await admin
    .from("players")
    .update({ wealth: wealthAfter })
    .eq("id", input.playerId);

  await admin
    .from("player_businesses")
    .update({ last_collected_at: nowIso })
    .eq("id", owned.id);

  return {
    success: true as const,
    seized: false,
    amount: pending,
    message: `Rendimento recolhido: +${pending.toFixed(0)} créditos (após impostos).`,
  };
}
