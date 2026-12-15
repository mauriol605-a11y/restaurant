import React from 'react';
import { useNavigate } from 'react-router-dom';
import { getStaff, logout } from '../api.js';
import { Back, Logo } from '../components.jsx';
import { home, ROLE_LABEL } from '../roles.js';
import PasswordButton from './PasswordButton.jsx';

export const mins = (d) => Math.max(0, Math.floor((Date.now() - new Date(d)) / 1000));
export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

// Cadre clair des postes « Cuisine » et « Salle ».
export function StaffShell({ title, subtitle, tabs, children }) {
  const nav = useNavigate();
  const s = getStaff();
  if (!s) { window.location.replace('/staff'); return null; }
  const boss = s.user.role === 'gerant' || s.user.role === 'superadmin';
  const out = () => logout().then(() => nav('/staff'));
  return (
    <div className="ws">
      <header className="ws-bar">
        <div className="ws-l">
          {boss && <Back to={home(s.user.role)} label="Tableau de bord" />}
          <Logo size={40} />
        </div>
        <div className="ws-tabs">{tabs}</div>
        <div className="ws-r">
          <span className="ws-user"><b>{s.user.name}</b><small>{ROLE_LABEL[s.user.role]}</small></span>
          <button className="ws-quit" onClick={() => nav('/staff/aide')}>Aide</button>
          <PasswordButton />
          <button className="ws-quit" onClick={out}>Quitter</button>
        </div>
      </header>
      <main className="ws-main">
        <div className="ws-head"><h1 className="h">{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
        {children}
      </main>
    </div>
  );
}

