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
    api('/menu').then(d => setDishes(d.filter(x => x.available).slice(0, 8))).catch(() => {});
    return () => window.removeEventListener('scroll', f);
  }, []);
  return (
    <div className="land">
      <header className={'nav' + (solid ? ' solid' : '')}>
        <div className="row"><Back to="/" label="Scanner" variant={solid ? '' : 'glass'} /><Logo /></div>
        <nav className="links" aria-label="Sections"><a href="#fonctionnement">Fonctionnement</a><a href="#restaurant">Pour le restaurant</a><a href="#carte">La carte</a><a href="#questions">Questions</a></nav>
        <div className="row"><Link to="/staff" className="btn sm line auto hide-s" style={{ background: 'transparent', color: 'inherit', borderColor: 'currentColor' }}>Espace restaurant</Link><Link to="/demo" className="btn sm red auto">Démo</Link></div>
      </header>

      <section className="hero-l">
        <img src="/img/hero.jpg" alt="" style={{ objectPosition: '50% 35%' }} />
        <div className="in-sec">
          <span className="pill" style={{ background: 'rgba(255,255,255,.14)', color: '#fff' }}>Pour les restaurants, maquis et bars du Bénin</span>
          <h1 className="h" style={{ marginTop: 18 }}>Vos clients commandent. Votre équipe sert plus vite.</h1>
          <p className="lead">Chaque table a son QR code. Le client scanne, choisit ses plats en FCFA et l'envoie. La cuisine reçoit le ticket à l'instant, la salle sait où servir.</p>
          <div className="cta-row"><Link to="/demo" className="btn red">Essayer la démo</Link><Link to="/" className="btn" style={{ background: 'transparent', border: '1.5px solid rgba(255,255,255,.4)' }}>Scanner un QR code</Link></div>
        </div>
      </section>

      <div className="facts">
        <div><b className="h">0</b><span className="mute">application à installer</span></div>
        <div><b className="h">FCFA</b><span className="mute">carte et addition en francs CFA</span></div>
        <div><b className="h">Direct</b><span className="mute">tickets en cuisine en temps réel</span></div>
        <div><b className="h">1 QR</b><span className="mute">par table, prêt à imprimer</span></div>
      </div>

      <section className="sec sand" id="fonctionnement"><div className="in-sec">
        <div className="eyebrow">Fonctionnement</div>
        <h2 className="h big">Du scan au plat servi, en quatre étapes.</h2>
        <div className="grid g3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))' }}>
          {[['1', 'Je scanne', 'Le QR code posé sur la table ouvre la carte, sans application.', 'cliente'], ['2', 'Je choisis', 'Photos, prix en FCFA et précisions pour la cuisine : piment à part, sans oignon…', 'poulet'], ['3', 'La cuisine prépare', 'Le ticket arrive en direct avec le chrono et les remarques du client.', 'cuisiniere'], ['4', 'On me sert', 'Un serveur apporte le plat à la bonne table. Le client suit tout depuis son espace.', 'serveuse']].map(([n, t, d, k]) => (
            <div key={n} className="ph"><img src={`/img/${k}.jpg`} alt="" /><div><div className="num">{n}</div><div className="h" style={{ fontSize: 26 }}>{t}</div><p>{d}</p></div></div>))}
        </div>
      </div></section>

      <section className="sec light" id="restaurant"><div className="in-sec">
        <div className="split">
          <div className="pic"><img src="/img/chef.jpg" alt="Un chef cuisinier au travail dans sa cuisine" style={{ objectPosition: '50% 30%' }} /></div>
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
        <p className="lead">Plat épuisé, nouveau prix, nouvelle photo : le gérant modifie, les clients voient le changement tout de suite. Voici la carte de démonstration.</p>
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

      <section className="sec sand" id="questions"><div className="in-sec split" style={{ alignItems: 'start' }}>
        <div><div className="eyebrow">Questions fréquentes</div><h2 className="h big" style={{ fontSize: 'clamp(30px,4.4vw,50px)' }}>Ce qu'on nous demande souvent.</h2></div>
        <div className="faq">{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </div></section>

      <section className="sec" style={{ background: 'var(--red)', color: '#fff' }}><div className="in-sec row wrap" style={{ justifyContent: 'space-between', gap: 24 }}>
        <h2 className="h big" style={{ margin: 0, maxWidth: 700 }}>Prêt à servir plus vite ?</h2>
        <Link to="/demo" className="btn white auto" style={{ height: 64, padding: '0 36px', fontSize: 18 }}>Essayer la démo</Link>
      </div></section>
      <footer className="foot"><Logo color="#fff" /><span style={{ fontSize: 13, color: '#9A958B' }}>Démonstration · {BRAND.city} · Photos Unsplash, noms et prix d'exemple · Table de démo n° {DEMO_TABLE}</span></footer>
    </div>
  );
}
