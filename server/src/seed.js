import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { User, Dish, Counter } from './models.js';

// Prix en FCFA (franc CFA, sans décimales).
export const DISHES = [
  { name: 'Beignets de haricot (akara)', description: 'Beignets dorés de haricots, sauce pimentée maison.', price: 1500, category: 'Entrées', photo: '/img/akara.jpg', allergens: [], station: 'chaud' },
  { name: 'Brochettes de bœuf épicées', description: 'Marinade aux épices, oignons et piment frais.', price: 2500, category: 'Entrées', photo: '/img/brochette.jpg', allergens: [], station: 'chaud' },
  { name: 'Alloco', description: 'Bananes plantain frites, sauce tomate pimentée.', price: 1500, category: 'Entrées', photo: '/img/alloco.jpg', allergens: [], station: 'chaud' },
  { name: 'Poulet bicyclette braisé', description: 'Poulet fermier mariné et braisé, alloco et piment.', price: 5500, category: 'Plats', photo: '/img/poulet.jpg', allergens: [], station: 'chaud', featured: true },
  { name: 'Capitaine braisé', description: 'Poisson capitaine grillé au charbon, oignons, tomates.', price: 7000, category: 'Plats', photo: '/img/capitaine.jpg', allergens: ['Poisson'], station: 'chaud' },
  { name: 'Poisson braisé, alloco et riz', description: 'Poisson entier braisé, alloco, riz et sauce.', price: 5000, category: 'Plats', photo: '/img/poisson.jpg', allergens: ['Poisson'], station: 'chaud' },
  { name: 'Igname pilée, sauce légumes', description: 'Igname pilée à la main, sauce aux légumes feuilles et viande.', price: 4000, category: 'Plats', photo: '/img/igname.jpg', allergens: [], station: 'chaud' },
  { name: 'Sauce graine et riz', description: 'Sauce de noix de palme, viande de bœuf, riz blanc.', price: 4500, category: 'Plats', photo: '/img/graine.jpg', allergens: [], station: 'chaud' },
  { name: 'Riz au gras', description: 'Riz mijoté à la tomate et aux épices, poisson frit.', price: 3500, category: 'Plats', photo: '/img/riz.jpg', allergens: ['Poisson'], station: 'chaud' },
  { name: 'Salade de fruits tropicaux', description: 'Ananas, mangue, papaye et fruit de saison.', price: 2000, category: 'Desserts', photo: '/img/ananas.jpg', allergens: [], station: 'dessert' },
  { name: 'Assiette de fruits frais', description: 'Mangue, papaye et ananas, citron vert.', price: 2500, category: 'Desserts', photo: '/img/fruits.jpg', allergens: [], station: 'dessert' },
  { name: 'Jus de bissap', description: 'Fleurs d\'hibiscus, menthe et un peu de gingembre, bien frais.', price: 1000, category: 'Boissons', photo: '/img/bissap.jpg', allergens: [], station: 'bar' },
  { name: 'Cocktail de fruits maison', description: 'Jus de fruits frais pressés, glace pilée.', price: 2000, category: 'Boissons', photo: '/img/jus.jpg', allergens: [], station: 'bar' }
];

const SEED_VERSION = 3;

// Au premier lancement : la carte de démonstration et le compte super admin.
// Les comptes de la cuisine, de la salle et du gérant se créent ensuite dans l'espace super admin.
export async function seed({ log = console.log } = {}) {
  const v = await Counter.findById('seedVersion');
  if ((v?.seq || 0) < SEED_VERSION) {
    await Dish.deleteMany({});
    await Dish.insertMany(DISHES);
    // anciens comptes de démonstration, remplacés par ceux du super admin
    await User.deleteMany({ email: { $in: ['cuisine@chezmarcel.fr', 'salle@chezmarcel.fr', 'gerant@chezmarcel.fr'] } });
    await Counter.findOneAndUpdate({ _id: 'seedVersion' }, { seq: SEED_VERSION }, { upsert: true });
    log(`${DISHES.length} plats créés`);
  }
  const email = (process.env.SUPERADMIN_EMAIL || 'superadmin@tablo.bj').toLowerCase();
  if (!(await User.findOne({ role: 'superadmin' }))) {
    const password = process.env.SUPERADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
    await User.create({ name: 'Super admin', email, role: 'superadmin', passwordHash: await bcrypt.hash(password, 10) });
    log(`SUPER ADMIN CRÉÉ : ${email} / mot de passe : ${password}  (notez-le : il n'est affiché qu'une fois)`);
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const { connectDb, disconnectDb } = await import('./db.js');
  await connectDb();
  await seed();
  if (process.argv.includes('--reset-superadmin')) {
    const password = process.env.SUPERADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
    const u = await User.findOne({ role: 'superadmin' });
    u.passwordHash = await bcrypt.hash(password, 10); u.active = true; await u.save();
    console.log(`SUPER ADMIN : ${u.email} / nouveau mot de passe : ${password}`);
  }
  await disconnectDb();
}
