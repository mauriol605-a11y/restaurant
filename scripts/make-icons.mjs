// Génère les icônes PNG (application installable) à partir de client/public/brand/logo.svg : node scripts/make-icons.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const svg = fs.readFileSync('client/public/brand/logo.svg', 'utf8');
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'msedge' });
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body>`);
  await page.screenshot({ path: `client/public/brand/icon-${size}.png`, omitBackground: true });
  await page.close();
}
await browser.close();
console.log('icônes créées');
