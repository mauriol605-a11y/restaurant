// Contrôle de sécurité automatique d'un site déjà en ligne (ou local) :
//   node scripts/security-check.mjs https://commande.votre-domaine.bj
// Ne tente aucune attaque destructrice : lit les en-têtes, teste quelques accès interdits et le blocage des abus.
const base = (process.argv[2] || 'http://localhost:5173').replace(/\/$/, '');
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ' — ' + detail : ''}`); };
const get = (p, o = {}) => fetch(base + p, { redirect: 'manual', ...o });

const home = await get('/');
const h = (k) => home.headers.get(k) || '';
const isHttps = base.startsWith('https://');
check('Site en HTTPS', isHttps, isHttps ? '' : 'à activer avant l\'ouverture');
if (isHttps) check('HSTS actif', /max-age=\d{6,}/.test(h('strict-transport-security')));
check('Content-Security-Policy présente', /default-src/.test(h('content-security-policy')));
check('Pas d\'inclusion dans un cadre (clickjacking)', /frame-ancestors 'none'|DENY|SAMEORIGIN/i.test(h('content-security-policy') + h('x-frame-options')));
check('X-Content-Type-Options: nosniff', /nosniff/i.test(h('x-content-type-options')));
check('Version du serveur masquée', !h('x-powered-by'));

const health = await get('/api/health');
check('Santé : le site et la base répondent', health.status === 200);

for (const p of ['/api/users', '/api/orders', '/api/audit', '/api/errors', '/api/reports', '/api/tables/codes', '/api/stats']) {
  const r = await get(p);
  check(`Accès sans connexion refusé : ${p}`, r.status === 401 || r.status === 403, `HTTP ${r.status}`);
}
const forged = await get('/api/orders', { headers: { Authorization: 'Bearer eyJhbGciOiJub25lIn0.eyJyb2xlIjoic3VwZXJhZG1pbiJ9.' } });
check('Faux jeton (alg none) refusé', forged.status === 401);
const noCode = await post('/api/orders', { customerName: 'Controle', phone: '00000000', table: 1, items: [] });
check('Commande sans code de table refusée', [400, 403].includes(noCode.status), `HTTP ${noCode.status}`);
check('Commande publique sans clé : détail introuvable', (await get('/api/orders/64b7f0f0f0f0f0f0f0f0f0f0')).status === 404);

const cookieHeader = (await post('/api/auth/login', { email: 'inexistant@example.com', password: 'x' })).headers.get('set-cookie');
check('Connexion erronée ne crée pas de cookie', !cookieHeader);
let blocked = false;
for (let i = 0; i < 14 && !blocked; i++) blocked = (await post('/api/auth/login', { email: 'controle@example.com', password: 'faux' + i })).status === 429;
check('Trop de tentatives de connexion bloquées (429)', blocked);

const bad = await get('/.env'), bad2 = await get('/server/src/app.js');
const looksSpa = (r) => r.status === 200 && /text\/html/.test(r.headers.get('content-type') || '');
check('Fichiers sensibles non exposés (.env, code serveur)', (bad.status === 404 || looksSpa(bad)) && (bad2.status === 404 || looksSpa(bad2)));

async function post(p, body) { return fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
const fails = results.filter(x => !x).length;
console.log(fails ? `\n${fails} contrôle(s) à corriger.` : '\nTous les contrôles passent.');
process.exit(fails ? 1 : 0);
