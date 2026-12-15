import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getStaff, setStaff } from '../api.js';
import { Logo } from '../components.jsx';
import { ROLE_LABEL } from '../roles.js';
import PasswordButton from './PasswordButton.jsx';

// Cadre clair du gérant et du super admin : menu à gauche (ou en haut sur mobile).
export default function AdminLayout({ active, image = 'cuisine', title, subtitle, action, children }) {
  const nav = useNavigate();
  const s = getStaff();
  const root = s.user.role === 'superadmin';
  const items = [
    ...(root ? [['admin', '/staff/admin', 'Comptes du personnel']] : []),
    ['overview', '/staff/gerant', 'Vue d\'ensemble'],
    ['cuisine', '/staff/cuisine', 'Cuisine'],
    ['salle', '/staff/salle', 'Salle'],
    ['carte', '/staff/gerant/carte', 'La carte'],
    ['rapports', '/staff/gerant/rapports', 'Rapports'],
    ['journal', '/staff/gerant/journal', 'Journal des actions'],
    ['qr', '/staff/gerant/qr', 'QR codes des tables']
  ];
  const out = () => { setStaff(null); nav('/staff'); };
  return (
    <div className="admin">
      <aside className="side"><img className="bg" src="/img/cuisine.jpg" alt="" /><div className="sh" />
        <div style={{ padding: '0 6px 18px', flex: 'none' }} className="row"><Logo color="#fff" /></div>
        <nav className="nvs" aria-label="Navigation">{items.map(([k, to, l]) => <Link key={k} to={to} className={'nv' + (active === k ? ' on' : '')}>{l}</Link>)}</nav>
        <PasswordButton className="nv" label="Mon mot de passe" />
        <button className="nv" onClick={out} style={{ flex: 'none' }}>Se déconnecter</button>
        <div className="hide-m" style={{ marginTop: 'auto', borderRadius: 22, overflow: 'hidden', height: 170, position: 'relative' }}>
          <img src="/img/hote.jpg" alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 25%' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg,rgba(0,0,0,.85),rgba(0,0,0,.05) 70%)' }} />
          <div style={{ position: 'absolute', left: 14, right: 14, bottom: 12 }}><div className="h" style={{ fontSize: 17, lineHeight: 1.1 }}>{s.user.name}</div><div style={{ fontSize: 12.5, opacity: .8 }}>{ROLE_LABEL[s.user.role]}</div></div>
        </div>
      </aside>
      <main className="main">
        <div className="ph-head">
          <div><div className="eyebrow">{ROLE_LABEL[s.user.role]}</div><h1 className="h">{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
          {action}
        </div>
        {children}
      </main>
    </div>
  );
}

