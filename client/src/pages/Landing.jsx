import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

export const Logo = ({ color }) => <span className="h logo" style={color ? { color } : null}><i />tablo</span>;

export default function Landing() {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const f = () => setSolid(window.scrollY > 120);
    f(); window.addEventListener('scroll', f); return () => window.removeEventListener('scroll', f);
  }, []);
  return (
    <div className="land">
      <div className={'nav' + (solid ? ' solid' : '')}>
        <Logo />
        <div className="row">
          <Link to="/staff" className="btn line sm" style={{ borderColor: 'currentColor', background: 'transparent', color: 'inherit' }}>Espace restaurant</Link>
          <Link to="/t/12" className="btn red sm">Voir la démo</Link>
        </div>
      </div>
      <section style={{ position: 'relative', minHeight: '92vh', display: 'flex', alignItems: 'center', padding: '120px 28px 60px', overflow: 'hidden' }}>
        <img className="bg" src="/img/terrasse.jpg" alt="" /><div className="shade" />
        <div style={{ position: 'relative', maxWidth: 820 }}>
          <h1 className="h">Libérez vos serveurs. Servez plus de tables.</h1>
          <p style={{ fontSize: 20, lineHeight: 1.5, color: '#C9C5BB', maxWidth: 480, marginTop: 24 }}>Vos clients scannent, commandent et suivent leur plat depuis leur téléphone.</p>
          <div className="cta-row">
            <Link to="/t/12" className="btn red">Essayer comme un client</Link>
            <Link to="/staff" className="btn" style={{ background: 'transparent', border: '1.5px solid rgba(255,255,255,.35)' }}>Voir la cuisine</Link>
          </div>
        </div>
      </section>
      <section className="band">
        <div className="lbl" style={{ color: 'var(--red)' }}>Comment ça marche</div>
        <h2 className="h">Du scan au premier plat, sans lever la main.</h2>
        <div className="grid3">
          <div className="c"><img src="/img/scan.jpg" alt="" /><div><div className="h" style={{ fontSize: 30 }}>1 · Je scanne</div><p>Le QR code posé sur la table ouvre la carte. Pas d'application.</p></div></div>
          <div className="c"><img src="/img/cuisine.jpg" alt="" /><div><div className="h" style={{ fontSize: 30 }}>2 · La cuisine reçoit</div><p>Le ticket arrive en direct, avec chrono et allergies.</p></div></div>
          <div className="c"><img src="/img/serveur.jpg" alt="" /><div><div className="h" style={{ fontSize: 30 }}>3 · Je suis servi</div><p>Un serveur apporte le plat à la bonne table.</p></div></div>
        </div>
      </section>
    </div>
  );
}
