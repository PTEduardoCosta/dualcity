export const DEFAULT_PLAYER_NAME = "Cidadão Sem Nome";

const LEGACY_DEFAULT_NAMES = new Set([
  DEFAULT_PLAYER_NAME,
  "CidadÃ£o Sem Nome",
  "Cidadao Sem Nome",
]);

export const isDefaultPlayerName = (name: string) =>
  LEGACY_DEFAULT_NAMES.has(name.trim());
