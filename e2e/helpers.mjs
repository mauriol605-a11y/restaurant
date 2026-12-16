export const PW = 'phrase-secrete-e2e';
export const ROOT = { email: 'root@e2e.test', password: PW };

export async function seedUsers(request) {
  const login = await request.post('/api/auth/login', { data: { ...ROOT, returnToken: true } });
  const { token } = await login.json();
  const h = { authorization: 'Bearer ' + token };
  for (const [name, email, role] of [['Chef Test', 'cuisine@e2e.test', 'cuisine'], ['Serveur Test', 'salle@e2e.test', 'salle'], ['Gérant Test', 'gerant@e2e.test', 'gerant']]) {
    await request.post('/api/users', { headers: h, data: { name, email, role, password: PW } });
  }
  const gl = await (await request.post('/api/auth/login', { data: { email: 'gerant@e2e.test', password: PW, returnToken: true } })).json();
  const codes = (await (await request.get('/api/tables/codes', { headers: { authorization: 'Bearer ' + gl.token } })).json()).codes;
  return Object.fromEntries(codes.map(c => [c.table, c.code]));
}

export async function staffLogin(page, email) {
  await page.goto('/staff');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe').fill(PW);
  await page.getByRole('button', { name: 'Ouvrir mon poste' }).click();
  await page.waitForURL(/\/staff\/(cuisine|salle|gerant|admin)/);
}

export async function customerStart(page, table, code, name = 'Awa Test') {
  await page.goto(`/t/${table}?c=${code}`);
  const [prenom, ...nom] = name.split(' ');
  await page.getByLabel('Prénom').fill(prenom);
  await page.getByLabel('Nom', { exact: true }).fill(nom.join(' ') || 'Test');
  await page.getByLabel('Votre téléphone').fill('97000000');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: /Voir la carte/ }).click();
  await page.waitForURL('**/carte');
}

// Ajoute des spaghetti au panier (ouvre la fiche du plat s'il a des options, puis valide).
export async function addSpaghetti(page) {
  await page.getByRole('tab', { name: 'Pâtes' }).click();
  await page.getByRole('button', { name: /^Ajouter Spaghetti/ }).first().click();
  const dlg = page.getByRole('dialog');
  if (await dlg.isVisible({ timeout: 800 }).catch(() => false)) await dlg.getByRole('button', { name: /^Ajouter ·/ }).click();
}
