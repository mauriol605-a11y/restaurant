import { test, expect } from '@playwright/test';
import { seedUsers, customerStart, staffLogin, PW } from './helpers.mjs';

let codes;
test.beforeAll(async ({ request }) => { codes = await seedUsers(request); });

test('erreur : un mauvais code de table est refusé avec un message clair', async ({ page }) => {
  await page.goto('/t/7?c=0000');
  await page.getByLabel('Votre nom').fill('Test');
  await page.getByLabel('Votre téléphone').fill('97000001');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: /Voir la carte/ }).click();
  await page.waitForURL('**/carte');
  await page.getByRole('tab', { name: 'Pâtes' }).click();
  await page.getByRole('button', { name: /^Ajouter Spaghetti/ }).first().click();
  const dlg = page.getByRole('dialog');
  if (await dlg.isVisible({ timeout: 800 }).catch(() => false)) await dlg.getByRole('button', { name: /^Ajouter ·/ }).click();
  await page.getByRole('link', { name: /Voir mon panier/ }).click();
  await page.getByRole('button', { name: /Envoyer en cuisine/ }).click();
  await expect(page.getByRole('alert').or(page.locator('.err'))).toContainText(/code/i);
});

test('erreur : mot de passe du personnel incorrect', async ({ page }) => {
  await page.goto('/staff');
  await page.getByLabel('Adresse e-mail').fill('salle@e2e.test');
  await page.getByLabel('Mot de passe').fill('mauvais-mot-de-passe');
  await page.getByRole('button', { name: 'Ouvrir mon poste' }).click();
  await expect(page.locator('.err, [role=alert]').first()).toBeVisible();
  await expect(page).toHaveURL(/\/staff$/);
});

test('mobile : accueil, carte et panier sans défilement horizontal, nom fictif affiché', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await ctx.newPage();
  await customerStart(page, 9, codes[9]);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(await overflow()).toBeLessThanOrEqual(1);
  await expect(page.getByText('Casa Demo').first()).toBeVisible();
  await page.getByRole('tab', { name: 'Glaces' }).click();
  expect(await overflow()).toBeLessThanOrEqual(1);
  await ctx.close();
});

test('mobile : espace du gérant (rapports, plan de salle) sans défilement horizontal', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  const page = await ctx.newPage();
  await staffLogin(page, 'gerant@e2e.test');
  for (const path of ['/staff/gerant', '/staff/gerant/rapports', '/staff/gerant/tables', '/staff/gerant/horaires']) {
    await page.goto(path);
    await page.locator('main h1').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(1);
  }
  await ctx.close();
});

test('anglais : les noms de plats sont traduits', async ({ browser }) => {
  const ctx = await browser.newContext({ locale: 'fr-FR' });
  const page = await ctx.newPage();
  await customerStart(page, 11, codes[11]);
  await page.evaluate(() => localStorage.setItem('lang', 'en'));
  await page.reload();
  await expect(page.getByText('Margherita Pizza').first()).toBeVisible({ timeout: 15000 });
  await ctx.close();
});
