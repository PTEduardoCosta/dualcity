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

if (!url || !serviceKey) {
  console.error("Missing Supabase env vars in .env.local");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { count: logsBefore, error: logsCountError } = await admin
  .from("action_logs")
  .select("*", { count: "exact", head: true });

if (logsCountError) {
  console.error("action_logs:", logsCountError.message);
  process.exit(1);
}

if ((logsBefore ?? 0) > 0) {
  const { error: logsError } = await admin
    .from("action_logs")
    .delete()
    .not("id", "is", null);

  if (logsError) {
    console.error("Failed to delete action_logs:", logsError.message);
    process.exit(1);
  }

  console.log(`Deleted ${logsBefore} action_logs`);
}

const { data: playersBefore, error: playersReadError } = await admin
  .from("players")
  .select("id, display_name, auth_user_id");

if (playersReadError) {
  console.error("players:", playersReadError.message);
  process.exit(1);
}

if (playersBefore?.length) {
  const { error: playersError } = await admin
    .from("players")
    .delete()
    .not("id", "is", null);

  if (playersError) {
    console.error("Failed to delete players:", playersError.message);
    process.exit(1);
  }

  for (const player of playersBefore) {
    console.log(`Deleted player: ${player.display_name} (${player.id})`);
  }
} else {
  console.log("No players to delete");
}

const { data: usersData, error: usersError } =
  await admin.auth.admin.listUsers({ perPage: 200 });

if (usersError) {
  console.error("auth users:", usersError.message);
  process.exit(1);
}

for (const user of usersData.users) {
  const { error: deleteUserError } = await admin.auth.admin.deleteUser(user.id);

  if (deleteUserError) {
    console.error(`Failed to delete auth user ${user.email}:`, deleteUserError.message);
    process.exit(1);
  }

  console.log(`Deleted auth user: ${user.email ?? user.id}`);
}

const { count: playersAfter } = await admin
  .from("players")
  .select("*", { count: "exact", head: true });

const { data: usersAfter } = await admin.auth.admin.listUsers({ perPage: 10 });

console.log(
  JSON.stringify(
    {
      playersRemaining: playersAfter ?? 0,
      authUsersRemaining: usersAfter?.users.length ?? 0,
    },
    null,
    2,
  ),
);
