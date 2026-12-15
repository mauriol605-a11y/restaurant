// Test de charge : simule N clients qui commandent en même temps, pendant que le personnel consulte les écrans.
//   node scripts/load-test.mjs http://localhost:4200 root@e2e.test phrase-secrete-e2e 300 30
// Arguments : adresse, e-mail gérant/super admin, mot de passe, nombre de commandes, simultanéité.
// À lancer sur un serveur de test (RATE_LIMIT_OFF=true), jamais sur le site réel en service.
const [base = 'http://localhost:4200', email = 'root@e2e.test', password = 'phrase-secrete-e2e', total = '300', conc = '30'] = process.argv.slice(2);
const N = Number(total), C = Number(conc);
const j = async (path, opt = {}) => { const r = await fetch(base + path, { ...opt, headers: { 'content-type': 'application/json', 'x-tablo': '1', ...(opt.headers || {}) }, body: opt.body ? JSON.stringify(opt.body) : undefined }); return { status: r.status, data: await r.json().catch(() => null) }; };
const login = await j('/api/auth/login', { method: 'POST', body: { email, password, returnToken: true } });
if (login.status !== 200) { console.error('Connexion impossible :', login.data); process.exit(1); }
const auth = { authorization: 'Bearer ' + login.data.token };
const codes = Object.fromEntries((await j('/api/tables/codes', { headers: auth })).data.codes.map(c => [c.table, c.code]));
const menu = (await j('/api/menu')).data.filter(d => d.available && !d.options?.length && d.stock == null);
const tables = Object.keys(codes).map(Number);

const lat = [], errors = {};
const t0 = Date.now();
let next = 0, done = 0;
async function worker() {
  while (next < N) {
    const i = next++;
    const table = tables[i % tables.length];
    const items = Array.from({ length: 1 + (i % 3) }, (_, k) => ({ dishId: menu[(i + k) % menu.length]._id, qty: 1 + (k % 2) }));
    const s = performance.now();
    const r = await j('/api/orders', { method: 'POST', body: { customerName: 'Charge ' + i, phone: String(97000000 + i), table, code: codes[table], items } });
    lat.push(performance.now() - s);
    if (r.status !== 201) errors[r.status + ' ' + (r.data?.error || '')] = (errors[r.status + ' ' + (r.data?.error || '')] || 0) + 1;
    // Pendant ce temps, le personnel rafraîchit ses écrans
    if (i % 5 === 0) { const a = performance.now(); const f = await j('/api/floor', { headers: auth }); lat.push(performance.now() - a); if (f.status !== 200) errors['floor ' + f.status] = 1; }
    done++;
  }
}
await Promise.all(Array.from({ length: C }, worker));
const sec = (Date.now() - t0) / 1000;
lat.sort((a, b) => a - b);
const p = (q) => Math.round(lat[Math.min(lat.length - 1, Math.floor(lat.length * q))]);
console.log(`${done} commandes, ${C} en parallèle, en ${sec.toFixed(1)} s  →  ${(done / sec).toFixed(1)} commandes/s`);
console.log(`Temps de réponse : médiane ${p(.5)} ms · 95 % sous ${p(.95)} ms · max ${p(.999)} ms`);
console.log(Object.keys(errors).length ? 'Erreurs : ' + JSON.stringify(errors) : 'Aucune erreur');
const health = await j('/api/health');
console.log('Santé après le test :', health.data?.ok ? 'OK' : 'PROBLÈME');
process.exit(Object.keys(errors).length ? 1 : 0);
