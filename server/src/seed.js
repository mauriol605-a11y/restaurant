import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { User, Dish, Counter, ensureIndexes } from './models.js';

// Prix en FCFA (franc CFA, sans décimales).
export const DISHES = [
  { name: 'Pizza Margherita', description: 'Tomate, mozzarella fior di latte, basilic frais.', price: 5000, category: 'Pizzas', photo: '/img/pizza3.jpg', allergens: ['Gluten', 'Lactose'], station: 'chaud', featured: true },
  { name: 'Pizza Reine', description: 'Tomate, mozzarella, jambon, champignons.', price: 5500, category: 'Pizzas', photo: '/img/pizza1.jpg', allergens: ['Gluten', 'Lactose'], station: 'chaud' },
  { name: 'Pizza Poulet', description: 'Poulet mariné, oignons rouges, mozzarella, herbes.', price: 6000, category: 'Pizzas', photo: '/img/pizza2.jpg', allergens: ['Gluten', 'Lactose'], station: 'chaud' },
  { name: 'Pizza Pepperoni', description: 'Tomate, mozzarella, pepperoni, olives.', price: 6500, category: 'Pizzas', photo: '/img/pizza4.jpg', allergens: ['Gluten', 'Lactose'], station: 'chaud' },
  { name: 'Penne all\'arrabbiata', description: 'Penne, sauce tomate pimentée, parmesan.', price: 4500, category: 'Pâtes', photo: '/img/pates1.jpg', allergens: ['Gluten', 'Lactose'], station: 'chaud' },
  { name: 'Tagliatelles à la bolognaise', description: 'Pâtes fraîches, sauce bolognaise mijotée.', price: 5000, category: 'Pâtes', photo: '/img/pates2.jpg', allergens: ['Gluten'], station: 'chaud' },
  { name: 'Spaghetti pomodoro', description: 'Spaghetti, sauce tomate maison et basilic.', price: 4000, category: 'Pâtes', photo: '/img/pates3.jpg', allergens: ['Gluten'], station: 'chaud' },
  { name: 'Burger classique', description: 'Bœuf, cheddar, salade, tomate, oignon, sauce maison.', price: 3500, category: 'Burgers', photo: '/img/burger1.jpg', allergens: ['Gluten', 'Lactose'], station: 'chaud' },
  { name: 'Burgers duo', description: 'Deux mini burgers servis avec des frites.', price: 4800, category: 'Burgers', photo: '/img/burger2.jpg', allergens: ['Gluten', 'Lactose'], station: 'chaud' },
  { name: 'Cornet de glace vanille', description: 'Glace artisanale à la vanille, cornet gaufré.', price: 3000, category: 'Glaces', photo: '/img/glace1.jpg', allergens: ['Lactose'], station: 'dessert' },
  { name: 'Cornet chocolat noir', description: 'Glace au chocolat noir intense, cornet gaufré.', price: 3500, category: 'Glaces', photo: '/img/glace2.jpg', allergens: ['Lactose'], station: 'dessert' },
  { name: 'Coupe gourmande', description: 'Trois boules au choix, pépites colorées.', price: 4200, category: 'Glaces', photo: '/img/glace3.jpg', allergens: ['Lactose'], station: 'dessert' },
  { name: 'Café espresso', description: 'Espresso italien serré.', price: 1000, category: 'Boissons', photo: '/img/cafe1.jpg', allergens: [], station: 'bar' },
  { name: 'Café glacé', description: 'Espresso, glace et lait froid.', price: 2000, category: 'Boissons', photo: '/img/cafe2.jpg', allergens: ['Lactose'], station: 'bar' }
];

// Options proposées sur la carte de démonstration (le gérant peut les modifier).
const PIZZA_OPTS = [
  { name: 'Taille', required: true, choices: [{ label: 'Moyenne', extra: 0 }, { label: 'Grande', extra: 1500 }] },
  { name: 'Suppléments', required: false, choices: [{ label: 'Double fromage', extra: 500 }, { label: 'Olives', extra: 300 }, { label: 'Piment', extra: 0 }] }
];
const OPTS = {
  Pizzas: PIZZA_OPTS,
  Pâtes: [{ name: 'Sauce', required: false, choices: [{ label: 'Parmesan en plus', extra: 300 }, { label: 'Piment', extra: 0 }] }],
  Burgers: [{ name: 'Cuisson', required: true, choices: [{ label: 'À point', extra: 0 }, { label: 'Bien cuit', extra: 0 }] }, { name: 'Supplément', required: false, choices: [{ label: 'Frites', extra: 1000 }, { label: 'Fromage', extra: 300 }] }],
  Glaces: [{ name: 'Parfum', required: true, choices: [{ label: 'Vanille', extra: 0 }, { label: 'Chocolat', extra: 0 }, { label: 'Fraise', extra: 0 }] }]
};
for (const d of DISHES) if (OPTS[d.category] && !d.name.startsWith('Cornet') && !d.name.startsWith('Burgers duo') && !d.name.startsWith('Coupe')) d.options = OPTS[d.category];

