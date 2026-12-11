import bcrypt from 'bcryptjs';
import { User, Dish } from './models.js';

const E = (c) => Math.round(c * 100);
export const DISHES = [
  { name: 'Burrata et tomates anciennes', description: 'Huile d\'olive, basilic, fleur de sel.', price: E(14), category: 'Entrées', photo: '/img/burrata.jpg', allergens: ['Lait'], station: 'froid' },
  { name: 'Salade de saison', description: 'Jeunes pousses, légumes croquants, vinaigrette miel-moutarde.', price: E(11.5), category: 'Entrées', photo: '/img/assiette.jpg', allergens: ['Moutarde'], station: 'froid' },
  { name: 'Tomates, ail et basilic', description: 'Tomates rôties, pain grillé.', price: E(10), category: 'Entrées', photo: '/img/tomates.jpg', allergens: ['Gluten'], station: 'froid' },
  { name: 'Magret de canard', description: 'Poitrine rôtie, jus au miel de châtaignier, gratin dauphinois.', price: E(22), category: 'Plats', photo: '/img/magret.jpg', allergens: ['Lait'], station: 'chaud' },
  { name: 'Risotto aux cèpes', description: 'Parmesan, huile de truffe.', price: E(18.5), category: 'Plats', photo: '/img/risotto.jpg', allergens: ['Lait'], station: 'chaud' },
  { name: 'Filet de bar', description: 'Beurre blanc, légumes de saison.', price: E(24), category: 'Plats', photo: '/img/bar.jpg', allergens: ['Poisson', 'Lait'], station: 'chaud', featured: true },
  { name: 'Tarte fine aux légumes', description: 'Pâte feuilletée, légumes grillés, chèvre frais.', price: E(16), category: 'Plats', photo: '/img/tarte.jpg', allergens: ['Gluten', 'Lait'], station: 'chaud' },
  { name: 'Mousse au chocolat', description: 'Chocolat noir 70 %, fleur de sel.', price: E(8.5), category: 'Desserts', photo: '/img/mousse.jpg', allergens: ['Lait', 'Œufs'], station: 'dessert' },
  { name: 'Spritz maison', description: 'Prosecco, apéritif amer, orange.', price: E(9), category: 'Boissons', photo: '/img/cocktails.jpg', allergens: [], station: 'bar' }
];

export async function seed({ reset = false, log = console.log } = {}) {
  if (reset) { await Dish.deleteMany({}); await User.deleteMany({}); }
  if (!(await Dish.countDocuments())) { await Dish.insertMany(DISHES); log(`${DISHES.length} plats créés`); }
  const accounts = [
    ['Chef Marcel', 'cuisine@chezmarcel.fr', 'cuisine'],
    ['Léo', 'salle@chezmarcel.fr', 'salle'],
    ['Marcel (gérant)', 'gerant@chezmarcel.fr', 'gerant']
  ];
  for (const [name, email, role] of accounts) {
    if (!(await User.findOne({ email }))) {
      await User.create({ name, email, role, passwordHash: await bcrypt.hash(process.env.SEED_PASSWORD || 'motdepasse', 10) });
      log(`Compte créé : ${email}`);
    }
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const { connectDb, disconnectDb } = await import('./db.js');
  await connectDb();
  await seed({ reset: process.argv.includes('--reset') });
  await disconnectDb();
}
