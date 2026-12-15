import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getStaff, logout } from '../api.js';
import { Logo } from '../components.jsx';
import { ROLE_LABEL } from '../roles.js';
import PasswordButton from './PasswordButton.jsx';

// Cadre clair du gérant et du super admin : menu à gauche (ou en haut sur mobile).
export default function AdminLayout({ active, image = 'cuisine', title, subtitle, action, children }) {
  const nav = useNavigate();
  const s = getStaff();
  if (!s) { window.location.replace('/staff'); return null; }
  const root = s.user.role === 'superadmin';
  const items = [
    ...(root ? [['admin', '/staff/admin', 'Comptes du personnel']] : []),
    ['overview', '/staff/gerant', 'Vue d\'ensemble'],
    ['cuisine', '/staff/cuisine', 'Cuisine'],
    ['salle', '/staff/salle', 'Salle'],
    ['carte', '/staff/gerant/carte', 'La carte'],
    ['rapports', '/staff/gerant/rapports', 'Rapports'],
    ['journal', '/staff/gerant/journal', 'Journal des actions'],
    ['tables', '/staff/gerant/tables', 'Plan de salle'],
    ['qr', '/staff/gerant/qr', 'QR codes des tables'],
    ['horaires', '/staff/gerant/horaires', 'Horaires du personnel'],
    ['aide', '/staff/aide', 'Aide et guides']
  ];
  const out = () => logout().then(() => nav('/staff'));
  return (
    <div className="admin">
      <aside className="side">
        <div style={{ padding: '0 6px 18px', flex: 'none' }} className="row"><Logo size={44} /></div>
        <nav className="nvs" aria-label="Navigation">{items.map(([k, to, l]) => <Link key={k} to={to} className={'nv' + (active === k ? ' on' : '')}>{l}</Link>)}</nav>
        <PasswordButton className="nv" label="Mon compte" />
        <button className="nv" onClick={out} style={{ flex: 'none' }}>Se déconnecter</button>
        <div className="side-user hide-m"><b>{s.user.name}</b><small>{ROLE_LABEL[s.user.role]}</small></div>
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

