import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { seedUsers, staffLogin, customerStart, addSpaghetti, ROOT } from './helpers.mjs';

let codes;
test.beforeAll(async ({ request }) => { codes = await seedUsers(request); });

// Contrôle d'accessibilité automatique (WCAG 2.1 A/AA : contrastes, étiquettes, rôles, noms accessibles).
const scan = async (page, label) => {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  if (process.env.A11Y_DEBUG) for (const v of r.violations) if (v.id === 'color-contrast') for (const n of v.nodes) { const d = n.any[0]?.data || {}; console.log('CC', label, n.target.join(' '), d.fgColor, d.bgColor, d.contrastRatio, d.expectedContrastRatio); }
  const lines = r.violations.map(v => `${v.id} (${v.impact}) × ${v.nodes.length} : ${v.help} → ${v.nodes.slice(0, 2).map(n => n.target.join(' ')).join(' | ')}`);
  expect.soft(lines, label).toEqual([]);
};

test('pages client', async ({ page }) => {
  await page.goto('/'); await scan(page, 'accueil');
  await customerStart(page, 7, codes[7]);
  await page.waitForSelector('.dish'); await scan(page, 'carte');
  await addSpaghetti(page);
  await page.getByRole('link', { name: /Voir mon panier/ }).click(); await scan(page, 'panier');
  await page.getByRole('button', { name: /Envoyer en cuisine/ }).click();
  await page.waitForURL('**/espace'); await scan(page, 'espace');
  await page.getByRole('link', { name: /Commande n°/ }).first().click(); await scan(page, 'suivi');
  await page.goto('/confidentialite'); await scan(page, 'confidentialité');
});

for (const [email, paths] of [
  ['gerant@e2e.test', ['/staff/cuisine', '/staff/salle', '/staff/tableau/cuisine', '/staff/tableau/salle', '/staff/gerant', '/staff/gerant/carte', '/staff/gerant/rapports', '/staff/gerant/journal', '/staff/gerant/presence', '/staff/gerant/performance', '/staff/gerant/tables', '/staff/gerant/qr', '/staff/gerant/horaires', '/staff/aide']],
  [ROOT.email, ['/staff/admin', '/staff/admin/comptes', '/staff/tableau/cuisine', '/staff/tableau/salle']]
]) {
  test('pages du personnel ' + email, async ({ page }) => {
    await page.goto('/staff'); await scan(page, 'connexion');
    await staffLogin(page, email);
    for (const p of paths) { await page.goto(p); await page.waitForLoadState('networkidle'); await scan(page, p); }
  });
}
