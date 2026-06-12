import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = resolve(root, ".env.local");

if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    let value = trimmed.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

const projectRef = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const match = url.match(/https:\/\/([^.]+)\.supabase\.co/);
  return match?.[1] ?? "wzorcozcblidtyawqwvj";
};

const parseDbUrl = (dbUrl) => {
  const match = dbUrl.match(/^postgresql:\/\/([^:]+):(.+)@([^:/]+):(\d+)\/(.+)$/);
  if (!match) {
    return null;
  }

  const [, user, password, host, port, database] = match;
  return { user, password, host, port: Number(port), database };
};

const normalizePassword = (password) => {
  if (
    password.startsWith("[") &&
    password.endsWith("]") &&
    password.length > 2
  ) {
    return password.slice(1, -1);
  }

  return password;
};

const resolvePassword = () => {
  if (process.env.SUPABASE_DB_PASSWORD) {
    return normalizePassword(process.env.SUPABASE_DB_PASSWORD);
  }

  const dbUrl = process.env.SUPABASE_DB_URL;
  if (!dbUrl) {
    return null;
  }

  const parsed = parseDbUrl(dbUrl)?.password ?? null;
  return parsed ? normalizePassword(parsed) : null;
};

const connectionCandidates = () => {
  const password = resolvePassword();
  if (!password) {
    return [];
  }

  const ref = projectRef();
  const parsed = process.env.SUPABASE_DB_URL
    ? parseDbUrl(process.env.SUPABASE_DB_URL)
    : null;

  const poolerRegion =
    process.env.SUPABASE_POOLER_REGION ?? "eu-west-3";
  const poolerHost = `aws-0-${poolerRegion}.pooler.supabase.com`;
  const ssl = { rejectUnauthorized: false };
  const candidates = [];

  candidates.push(
    {
      label: "pooler-session",
      config: {
        host: poolerHost,
        port: 5432,
        user: `postgres.${ref}`,
        password,
        database: "postgres",
        ssl,
        connectionTimeoutMillis: 15000,
      },
    },
    {
      label: "pooler-transaction",
      config: {
        host: poolerHost,
        port: 6543,
        user: `postgres.${ref}`,
        password,
        database: "postgres",
        ssl,
        connectionTimeoutMillis: 15000,
      },
    },
  );

  if (parsed) {
    candidates.push({
      label: "direct-uri-host",
      config: {
        host: parsed.host,
        port: parsed.port,
        user: parsed.user,
        password,
        database: parsed.database,
        ssl,
        connectionTimeoutMillis: 15000,
      },
    });
  }

  candidates.push({
    label: "direct-default-host",
    config: {
      host: `db.${ref}.supabase.co`,
      port: 5432,
      user: "postgres",
      password,
      database: "postgres",
      ssl,
      connectionTimeoutMillis: 15000,
    },
  });

  return candidates;
};

export const createPgClient = async () => {
  const candidates = connectionCandidates();
  if (candidates.length === 0) {
    throw new Error(
      "Missing SUPABASE_DB_PASSWORD or SUPABASE_DB_URL in .env.local",
    );
  }

  let lastError = null;
  for (const candidate of candidates) {
    const client = new pg.Client(candidate.config);
    try {
      await client.connect();
      console.log(`DB connected via ${candidate.label}`);
      return client;
    } catch (error) {
      lastError = error;
      await client.end().catch(() => undefined);
    }
  }

  throw new Error(
    `Database connection failed. Check SUPABASE_DB_PASSWORD. Last error: ${lastError?.message ?? "unknown"}`,
  );
};
