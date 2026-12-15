import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getStaff, logout } from '../api.js';
import { Logo, Icon } from '../components.jsx';
import { ROLE_LABEL } from '../roles.js';
import PasswordButton from './PasswordButton.jsx';
import PunchButton from './PunchButton.jsx';

// Cadre clair du gérant et du super admin : menu à gauche (ou en haut sur mobile).
export default function AdminLayout({ active, title, subtitle, action, children }) {
  const nav = useNavigate();
  const [drawer, setDrawer] = useState(false);
  const [acct, setAcct] = useState(false);
  const s = getStaff();
  if (!s) { window.location.replace('/staff'); return null; }
  if (s.user.need2fa) return (
    <div className="shell cream"><div className="phone cream"><div className="page" style={{ paddingTop: 40, gap: 16, maxWidth: 520, margin: '0 auto' }}>
      <h1 className="h" style={{ margin: 0, fontSize: 30 }}>Une étape de sécurité est requise</h1>
      <div className="card col" style={{ gap: 12 }}>
        <span>Pour protéger les ventes, les comptes et les données de vos clients, le gérant et le super admin doivent activer la <b>double authentification</b> : un code à 6 chiffres, donné par une application sur votre téléphone, en plus du mot de passe.</span>
        <PasswordButton className="btn red" label="Activer la double authentification" defaultOpen />
        <button className="btn line" onClick={() => { logout(); nav('/staff'); }}>Se déconnecter</button>
      </div>
    </div></div></div>
  );
  const root = s.user.role === 'superadmin';
  const groups = [
    ['Service', [['overview', '/staff/gerant', 'Vue d\'ensemble', 'grid'], ['cuisine', '/staff/cuisine', 'Cuisine', 'flame'], ['salle', '/staff/salle', 'Salle', 'utensils']]],
    ['Gestion', [['carte', '/staff/gerant/carte', 'La carte', 'book'], ['rapports', '/staff/gerant/rapports', 'Rapports', 'chart'], ['tables', '/staff/gerant/tables', 'Plan de salle', 'list'], ['qr', '/staff/gerant/qr', 'QR codes des tables', 'qr'], ['horaires', '/staff/gerant/horaires', 'Horaires du personnel', 'calendar'], ['presence', '/staff/gerant/presence', 'Présence du personnel', 'check']]],
    ['Administration', [...(root ? [['admin', '/staff/admin', 'Comptes du personnel', 'user']] : []), ['journal', '/staff/gerant/journal', 'Journal des actions', 'shield'], ['aide', '/staff/aide', 'Aide et guides', 'help']]]
  ];
  const out = () => logout().then(() => nav('/staff'));
  return (
    <div className="admin">
      <div className="adm-top">
        <Logo size={34} />
        <button className="adm-burger" aria-label="Ouvrir le menu" aria-expanded={drawer} onClick={() => setDrawer(true)}><Icon name="menu" size={22} /></button>
      </div>
      {drawer && <div className="adm-scrim" onClick={() => setDrawer(false)} />}
      <aside className={'side' + (drawer ? ' open' : '')}>
        <img className="bg" src="/img/glace4.jpg" alt="" aria-hidden="true" loading="lazy" /><div className="sh" aria-hidden="true" />
        <div className="side-brand"><Logo size={40} /><button className="adm-x" aria-label="Fermer le menu" onClick={() => setDrawer(false)}><Icon name="x" size={20} /></button></div>
        <nav className="side-nav" aria-label="Navigation">
          {groups.map(([g, list]) => <div key={g} className="side-grp"><span className="side-gl">{g}</span>
            {list.map(([k, to, l, ic]) => <Link key={k} to={to} onClick={() => setDrawer(false)} className={'nv' + (active === k ? ' on' : '')} aria-current={active === k ? 'page' : undefined}><Icon name={ic} size={19} stroke={2} /><span>{l}</span></Link>)}
          </div>)}
        </nav>
        {!root && <PunchButton className="side-punch" />}
        <div className="side-user">
          <span className="av" aria-hidden="true">{(s.user.name || '?').trim().charAt(0).toUpperCase()}</span>
          <span className="who"><b>{s.user.name}</b><small>{ROLE_LABEL[s.user.role]}</small></span>
          <button className="ico" title="Mon compte" aria-label="Mon compte" onClick={() => { setDrawer(false); setAcct(true); }}><Icon name="user" size={18} /></button>
          <button className="ico" title="Se déconnecter" aria-label="Se déconnecter" onClick={out}><Icon name="logout" size={18} /></button>
        </div>
      </aside>
      <PasswordButton hideTrigger open={acct} onClose={() => setAcct(false)} />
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
