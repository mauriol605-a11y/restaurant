import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getStaff, logout } from '../api.js';
import { Logo, Icon } from '../components.jsx';
import { home, ROLE_LABEL } from '../roles.js';
import PasswordButton from './PasswordButton.jsx';
import { useAlarm, stopAlarm } from '../alerts.js';
import PunchButton from './PunchButton.jsx';

export const mins = (d) => Math.max(0, Math.floor((Date.now() - new Date(d)) / 1000));
export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

// Cadre clair des postes « Cuisine » et « Salle ».
export function StaffShell({ title, subtitle, tabs, children }) {
  const nav = useNavigate();
  const [menu, setMenu] = useState(false);
  const alarmMsg = useAlarm();
  const [acct, setAcct] = useState(false);
  const s = getStaff();
  if (!s) { window.location.replace('/staff'); return null; }
  const boss = s.user.role === 'gerant' || s.user.role === 'superadmin';
  const out = () => logout().then(() => nav('/staff'));
  return (
    <div className="ws">
      <header className="ws-bar">
        <div className="ws-l">
          {boss && <button className="ico-btn" title="Tableau de bord" aria-label="Tableau de bord" onClick={() => nav(home(s.user.role))}><Icon name="left" size={20} /></button>}
          <Logo size={36} />
        </div>
        <div className="ws-tabs">{tabs}</div>
        <div className="ws-r">
          <button className="ws-av" aria-haspopup="menu" aria-expanded={menu} title="Menu" onClick={() => setMenu(m => !m)}>
            <span className="av" aria-hidden="true">{(s.user.name || '?').trim().charAt(0).toUpperCase()}</span>
            <span className="ws-user"><b>{s.user.name}</b><small>{ROLE_LABEL[s.user.role]}</small></span>
          </button>
          {menu && <><div className="ws-scrim" onClick={() => setMenu(false)} />
            <div className="ws-menu" role="menu">
              {s.user.role !== 'superadmin' && <PunchButton className="menu-punch" onDone={() => setMenu(false)} />}
              <button role="menuitem" onClick={() => { setMenu(false); nav('/staff/aide'); }}><Icon name="help" size={18} />Aide</button>
              <button role="menuitem" onClick={() => { setMenu(false); setAcct(true); }}><Icon name="user" size={18} />Mon compte</button>
              <button role="menuitem" onClick={out}><Icon name="logout" size={18} />Quitter</button>
            </div></>}
        </div>
      </header>
      <PasswordButton hideTrigger open={acct} onClose={() => setAcct(false)} />
      {alarmMsg && <div className="alarm-bar" role="alert"><Icon name="bell" size={26} /><b>{alarmMsg}</b><button onClick={() => stopAlarm()}>Arrêter l'alarme</button></div>}
      <main className="ws-main">
        <div className="ws-head"><h1 className="h">{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
        {children}
      </main>
    </div>
  );
}
