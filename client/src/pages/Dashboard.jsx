import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fcfa, getStaff } from '../api.js';
import { useLive } from '../useLive.js';
import { Icon, Avatar } from '../components.jsx';
import { ROLE_LABEL } from '../roles.js';
import AdminLayout from './AdminLayout.jsx';
import { Podium } from './Performance.jsx';

const hm = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir'; };

function Kpi({ icon, tone = 't', label, value, sub, to }) {
  const body = <><span className={'kp-ic ' + tone}><Icon name={icon} size={22} /></span><div><span className="lbl">{label}</span><b className="h">{value}</b>{sub && <small>{sub}</small>}</div></>;
  return to ? <Link to={to} className="kpi2 lnk">{body}</Link> : <div className="kpi2">{body}</div>;
}

// Commandes reçues, heure par heure (aujourd'hui).
function Hours({ hours }) {
  const now = new Date().getHours();
  const used = hours.map((n, i) => (n ? i : -1)).filter(i => i >= 0);
  const first = Math.max(0, Math.min(used.length ? used[0] : now, now) - 1), last = Math.min(23, Math.max(used.length ? used[used.length - 1] : now, now) + 1);
  const list = hours.slice(first, last + 1), max = Math.max(1, ...list), total = hours.reduce((a, b) => a + b, 0);
  return <div className="hrs-w"><div className="hrs" role="img" aria-label={`Commandes par heure : ${total} aujourd'hui`}>
    {list.map((n, i) => <div key={i} className={'hr' + (first + i === now ? ' now' : '') + (n ? ' has' : '')}><b>{n || ''}</b><i style={{ height: n ? `${Math.max(10, (n / max) * 100)}%` : '4px' }} /><span>{list.length <= 12 || (first + i) % 2 === 0 ? `${first + i}h` : ''}</span></div>)}
  </div><small className="mute">{total} commande{total > 1 ? 's' : ''} aujourd'hui · barre foncée = heure actuelle</small></div>;
}
function Top({ list }) {
  const max = Math.max(1, ...list.map(x => x.qty));
  if (!list.length) return <div className="mute">Pas encore de ventes aujourd'hui.</div>;
  return <ol className="topl">{list.map((x, i) => <li key={x.name}><span className="rk">{i + 1}</span><div className="grow"><b>{x.name}</b><div className="tbar"><i style={{ width: `${(x.qty / max) * 100}%` }} /></div></div><span className="qt">{x.qty}×</span></li>)}</ol>;
}
const Card = ({ title, icon, children, className = '' }) => <section className={'dcard ' + className}><h2>{icon && <Icon name={icon} size={18} />}{title}</h2>{children}</section>;

const TITLES = {
  cuisine: ['Tableau de bord · Cuisine', 'La production du jour, les plats à surveiller et le rythme du service.'],
  salle: ['Tableau de bord · Salle', 'Les tables, les appels et les plats à servir en un coup d\'œil.'],
  systeme: ['Tableau de bord · Système', 'Tout le restaurant, la sécurité et l\'activité de l\'équipe, au même endroit.']
};

