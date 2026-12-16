import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { seedUsers, customerStart, staffLogin, addSpaghetti, ROOT } from './helpers.mjs';

// Contrôle de la responsivité : pas de défilement horizontal, boutons assez grands pour le doigt, à trois largeurs.
// Les captures d'écran sont enregistrées dans test-results/resp/ pour relecture.
const SIZES = [['tel', 360, 740], ['tablette', 820, 1100], ['ordi', 1366, 800]];
let codes;
test.setTimeout(180000);
test.beforeAll(async ({ request }) => { codes = await seedUsers(request); fs.mkdirSync('test-results/resp', { recursive: true }); });

async function check(page, label, size) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    // un élément qui défile horizontalement exprès (tableau, onglets) n'est pas un défaut
    const scrolls = (e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if ((o === 'auto' || o === 'scroll') && a.scrollWidth > a.clientWidth) return true; } return false; };
    const over = [...document.querySelectorAll('body *')].filter(e => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return b.width > 0 && b.right > vw + 2 && cs.position !== 'fixed' && !scrolls(e); }).slice(0, 3).map(e => (e.className?.baseVal ?? e.className) + ':' + Math.round(e.getBoundingClientRect().right));
    const small = [...document.querySelectorAll('button, a[href], select, input:not([type=checkbox]):not([type=radio]):not([type=file])')].filter(e => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && (b.height < 32 || b.width < 32) && !e.closest('.tlink,.kx-tools,.pface,.kt-tools,nav a,p,label,.w-note,.w-consent') && e.textContent.trim() !== ''; }).slice(0, 4).map(e => (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 24) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
    return { vw, sw: document.documentElement.scrollWidth, over, small };
  });
  await page.screenshot({ path: `test-results/resp/${size}-${label}.png`, fullPage: false });
  expect.soft(r.sw, `${label} @${size} : défilement horizontal`).toBeLessThanOrEqual(r.vw + 1);
  expect.soft(r.over, `${label} @${size} : éléments qui dépassent`).toEqual([]);
  expect.soft(r.small, `${label} @${size} : cibles tactiles trop petites`).toEqual([]);
}

for (const [size, w, h] of SIZES) {
  test(`responsive client @${size}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`/t/12?c=${codes[12]}`); await check(page, 'accueil', size);
    await customerStart(page, 12, codes[12]); await check(page, 'carte', size);
    await addSpaghetti(page);
    await page.goto('/panier'); await check(page, 'panier', size);
    await page.getByRole('button', { name: /Envoyer en cuisine/ }).click();
    await page.waitForURL('**/espace'); await check(page, 'espace', size);
    await page.getByRole('link', { name: /Commande n°/ }).first().click(); await check(page, 'suivi', size);
    await page.goto('/confidentialite'); await check(page, 'confidentialite', size);
  });
  test(`responsive personnel @${size}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await staffLogin(page, ROOT.email);
    for (const [label, path] of [['systeme', '/staff/admin'], ['comptes', '/staff/admin/comptes'], ['apercu', '/staff/gerant'], ['cuisine', '/staff/cuisine'], ['salle', '/staff/salle'], ['tab-cuisine', '/staff/tableau/cuisine'], ['tab-salle', '/staff/tableau/salle'], ['carte', '/staff/gerant/carte'], ['rapports', '/staff/gerant/rapports'], ['tables', '/staff/gerant/tables'], ['qr', '/staff/gerant/qr'], ['horaires', '/staff/gerant/horaires'], ['presence', '/staff/gerant/presence'], ['performance', '/staff/gerant/performance'], ['journal', '/staff/gerant/journal'], ['aide', '/staff/aide'], ['pointage', '/pointage']]) {
      await page.goto(path); await check(page, label, size);
    }
  });
}
