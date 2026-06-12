import { spawnSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect } from "@playwright/test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const email =
  process.env.TEST_CHARACTER_EMAIL ?? "teste.personagem@example.com";
const password =
  process.env.TEST_CHARACTER_PASSWORD ?? "TestePersonagem2026!";
const characterName = process.env.TEST_CHARACTER_NAME ?? "Sofia Teste";

const resetTestCharacter = () => {
  const result = spawnSync("node", ["scripts/prepare-e2e.mjs"], {
    cwd: root,
    stdio: "pipe",
    env: process.env,
  });

  if (result.status !== 0) {
    throw new Error(
      result.stderr?.toString() || "Failed to reset E2E test character.",
    );
  }
};

async function login(page) {
  await page.goto("/auth");
  await page.getByPlaceholder("nome@exemplo.com").fill(email);
  await page.getByPlaceholder("••••••••").fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText(characterName)).toBeVisible();
}

test.describe("Core loop", () => {
  test.beforeEach(async ({ page }) => {
    resetTestCharacter();
    await login(page);
  });

  test("login mostra perfil e créditos iniciais", async ({ page }) => {
    await expect(
      page.getByRole("heading", { name: "Perfil da personagem" }),
    ).toBeVisible();
    await expect(page.getByText("Créditos:")).toContainText("500");
    await expect(page.getByText("100 / 100").first()).toBeVisible();
    await expect(page.getByText("0 / 100").first()).toBeVisible();
  });

  test("missão rápida altera energia", async ({ page }) => {
    await page
      .getByRole("button", { name: "Iniciar missão" })
      .first()
      .click();
    await expect(
      page.getByText(/Missão concluída|Missão falhou|Missão iniciada/),
    ).toBeVisible();
    await expect(page.getByText(/9[0-7] \/ 100/).first()).toBeVisible();
  });

  test("estimulante custa créditos e altera estado", async ({ page }) => {
    await page.getByRole("button", { name: "Estimulante", exact: true }).click();
    await expect(
      page.getByText("Estimulante: +15 energia, +12 pressão, -80 créditos."),
    ).toBeVisible();
    await expect(page.getByText("Créditos:")).toContainText("420");
    await expect(page.getByText("12 / 100")).toBeVisible();
  });

  test("dormir em casa bloqueia novas ações", async ({ page }) => {
    await page
      .getByRole("button", { name: "Dormir em casa", exact: true })
      .click();
    await expect(
      page.getByText(/Descansaste em casa|Insónia|Assalto durante o sono/),
    ).toBeVisible();
    await expect(page.getByText(/A descansar até/)).toBeVisible();
    await expect(
      page.getByText(/missões bloqueadas|Estás a descansar/),
    ).toBeVisible();
  });

  test("/onboarding redireciona jogador inicializado", async ({ page }) => {
    await page.goto("/onboarding");
    await expect(page).toHaveURL("/");
  });
});
