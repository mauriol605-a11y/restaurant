import React, { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { getStaff, logout } from '../api.js';
import { Logo, Icon, Avatar } from '../components.jsx';
import { useLive } from '../useLive.js';
import { ROLE_LABEL } from '../roles.js';
import { useAlarm, stopAlarm } from '../alerts.js';
import PasswordButton from './PasswordButton.jsx';
import PunchButton from './PunchButton.jsx';

// Cadre unique de tout l'espace du personnel : il reste en place quand on change de page, seul le contenu change.
// Gérant et super admin : barre latérale. Cuisine et salle : barre du haut.
export default function StaffFrame() {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [acct, setAcct] = useState(false);
  const [menu, setMenu] = useState(false);
  const [, bump] = useState(0);
  const [toast, setToast] = useState('');
  useLive({ staff: true }, { 'menu:added': (p) => { setToast(`Nouveau plat à la carte : ${p.name}${p.category ? ' (' + p.category + ')' : ''}`); setTimeout(() => setToast(''), 7000); } });
  const alarmMsg = useAlarm();
  const s = getStaff();
  if (!s) { window.location.replace('/staff'); return null; }
  if (s.user.mustChange) return (
    <div className="shell cream"><div className="phone cream"><div className="page" style={{ paddingTop: 40, gap: 16, maxWidth: 520, margin: '0 auto' }}>
      <h1 className="h" style={{ margin: 0, fontSize: 30 }}>Choisissez votre mot de passe personnel</h1>
      <div className="card col" style={{ gap: 12 }}>
        <span>Votre compte a été créé par l'administrateur avec un mot de passe provisoire. Pour la sécurité de l'équipe, choisissez maintenant un mot de passe que vous seul connaissez. Vous pourrez aussi ajouter votre photo dans « Mon compte ».</span>
        <PasswordButton className="btn red" label="Choisir mon mot de passe" defaultOpen />
        <button className="btn line" onClick={() => { logout(); nav('/staff'); }}>Se déconnecter</button>
      </div>
    </div></div></div>
  );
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
  const boss = s.user.role === 'gerant' || s.user.role === 'superadmin';
  const root = s.user.role === 'superadmin';
  const out = () => logout().then(() => nav('/staff'));
  const alarm = alarmMsg && <div className="alarm-bar" role="alert"><Icon name="bell" size={26} /><b>{alarmMsg}</b><button onClick={() => stopAlarm()}>Arrêter l'alarme</button></div>;

  if (!boss) return (
    <div className="ws">
      <header className="ws-bar">
        <div className="ws-l"><Logo size={36} /></div>
        <div className="ws-r">
          <button className="ws-av" aria-haspopup="menu" aria-expanded={menu} title="Menu" onClick={() => setMenu(m => !m)}>
            <Avatar user={s.user} />
            <span className="ws-user"><b>{s.user.name}</b><small>{ROLE_LABEL[s.user.role]}</small></span>
          </button>
          {menu && <><div className="ws-scrim" onClick={() => setMenu(false)} />
            <div className="ws-menu" role="menu">
              <PunchButton className="menu-punch" onDone={() => setMenu(false)} />
              <button role="menuitem" onClick={() => { setMenu(false); nav('/staff/aide'); }}><Icon name="help" size={18} />Aide</button>
              <button role="menuitem" onClick={() => { setMenu(false); setAcct(true); }}><Icon name="user" size={18} />Mon compte</button>
              <button role="menuitem" onClick={out}><Icon name="logout" size={18} />Quitter</button>
            </div></>}
        </div>
      </header>
      <PasswordButton hideTrigger open={acct} onClose={() => setAcct(false)} onProfile={() => bump(x => x + 1)} />
      {alarm}
      {toast && <div className="toast-new" role="status"><Icon name="book" size={18} />{toast}<button aria-label="Fermer" onClick={() => setToast('')}><Icon name="x" size={16} /></button></div>}
      <nav className="wk-tabs" aria-label="Pages"><Link to={`/staff/tableau/${s.user.role}`} className={pathname.startsWith('/staff/tableau') ? 'on' : ''}><Icon name="grid" size={17} />Tableau de bord</Link><Link to={s.user.role === 'cuisine' ? '/staff/cuisine' : '/staff/salle'} className={pathname.startsWith('/staff/tableau') || pathname === '/staff/aide' ? '' : 'on'}><Icon name={s.user.role === 'cuisine' ? 'flame' : 'utensils'} size={17} />{s.user.role === 'cuisine' ? 'Écran de cuisine' : 'Service en salle'}</Link></nav>
      <main className={'main wk' + (pathname === '/staff/cuisine' ? ' main-kds' : '')}><Outlet context={{ kind: 'worker' }} /></main>
    </div>
  );

  const groups = [
    ['Tableaux de bord', [...(root ? [['/staff/admin', 'Système', 'shield']] : []), ['/staff/gerant', 'Vue d\'ensemble', 'grid'], ['/staff/tableau/cuisine', 'Tableau cuisine', 'flame'], ['/staff/tableau/salle', 'Tableau salle', 'utensils']]],
    ['Service en direct', [['/staff/cuisine', 'Écran de cuisine', 'flame'], ['/staff/salle', 'Service en salle', 'utensils']]],
    ['Gestion', [['/staff/gerant/carte', 'La carte', 'book'], ['/staff/gerant/rapports', 'Rapports', 'chart'], ['/staff/gerant/tables', 'Plan de salle', 'list'], ['/staff/gerant/qr', 'QR codes des tables', 'qr'], ['/staff/gerant/horaires', 'Horaires du personnel', 'calendar'], ['/staff/gerant/presence', 'Présence du personnel', 'check'], ['/staff/gerant/performance', 'Performance et honneur', 'chart']]],
    ['Administration', [...(root ? [['/staff/admin/comptes', 'Comptes du personnel', 'user']] : []), ['/staff/gerant/journal', 'Journal des actions', 'shield'], ['/staff/aide', 'Aide et guides', 'help']]]
  ];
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
            {list.map(([to, l, ic]) => <Link key={to} to={to} onClick={() => setDrawer(false)} className={'nv' + (pathname === to ? ' on' : '')} aria-current={pathname === to ? 'page' : undefined}><Icon name={ic} size={19} stroke={2} /><span>{l}</span></Link>)}
          </div>)}
        </nav>
        {!root && <PunchButton className="side-punch" />}
        <div className="side-user">
          <Avatar user={s.user} />
          <span className="who"><b>{s.user.name}</b><small>{ROLE_LABEL[s.user.role]}</small></span>
          <button className="ico" title="Mon compte" aria-label="Mon compte" onClick={() => { setDrawer(false); setAcct(true); }}><Icon name="user" size={18} /></button>
          <button className="ico" title="Se déconnecter" aria-label="Se déconnecter" onClick={out}><Icon name="logout" size={18} /></button>
        </div>
      </aside>
      <PasswordButton hideTrigger open={acct} onClose={() => setAcct(false)} onProfile={() => bump(x => x + 1)} />
      <div className="main-col">
        {alarm}
        {toast && <div className="toast-new" role="status"><Icon name="book" size={18} />{toast}<button aria-label="Fermer" onClick={() => setToast('')}><Icon name="x" size={16} /></button></div>}
        <main className={'main' + (pathname === '/staff/cuisine' ? ' main-kds' : '')}><Outlet context={{ kind: 'admin' }} /></main>
      </div>
    </div>
  );
}