// Traductions anglaises des plats de démonstration (ajoutées sans toucher aux plats déjà modifiés).
const EN = {
  'Pizza Margherita': ['Margherita Pizza', 'Tomato, fior di latte mozzarella, fresh basil.'],
  'Pizza Reine': ['Reine Pizza', 'Tomato, mozzarella, ham, mushrooms.'],
  'Pizza Poulet': ['Chicken Pizza', 'Marinated chicken, red onions, mozzarella, herbs.'],
  'Pizza Pepperoni': ['Pepperoni Pizza', 'Tomato, mozzarella, pepperoni, olives.'],
  "Penne all'arrabbiata": ["Penne all'arrabbiata", 'Penne, spicy tomato sauce, parmesan.'],
  'Tagliatelles à la bolognaise': ['Tagliatelle bolognese', 'Fresh pasta, slow-cooked bolognese sauce.'],
  'Spaghetti pomodoro': ['Spaghetti pomodoro', 'Spaghetti, homemade tomato sauce and basil.'],
  'Burger classique': ['Classic burger', 'Beef, cheddar, lettuce, tomato, onion, house sauce.'],
  'Burgers duo': ['Burger duo', 'Two mini burgers served with fries.'],
  'Cornet de glace vanille': ['Vanilla ice cream cone', 'Artisan vanilla ice cream, waffle cone.'],
  'Cornet chocolat noir': ['Dark chocolate cone', 'Intense dark chocolate ice cream, waffle cone.'],
  'Coupe gourmande': ['Gourmet sundae', 'Three scoops of your choice, colourful sprinkles.'],
  'Café espresso': ['Espresso', 'Tight Italian espresso.'],
  'Café glacé': ['Iced coffee', 'Espresso, ice cream and cold milk.']
};
for (const d of DISHES) if (EN[d.name]) { d.nameEn = EN[d.name][0]; d.descriptionEn = EN[d.name][1]; }

const SEED_VERSION = 5;

// Au premier lancement : la carte de démonstration et le compte super admin.
// Les comptes de la cuisine, de la salle et du gérant se créent ensuite dans l'espace super admin.
export async function seed({ log = console.log } = {}) {
  await ensureIndexes();
  const v = await Counter.findById('seedVersion');
  if ((v?.seq || 0) < SEED_VERSION) {
    await Dish.deleteMany({});
    await Dish.insertMany(DISHES);
    // anciens comptes de démonstration, remplacés par ceux du super admin
    await User.deleteMany({ email: { $in: ['cuisine@chezmarcel.fr', 'salle@chezmarcel.fr', 'gerant@chezmarcel.fr'] } });
    await Counter.findOneAndUpdate({ _id: 'seedVersion' }, { seq: SEED_VERSION }, { upsert: true });
    log(`${DISHES.length} plats créés`);
  }
  for (const [fr, [name, description]] of Object.entries(EN)) await Dish.updateOne({ name: fr, nameEn: { $in: [null, ''] } }, { $set: { nameEn: name, descriptionEn: description } });
  const email = (process.env.SUPERADMIN_EMAIL || 'superadmin@tablo.bj').toLowerCase();
  if (!(await User.findOne({ role: 'superadmin' }))) {
    const password = process.env.SUPERADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
    await User.create({ name: 'Super admin', email, role: 'superadmin', passwordHash: await bcrypt.hash(password, 10) });
    // Un mot de passe fourni par l'environnement n'est jamais écrit dans les journaux.
    log(process.env.SUPERADMIN_PASSWORD ? `SUPER ADMIN CRÉÉ : ${email} (mot de passe fourni par SUPERADMIN_PASSWORD, à changer après la première connexion)` : `SUPER ADMIN CRÉÉ : ${email} / mot de passe : ${password}  (notez-le : il n'est affiché qu'une fois)`);
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const { connectDb, disconnectDb } = await import('./db.js');
  await connectDb();
  await seed();
  if (process.argv.includes('--reset-superadmin')) {
    const password = process.env.SUPERADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
    const u = await User.findOne({ role: 'superadmin' });
    u.passwordHash = await bcrypt.hash(password, 11); u.active = true; u.lockedUntil = undefined; u.failedLogins = 0; u.tokenVersion = (u.tokenVersion || 0) + 1; await u.save();
    console.log(`SUPER ADMIN : ${u.email} / nouveau mot de passe : ${password}`);
  }
  await disconnectDb();
}
