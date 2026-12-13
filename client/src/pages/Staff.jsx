import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getStaff, setStaff } from '../api.js';
import { Icon, Logo } from '../components.jsx';
import { useTick } from '../useLive.js';
import { ROLE_LABEL } from '../roles.js';

export const mins = (d) => Math.max(0, Math.floor((Date.now() - new Date(d)) / 1000));
export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

// Écran de service sombre : cuisine, salle et vue d'ensemble partagent ce cadre.
export function StaffShell({ active, title, subtitle, tabs, children }) {
  const nav = useNavigate();
  const s = getStaff();
  const boss = s.user.role === 'gerant' || s.user.role === 'superadmin';
  const root = s.user.role === 'superadmin';
  useTick(15000);
  const out = () => { setStaff(null); nav('/staff'); };
  const links = boss ? [
    ...(root ? [['admin', '/staff/admin', 'Comptes']] : []),
    ['overview', '/staff/gerant', "Vue d'ensemble"],
    ['cuisine', '/staff/cuisine', 'Cuisine'],
    ['salle', '/staff/salle', 'Salle'],
    ['carte', '/staff/gerant/carte', 'La carte'],
    ['qr', '/staff/gerant/qr', 'QR codes']
  ] : [];
  const now = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="ops">
      <header className="ops-bar">
        <Logo color="#fff" />
        {links.length > 0 && <nav className="ops-nav" aria-label="Navigation">{links.map(([k, to, l]) => <Link key={k} to={to} className={active === k ? 'on' : ''}>{l}</Link>)}</nav>}
        <div className="ops-right">
          <span className="ops-clock"><Icon name="clock" size={16} />{now}</span>
          <span className="ops-user"><b>{s.user.name}</b><small>{ROLE_LABEL[s.user.role]}</small></span>
          <button className="ops-quit" onClick={out}>Quitter</button>
        </div>
      </header>
      <main className="ops-main">
        <div className="ops-head">
          <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
          {tabs}
        </div>
        {children}
      </main>
    </div>
  );
}

