import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fcfa } from '../api.js';
import { Back, Logo } from '../components.jsx';
import { BRAND, DEMO_TABLE } from '../brand.js';

const FAQ = [
  ['Mes clients doivent-ils installer une application ?', 'Non. Le QR code ouvre la carte directement dans le navigateur du téléphone, sur n\'importe quel smartphone.'],
  ['Faut-il créer un compte pour commander ?', 'Non. Le client indique son nom, son téléphone et son numéro de table, puis il commande.'],
  ['Comment le client règle-t-il ?', 'Au serveur, à la fin du repas, en espèces, par carte ou comme vous le faites déjà. Le paiement en ligne pourra être ajouté ensuite.'],
  ['Les prix sont-ils en FCFA ?', 'Oui. Toute la carte et l\'addition sont en francs CFA.'],
  ['Puis-je modifier ma carte pendant le service ?', 'Oui. Un plat épuisé disparaît tout de suite chez tous les clients, et un nouveau plat apparaît aussitôt.'],
  ['Qui peut se connecter côté restaurant ?', 'Chaque personne a son propre identifiant, créé par l\'administrateur : cuisine, salle ou gérant. Chacun ne voit que son poste.']
];

export default function Landing() {
  const [solid, setSolid] = useState(false);
  const [dishes, setDishes] = useState([]);
  useEffect(() => {
    const f = () => setSolid(window.scrollY > 80);
    f(); window.addEventListener('scroll', f, { passive: true });
    api('/menu').then(d => { const av = d.filter(x => x.available); const order = ['Pizzas', 'Pâtes', 'Burgers', 'Glaces', 'Boissons']; setDishes(order.flatMap(c => av.filter(x => x.category === c).slice(0, c === 'Pizzas' ? 2 : 1))) }).catch(() => {});
    return () => window.removeEventListener('scroll', f);
  }, []);
  return (
    <div className="land" id="top">
      <header className={'nav' + (solid ? ' solid' : '')}>
        <a href="#top" className="nav-logo" aria-label="Ci Gusta, haut de page"><Logo /></a>
        <nav className="links" aria-label="Sections"><a href="#cigusta">Ci Gusta</a><a href="#fonctionnement">Comment ça marche</a><a href="#carte">La carte</a><a href="#infos">Infos pratiques</a><a href="#questions">Questions</a></nav>
        <div className="nav-cta"><Link to="/staff" className="nav-link">Espace restaurant</Link><Link to="/" className="nav-scan"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/></svg>Scanner</Link></div>
      </header>

      <section className="hero-l">
        <img src="/img/hero.jpg" alt="" style={{ objectPosition: '50% 35%' }} />
        <div className="in-sec">
          <h1 className="h">Commandez depuis votre table chez Ci Gusta.</h1>
          <p className="lead">Pizzas, pâtes, burgers et glaces artisanales à Cotonou. Scannez le QR code de votre table, choisissez vos plats en FCFA : la cuisine les prépare tout de suite.</p>
          <div className="cta-row"><Link to="/" className="btn red">Scanner le QR de ma table</Link><Link to="/demo" className="btn" style={{ background: 'transparent', border: '1.5px solid rgba(255,255,255,.4)' }}>Voir la démo</Link></div>
        </div>
      </section>

      <div className="facts">
        <div><b className="h">Pizzas</b><span className="mute">environ 20 recettes, de 5 000 à 6 500 FCFA</span></div>
        <div><b className="h">Glaces</b><span className="mute">cornets et coupes, de 3 000 à 4 200 FCFA</span></div>
        <div><b className="h">Burgers</b><span className="mute">de 3 000 à 4 800 FCFA</span></div>
        <div><b className="h">8h – 23h</b><span className="mute">tous les jours, à Cotonou</span></div>
      </div>


      <section className="sec light" id="cigusta"><div className="in-sec">
        <div className="split">
          <div>
            <div className="eyebrow">Ci Gusta · Cotonou</div>
            <h2 className="h big" style={{ fontSize: 'clamp(30px,4.4vw,50px)' }}>Le glacier et restaurant italien de Cotonou.</h2>
            <p className="lead" style={{ color: 'var(--mute)' }}>Ci Gusta, « the real Italian cuisine » : des glaces artisanales, des pizzas, des pâtes fraîches, des burgers et du café italien. La marque est née à Reggio Emilia (Italie) et s'est ouverte au monde grâce à un réseau de restaurants lancé en 2011 ; à Cotonou, elle vous accueille tous les jours.</p>
            <ul className="checks">
              <li><span><b>Pizzas :</b> une vingtaine de recettes, de la Margherita à la pizza au poulet.</span></li>
              <li><span><b>Pâtes :</b> bolognaise, arrabbiata, pomodoro.</span></li>
              <li><span><b>Glaces :</b> cornets, coupes gourmandes, chocolat noir, vanille.</span></li>
              <li><span><b>Café italien</b> et boissons fraîches pour finir le repas.</span></li>
            </ul>
          </div>
          <div className="pic"><img src="/img/pizza3.jpg" alt="Pizza Margherita cuite au feu" /></div>
        </div>
      </div></section>

      <section className="sec sand" id="fonctionnement"><div className="in-sec">
        <div className="eyebrow">Fonctionnement</div>
        <h2 className="h big">Du scan au plat servi, en quatre étapes.</h2>
        <div className="grid g3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))' }}>
          {[['1', 'Je scanne', 'Le QR code posé sur la table ouvre la carte, sans application.', 'cliente'], ['2', 'Je choisis', 'Photos, prix en FCFA et précisions pour la cuisine : sans oignon, bien cuite…', 'pizza2'], ['3', 'La cuisine prépare', 'Le ticket arrive en direct avec le chrono et les remarques du client.', 'cuisiniere'], ['4', 'On me sert', 'Un serveur apporte le plat à la bonne table. Le client suit tout depuis son espace.', 'serveuse']].map(([n, t, d, k]) => (
            <div key={n} className="ph"><img src={`/img/${k}.jpg`} alt="" /><div><div className="num">{n}</div><div className="h" style={{ fontSize: 26 }}>{t}</div><p>{d}</p></div></div>))}
        </div>
      </div></section>

      <section className="sec light" id="restaurant"><div className="in-sec">
        <div className="split">
          <div className="pic"><img src="/img/cuisiniere.jpg" alt="Une cuisinière souriante devant ses fourneaux" /></div>
          <div>
            <div className="eyebrow">Pour le restaurant</div>
            <h2 className="h big" style={{ fontSize: 'clamp(30px,4.4vw,50px)' }}>Un tableau de bord pour chaque poste.</h2>
            <ul className="checks">
              <li><span><b>Cuisine :</b> tickets triés par attente, allergies en rouge, bouton « Plat prêt ».</span></li>
              <li><span><b>Salle :</b> plan des tables en couleur, appels et additions, plats à servir.</span></li>
              <li><span><b>Gérant :</b> chiffres du jour, carte modifiable en un clic, QR codes des tables.</span></li>
              <li><span><b>Super admin :</b> crée l'identifiant de chaque employé et peut le désactiver.</span></li>
            </ul>
            <div className="cta-row"><Link to="/staff" className="btn">Ouvrir l'espace restaurant</Link></div>
          </div>
        </div>
      </div></section>

      <section className="sec dark" id="carte"><div className="in-sec">
        <div className="eyebrow">La carte</div>
        <h2 className="h big">Une carte qui vit pendant le service.</h2>
        <p className="lead">Plat épuisé, nouveau prix, nouvelle photo : le gérant modifie, les clients voient le changement tout de suite. Voici quelques plats de la carte.</p>
        <div className="menu-strip">
          {dishes.map(d => <div key={d._id} className="m"><div className="tile"><img src={d.photo} alt={d.name} /></div><div><b style={{ fontSize: 15 }}>{d.name}</b><div className="mute" style={{ marginTop: 4, fontWeight: 700 }}>{fcfa(d.price)}</div></div></div>)}
        </div>
      </div></section>

      <section className="sec light"><div className="in-sec">
        <div className="eyebrow">Pourquoi tablo</div>
        <h2 className="h big">Moins de va-et-vient, plus de tables servies.</h2>
        <div className="grid g3">
          {[['⏱️', 'Des commandes sans attente', 'Le client commande dès qu\'il est prêt, sans chercher un serveur.'], ['✅', 'Moins d\'erreurs', 'Chaque ticket est écrit par le client : plus de plat mal noté.'], ['📈', 'Un panier plus grand', 'Les photos et la suggestion du chef donnent envie de commander plus.'], ['📱', 'Sur tous les téléphones', 'Aucune installation, aucun compte : le navigateur suffit.'], ['🧾', 'Addition simple', 'Le client demande l\'addition, la partage et le serveur arrive.'], ['🔒', 'Accès par poste', 'Chaque employé a son identifiant et ne voit que son écran.']].map(([i, t, d]) => <div key={t} className="feat"><div className="ic">{i}</div><div className="h" style={{ fontSize: 22 }}>{t}</div><p className="mute" style={{ lineHeight: 1.5, marginBottom: 0 }}>{d}</p></div>)}
        </div>
      </div></section>

      <section className="sec dark" id="infos"><div className="in-sec">
        <div className="eyebrow">Infos pratiques</div>
        <h2 className="h big">Venez nous voir à Cotonou.</h2>
        <div className="grid g3">
          <div className="feat dk"><div className="ic">📍</div><div className="h" style={{ fontSize: 22 }}>Adresse</div><p>Rue 449, avenue Saint-Michel, angle rue 238, Cotonou. Un second point de vente se trouve sur la route de l'aéroport.</p></div>
          <div className="feat dk"><div className="ic">🕗</div><div className="h" style={{ fontSize: 22 }}>Horaires</div><p>Tous les jours, de 8h à 23h.</p></div>
          <div className="feat dk"><div className="ic">📞</div><div className="h" style={{ fontSize: 22 }}>Téléphone</div><p><a href="tel:+22996390101" style={{ textDecoration: 'underline' }}>+229 96 39 01 01</a></p></div>
        </div>
      </div></section>

      <section className="sec sand" id="questions"><div className="in-sec split" style={{ alignItems: 'start' }}>
        <div><div className="eyebrow">Questions fréquentes</div><h2 className="h big" style={{ fontSize: 'clamp(30px,4.4vw,50px)' }}>Ce qu'on nous demande souvent.</h2></div>
        <div className="faq">{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </div></section>

      <section className="sec" style={{ background: 'var(--red)', color: '#fff' }}><div className="in-sec row wrap" style={{ justifyContent: 'space-between', gap: 24 }}>
        <h2 className="h big" style={{ margin: 0, maxWidth: 700 }}>Une envie de pizza ou de glace ?</h2>
        <Link to="/" className="btn white auto" style={{ height: 64, padding: '0 36px', fontSize: 18 }}>Commander à ma table</Link>
      </div></section>
      <footer className="foot"><Logo color="#fff" /><span style={{ fontSize: 13, color: '#9A958B' }}>{BRAND.name} · {BRAND.city} · Commande à table par tablo · Photos Unsplash à titre d'illustration · <Link to="/demo" style={{ textDecoration: 'underline' }}>Démo</Link> · <Link to="/staff" style={{ textDecoration: 'underline' }}>Espace restaurant</Link></span></footer>
    </div>
  );
}