export default function Dashboard({ kind }) {
  const s = getStaff(); const me = s?.user || {};
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => api('/dashboard/' + kind, { auth: true }).then(setD).catch(e => setErr(e.message)), [kind]);
  useEffect(() => { setD(null); load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  useLive({ staff: true }, { connect: load, 'order:new': load, 'order:pending': load, 'order:updated': load, 'call:new': load, 'call:updated': load, 'menu:updated': load });
  const [honor, setHonor] = useState([]);
  useEffect(() => { api('/honor', { auth: true }).then(setHonor).catch(() => {}); }, []);
  const [title, sub] = TITLES[kind];
  const HonorCard = honor[0] ? <Card title={`Tableau d'honneur ${honor[0].year}`} icon="shield" className="wide"><Podium top={honor[0].top} year={honor[0].year} /></Card> : null;

  return (
    <AdminLayout title={title} subtitle={sub}
      action={kind === 'cuisine' ? <Link to="/staff/cuisine" className="act-btn primary"><Icon name="flame" size={18} />Ouvrir l'écran de cuisine</Link>
        : kind === 'salle' ? <Link to="/staff/salle" className="act-btn primary"><Icon name="utensils" size={18} />Ouvrir le service en salle</Link>
        : <Link to="/staff/admin/comptes" className="act-btn primary"><Icon name="user" size={18} />Comptes du personnel</Link>}>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="hello"><Avatar user={me} size={52} /><div><b>{greet()} {(me.name || '').split(' ')[0]}</b><span>{ROLE_LABEL[me.role]} · {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</span></div></div>
      {!d && !err && <div className="mute" role="status">Chargement…</div>}

      {d && kind === 'cuisine' && <>
        <div className="kpis2">
          <Kpi icon="bell" tone="b" label="À lancer" value={d.toStart} sub={d.oldest ? `la plus ancienne : ${d.oldest} min` : 'rien en attente'} to="/staff/cuisine" />
          <Kpi icon="flame" tone="o" label="En préparation" value={d.preparing} to="/staff/cuisine" />
          <Kpi icon="check" tone="g" label="Prêtes à servir" value={d.ready} />
          <Kpi icon="utensils" tone="t" label="Plats préparés" value={d.dishesMade} sub={`${d.doneToday} commandes terminées`} />
          <Kpi icon="clock" tone="p" label="Préparation moyenne" value={`${d.avgPrep} min`} sub={`attente avant lancement : ${d.avgWait} min`} />
        </div>
        <div className="dgrid">
          <Card title="Commandes par heure" icon="chart"><Hours hours={d.hours} /></Card>
          <Card title="Les plus commandés" icon="utensils"><Top list={d.topDishes} /></Card>
          <Card title="Charge par poste" icon="flame">
            {Object.keys(d.stations).length ? <div className="chips">{Object.entries(d.stations).map(([k, n]) => <span key={k} className="chip-st"><b>{n}</b>{k}</span>)}</div> : <div className="mute">Aucun plat en cours.</div>}
          </Card>
          <Card title="À surveiller" icon="alert">
            {!d.soldOut.length && !d.low.length && <div className="mute">Aucun plat épuisé, stock correct.</div>}
            {d.soldOut.length > 0 && <div><span className="lbl">Épuisés</span><div className="chips">{d.soldOut.map(n => <span key={n} className="chip-st bad">{n}</span>)}</div></div>}
            {d.low.length > 0 && <div><span className="lbl">Stock bas</span><div className="chips">{d.low.map(x => <span key={x.name} className="chip-st warn">{x.name} · {x.stock}</span>)}</div></div>}
          </Card>
          {HonorCard}
        </div>
      </>}

      {d && kind === 'salle' && <>
        <div className="kpis2">
          <Kpi icon="bell" tone="v" label="À confirmer" value={d.pending} to="/staff/salle" />
          <Kpi icon="check" tone="g" label="Prêtes à servir" value={d.ready} sub={d.oldestReady ? `depuis ${d.oldestReady} min` : ''} to="/staff/salle" />
          <Kpi icon="utensils" tone="t" label="Tables en service" value={d.tables} />
          <Kpi icon="receipt" tone="b" label="Commandes servies" value={d.served} sub={d.cancelled ? `${d.cancelled} annulée(s)` : ''} />
          {d.revenue != null && <Kpi icon="chart" tone="o" label="Encaissé (servi)" value={fcfa(d.revenue)} />}
        </div>
        <div className="dgrid">
          <Card title={`Appels en attente (${d.calls.length})`} icon="bell">
            {!d.calls.length ? <div className="mute">Aucun appel : tout est calme.</div> : <ul className="calls">{d.calls.map((c, i) => <li key={i}><span className="tb">{c.table}</span><b>{c.type === 'bill' ? 'Demande l\'addition' : 'Appelle le serveur'}</b><small>{c.minutes} min</small></li>)}</ul>}
          </Card>
          <Card title="Commandes par heure" icon="chart"><Hours hours={d.hours} /></Card>
          <Card title="Les plus commandés" icon="utensils"><Top list={d.topDishes} /></Card>
          {HonorCard}
        </div>
      </>}

      {d && kind === 'systeme' && <>
        <div className="kpis2">
          <Kpi icon="bag" tone="t" label="Commandes aujourd'hui" value={d.orders} />
          <Kpi icon="receipt" tone="o" label="Chiffre du jour" value={fcfa(d.revenue)} />
          <Kpi icon="flame" tone="b" label="En cuisine" value={d.inKitchen} sub={`${d.ready} prêtes · ${d.pending} à confirmer`} />
          <Kpi icon="user" tone="g" label="Personnel présent" value={d.present} to="/staff/gerant/presence" />
          <Kpi icon="clock" tone="p" label="Préparation moyenne" value={`${d.avgPrep} min`} />
        </div>
        <div className="dgrid">
          <Card title="Accéder à chaque espace" icon="grid" className="wide">
            <div className="shortcuts">
              {[['/staff/gerant', 'grid', 'Gérant', 'Vue d\'ensemble'], ['/staff/tableau/cuisine', 'flame', 'Cuisine', 'Tableau de bord'], ['/staff/tableau/salle', 'utensils', 'Salle', 'Tableau de bord'], ['/staff/gerant/carte', 'book', 'La carte', `${d.dishCount} plats`], ['/staff/gerant/presence', 'user', 'Présence', `${d.faces} visage(s) enregistré(s)`], ['/staff/gerant/rapports', 'chart', 'Rapports', 'Ventes et équipe'], ['/pointage', 'camera', 'Borne de pointage', 'Écran à l\'entrée'], ['/staff/gerant/journal', 'shield', 'Journal', 'Actions du personnel']].map(([to, ic, a, b]) => <Link key={to} to={to} className="sc"><span className="kp-ic t"><Icon name={ic} size={20} /></span><div><b>{a}</b><small>{b}</small></div></Link>)}
            </div>
          </Card>
          <Card title="Commandes par heure" icon="chart"><Hours hours={d.hours} /></Card>
          <Card title="Les plus commandés" icon="utensils"><Top list={d.topDishes} /></Card>
          <Card title="Équipe et sécurité" icon="shield">
            <div className="chips">{Object.entries(d.accounts.byRole).map(([r, n]) => <span key={r} className="chip-st"><b>{n}</b>{ROLE_LABEL[r] || r}</span>)}</div>
            <div className={d.accounts.without2fa ? 'warnbox' : 'ok'}>{d.accounts.without2fa ? `${d.accounts.without2fa} compte(s) gérant/super admin sans double authentification` : 'Tous les comptes de direction ont la double authentification.'}</div>
            <span className="mute" style={{ fontSize: 13.5 }}>{d.accounts.active} compte(s) actif(s) sur {d.accounts.total} · {d.tables} table(s)</span>
          </Card>
          <Card title="Dernières actions" icon="list" className="wide">
            <ul className="logl">{d.logs.map((l, i) => <li key={i}><time>{hm(l.at)}</time><b>{l.actor || '—'}</b><span>{l.action}{l.detail ? ` · ${l.detail}` : ''}</span></li>)}{!d.logs.length && <li className="mute">Aucune action.</li>}</ul>
            <Link to="/staff/gerant/journal" className="tlink">Voir tout le journal</Link>
          </Card>
        </div>
      </>}
    </AdminLayout>
  );
}
