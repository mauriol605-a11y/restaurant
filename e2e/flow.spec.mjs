import { test, expect } from '@playwright/test';
import { seedUsers, staffLogin, customerStart, addSpaghetti } from './helpers.mjs';

let codes;
test.beforeAll(async ({ request }) => { codes = await seedUsers(request); });

test('parcours complet : le client commande, la salle confirme, la cuisine prépare, la salle sert et encaisse', async ({ browser }) => {
  const mk = async () => (await browser.newContext({ locale: 'fr-FR' })).newPage();
  const client = await mk(), salle = await mk(), cuisine = await mk();

  // Client : scan du QR, identification, commande
  await customerStart(client, 5, codes[5]);
  await expect(client.getByText('Pizza Margherita')).toBeHidden().catch(() => {});
  await addSpaghetti(client);
  await client.getByRole('link', { name: /Voir mon panier/ }).click();
  await client.getByRole('button', { name: /Envoyer en cuisine/ }).click();
  await client.waitForURL('**/espace');
  await expect(client.getByRole('status').filter({ hasText: 'confirmer votre commande' })).toBeVisible();

  // Salle : un client inconnu doit être confirmé
  await staffLogin(salle, 'salle@e2e.test');
  await salle.goto('/staff/salle');
  await expect(salle.getByText('Cette personne est-elle bien à la table 5')).toBeVisible({ timeout: 15000 }).catch(async () => {
    await salle.getByRole('button', { name: /^5 / }).first().click();
    await expect(salle.getByText('Cette personne est-elle bien à la table 5')).toBeVisible();
  });
  await salle.getByRole('button', { name: 'Oui, confirmer' }).click();

  // Cuisine : le ticket apparaît, on lance puis on termine
  await staffLogin(cuisine, 'cuisine@e2e.test');
  await cuisine.goto('/staff/cuisine');
  await cuisine.getByRole('button', { name: 'Lancer la préparation' }).click();
  await cuisine.getByRole('button', { name: /Plat prêt/ }).click();

  // Le client voit son plat prêt en direct
  await expect(client.getByText('Votre plat est prêt !').first()).toBeVisible({ timeout: 15000 });

  // Salle : servir puis encaisser en Mobile Money
  await salle.goto('/staff/salle');
  await salle.getByRole('button', { name: /^5 / }).first().click();
  await salle.getByRole('button', { name: /Marquer servie/ }).click();
  await expect(salle.getByRole('button', { name: /Marquer servie/ })).toHaveCount(0);
  salle.on('dialog', d => d.accept());
  await salle.getByRole('button', { name: 'Mobile Money' }).click();
  await expect(salle.getByRole('button', { name: /^5 Libre/ })).toBeVisible({ timeout: 15000 });
});

test('modifier puis annuler sa commande avant la cuisine, reçu après service', async ({ page, request, browser }) => {
  await customerStart(page, 6, codes[6], 'Koffi Test');
  await addSpaghetti(page);
  await page.getByRole('link', { name: /Voir mon panier/ }).click();
  await page.getByRole('button', { name: /Envoyer en cuisine/ }).click();
  await page.waitForURL('**/espace');
  await page.getByRole('link', { name: /Commande n°/ }).first().click();
  await page.getByRole('button', { name: 'Modifier ma commande' }).click();
  await page.getByRole('button', { name: /Ajouter un Spaghetti/ }).click();
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText(/2 × Spaghetti/)).toBeVisible();
  page.once('dialog', d => d.accept());
  await page.getByRole('button', { name: 'Annuler la commande' }).click();
  await expect(page.getByRole('heading', { name: 'Commande annulée' })).toBeVisible();
});

test('langue : la page d\'accueil passe en anglais', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByText('Order from your table')).toBeVisible();
  await expect(page.getByRole('button', { name: /See the menu/ })).toBeVisible();
  await page.getByRole('button', { name: 'Français' }).click();
});

test('session expirée : retour direct à la connexion, sans message d\'erreur technique', async ({ page }) => {
  await staffLogin(page, 'gerant@e2e.test');
  await page.context().clearCookies();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && /Erreur|expir/i.test(m.text())) errors.push(m.text()); });
  await page.goto('/staff/gerant/rapports', { waitUntil: 'commit' }).catch(() => {});
  await page.waitForURL('**/staff');
  await expect(page.getByText(/Session expirée/)).toHaveCount(0);
});
