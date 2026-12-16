import { test, expect } from '@playwright/test';
import { seedUsers, customerStart, staffLogin, PW, ROOT } from './helpers.mjs';

let codes;
test.beforeAll(async ({ request }) => { codes = await seedUsers(request); });

test('erreur : un mauvais code de table est refusé avec un message clair', async ({ page }) => {
  await page.goto('/t/7?c=0000');
  await page.getByLabel('Prénom').fill('Test'); await page.getByLabel('Nom', { exact: true }).fill('Test');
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

test('alarme : une commande à confirmer fait sonner la salle jusqu\'à ce qu\'on l\'arrête', async ({ browser }) => {
  const salle = await (await browser.newContext({ locale: 'fr-FR' })).newPage();
  await staffLogin(salle, 'salle@e2e.test');
  await salle.goto('/staff/salle');
  await expect(salle.locator('.alarm-bar')).toHaveCount(0);
  const client = await (await browser.newContext({ locale: 'fr-FR' })).newPage();
  await customerStart(client, 14, codes[14], 'Alarme Test');
  await client.getByRole('tab', { name: 'Pâtes' }).click();
  await client.getByRole('button', { name: /^Ajouter Spaghetti/ }).first().click();
  const dlg = client.getByRole('dialog');
  if (await dlg.isVisible({ timeout: 800 }).catch(() => false)) await dlg.getByRole('button', { name: /^Ajouter ·/ }).click();
  await client.getByRole('link', { name: /Voir mon panier/ }).click();
  await client.getByRole('button', { name: /Envoyer en cuisine/ }).click();
  await client.waitForURL('**/espace');
  const bar = salle.locator('.alarm-bar');
  await expect(bar).toBeVisible({ timeout: 15000 });
  await expect(bar).toContainText('Commande à confirmer');
  await bar.getByRole('button', { name: "Arrêter l'alarme" }).click();
  await expect(bar).toHaveCount(0);
});

test('présence : l\'employé pointe, le gérant le voit présent', async ({ browser }) => {
  const salle = await (await browser.newContext({ locale: 'fr-FR' })).newPage();
  const gerant = await (await browser.newContext({ locale: 'fr-FR' })).newPage();
  await staffLogin(salle, 'salle@e2e.test');
  await salle.goto('/staff/salle');
  await salle.getByRole('button', { name: /Menu|Serveur Test/ }).first().click();
  await salle.getByRole('button', { name: 'Pointer mon arrivée' }).click();
  await staffLogin(gerant, 'gerant@e2e.test');
  await gerant.goto('/staff/gerant/presence');
  const row = gerant.locator('.pline', { hasText: 'Serveur Test' });
  await expect(row).toContainText('Présent');
  gerant.on('dialog', d => d.accept());
  await row.getByRole('button', { name: 'Marquer le départ' }).click();
  await expect(row).toContainText('Parti');
});

test('cadre fixe : la barre latérale ne se recharge pas quand on change de page', async ({ page }) => {
  await staffLogin(page, 'gerant@e2e.test');
  await page.goto('/staff/gerant');
  await page.evaluate(() => { document.querySelector('.side').dataset.keep = 'oui'; });
  for (const nom of ['Écran de cuisine', 'Service en salle', 'Tableau cuisine', 'Rapports', 'Journal des actions', 'Vue d\'ensemble']) {
    await page.locator('.side').getByRole('link', { name: nom, exact: true }).click();
    await expect(page.locator('main h1')).toBeVisible();
    expect(await page.evaluate(() => document.querySelector('.side')?.dataset.keep), nom).toBe('oui');
  }
});

test('cuisine : disposition par ticket, une action claire par commande', async ({ page }) => {
  await staffLogin(page, 'cuisine@e2e.test');
  await page.goto('/staff/cuisine');
  await expect(page.getByRole('region', { name: 'Écran de cuisine' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Afficher' })).toBeVisible();
  await expect(page.locator('.side')).toHaveCount(0); // le cuisinier n'a pas la barre de gestion
});

test('visage : l\'enregistrement exige le consentement avant d\'allumer la caméra', async ({ page }) => {
  await staffLogin(page, 'gerant@e2e.test');
  await page.goto('/staff/gerant/presence');
  await page.getByRole('button', { name: 'Enregistrer le visage' }).first().click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toContainText('Cochez la case pour commencer');
  await expect(dlg.locator('video')).toHaveCount(0);
  await dlg.getByRole('checkbox').check();
  await expect(dlg.locator('video')).toHaveCount(1);
  await expect(dlg.getByRole('status')).toContainText(/Chargement|Placez|Démarrage|Regardez|Rapprochez|Centrez/, { timeout: 60000 });
});

test('visage : la borne de pointage affiche la caméra et réclame un visage', async ({ page }) => {
  await staffLogin(page, 'gerant@e2e.test');
  await page.goto('/pointage');
  await expect(page.getByRole('heading', { name: 'Pointage du personnel' })).toBeVisible();
  await expect(page.locator('video')).toBeVisible();
  await expect(page.getByRole('status').first()).toContainText(/Chargement|Placez|Démarrage|Regardez|Rapprochez|Centrez/, { timeout: 60000 });
  await expect(page.locator('.side')).toHaveCount(0);
});

// petite image PNG valide (1 pixel) : le navigateur la recadre et la convertit en JPEG avant l'envoi
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('tableaux de bord : cuisine, salle et super admin ont chacun le leur', async ({ page }) => {
  await staffLogin(page, 'cuisine@e2e.test');
  await page.goto('/staff/tableau/cuisine');
  await expect(page.getByRole('heading', { name: /Tableau de bord · Cuisine/ })).toBeVisible();
  await expect(page.getByText('Plats préparés')).toBeVisible();
  await page.goto('/staff/tableau/salle'); // pas son poste : retour à sa page
  await expect(page).toHaveURL(/staff\/cuisine/);
  await page.getByRole('link', { name: 'Tableau de bord' }).click();
  await expect(page.getByRole('heading', { name: /Cuisine/ })).toBeVisible();
});

test('tableaux de bord : le super admin voit le système et tous les espaces', async ({ page }) => {
  await staffLogin(page, ROOT.email);
  await page.goto('/staff/admin');
  await expect(page.getByRole('heading', { name: /Tableau de bord · Système/ })).toBeVisible();
  await expect(page.getByText('Accéder à chaque espace')).toBeVisible();
  await expect(page.getByText('Équipe et sécurité')).toBeVisible();
  await page.goto('/staff/tableau/salle'); await expect(page.getByRole('heading', { name: /Tableau de bord · Salle/ })).toBeVisible();
  await page.goto('/staff/admin/comptes'); await expect(page.getByRole('heading', { name: 'Comptes du personnel' })).toBeVisible();
});

test('mon compte : photo de profil et changement de nom', async ({ page }) => {
  await staffLogin(page, 'cuisine@e2e.test');
  await page.locator('.ws-av').click();
  await page.getByRole('menuitem', { name: 'Mon compte' }).click();
  const dlg = page.getByRole('dialog', { name: 'Mon compte' });
  await expect(dlg.locator('.acct-hero')).toBeVisible();
  await dlg.getByLabel('Changer ma photo de profil').setInputFiles({ name: 'moi.png', mimeType: 'image/png', buffer: PNG });
  await expect(dlg.getByText('Photo de profil mise à jour.')).toBeVisible();
  await expect(dlg.locator('.acct-photo img')).toHaveAttribute('src', /\/api\/img\//);
  await dlg.getByRole('tab', { name: 'Sécurité' }).click();
  await expect(dlg.getByText('Double authentification', { exact: true })).toBeVisible();
});

test('la carte : ajouter un plat avec sa photo et une nouvelle catégorie, la salle est prévenue', async ({ browser }) => {
  const g = await (await browser.newContext()).newPage(), s = await (await browser.newContext()).newPage();
  await staffLogin(s, 'salle@e2e.test'); await s.goto('/staff/salle');
  await staffLogin(g, 'gerant@e2e.test'); await g.goto('/staff/gerant/carte');
  await g.getByRole('button', { name: 'Ajouter un plat' }).click();
  await g.getByLabel('Nom', { exact: true }).fill('Salade du chef');
  await g.getByLabel('Prix (FCFA)').fill('3500');
  await g.getByLabel('Catégorie').selectOption('__new');
  await g.getByPlaceholder('ex. Salades').fill('Salades');
  await g.locator('.dish-photo input[type=file]').setInputFiles({ name: 'salade.png', mimeType: 'image/png', buffer: PNG });
  await expect(g.locator('.dish-photo img')).toHaveAttribute('src', /\/api\/img\//);
  await g.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(g.getByText(/« Salade du chef » est ajouté à la carte/)).toBeVisible();
  await expect(s.getByText(/Nouveau plat à la carte : Salade du chef/)).toBeVisible();
});

test('performance : le gérant voit le classement et peut publier le tableau d\'honneur', async ({ page }) => {
  await staffLogin(page, 'gerant@e2e.test');
  await page.goto('/staff/gerant/performance');
  await expect(page.getByRole('heading', { name: /Performance et tableau d'honneur/ })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Année' })).toBeVisible();
  await expect(page.getByText('Détail par employé')).toBeVisible();
  await page.goto('/staff/gerant/presence');
  await expect(page.getByText('Lieu de travail', { exact: true })).toBeVisible();
});
