import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = resolve(root, ".env.local");

if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    if (!process.env[key]) process.env[key] = value;
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.TEST_USER_EMAIL ?? "teste.dualcity@example.com";
const password = process.env.TEST_USER_PASSWORD ?? "TesteDual2026!";

if (!url || !serviceKey) {
  console.error("Missing Supabase env vars in .env.local");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: created, error: createError } =
  await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

if (createError) {
  console.error("Create failed:", createError.message);
  process.exit(1);
}

const { data: signIn, error: signInError } =
  await admin.auth.signInWithPassword({ email, password });

if (signInError) {
  console.error("Sign-in check failed:", signInError.message);
  process.exit(1);
}

const userId = created.user?.id ?? signIn.user?.id;
const { data: player, error: playerError } = await admin
  .from("players")
  .select("id, display_name, is_initialized")
  .eq("auth_user_id", userId)
  .maybeSingle();

console.log(
  JSON.stringify(
    {
      email,
      password,
      userId,
      player: playerError ? { error: playerError.message } : player,
    },
    null,
    2,
  ),
);
