import React, { useEffect, useMemo, useState } from 'react';
import { api, getStaff } from '../api.js';
import AdminLayout from './AdminLayout.jsx';
import { ROLE_LABEL } from '../roles.js';
import { Icon } from '../components.jsx';

// Catégories du journal : une couleur et une icône par famille d'actions.
const CATS = [
  ['secu', 'Sécurité', 'shield', /connexion|verrouill|mot de passe|double authentification/],
  ['cmd', 'Commandes', 'bag', /^commande/],
  ['caisse', 'Caisse', 'receipt', /encaissement/],
  ['carte', 'Carte et salle', 'book', /^plat|codes de table|plan de salle/],
  ['compte', 'Comptes', 'user', /^compte/],
  ['pres', 'Présence', 'calendar', /pointage|horaire/]
];
const BAD = /échec|verrouill/;
const catOf = (a) => CATS.find(c => c[3].test(a)) || ['autre', 'Autre', 'list', /./];
const dayKey = (d) => new Date(d).toLocaleDateString('fr-CA');
const dayLabel = (k) => {
  const today = dayKey(Date.now()), yest = dayKey(Date.now() - 864e5);
  if (k === today) return "Aujourd'hui";
  if (k === yest) return 'Hier';
  return new Date(k + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
};
const hm = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export default function Journal() {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [tab, setTab] = useState('actions');
  const [errors, setErrors] = useState(null);
  const root = getStaff()?.user?.role === 'superadmin';
  useEffect(() => { if (tab === 'erreurs' && !errors) api('/errors', { auth: true }).then(setErrors).catch(e => setErr(e.message)); }, [tab]); // eslint-disable-line
  useEffect(() => { api('/audit?limit=300', { auth: true }).then(setRows).catch(e => setErr(e.message)); }, []);

  const all = rows || [];
  const today = dayKey(Date.now());
  const todayRows = all.filter(r => dayKey(r.at) === today);
  const stats = [
    ['Actions aujourd\'hui', todayRows.length, 't'],
    ['Connexions', todayRows.filter(r => r.action === 'connexion').length, 'b'],
    ['Alertes de sécurité', todayRows.filter(r => BAD.test(r.action)).length, 'p'],
    ['Personnes actives', new Set(todayRows.map(r => r.actor)).size, 'o']
  ];
  const counts = useMemo(() => Object.fromEntries(CATS.map(c => [c[0], all.filter(r => c[3].test(r.action)).length])), [rows]); // eslint-disable-line
  const list = all.filter(r => (cat === 'all' || catOf(r.action)[0] === cat) && (!q || `${r.actor} ${r.action} ${r.detail}`.toLowerCase().includes(q.toLowerCase())));
  const groups = [];
  for (const r of list) { const k = dayKey(r.at); const g = groups[groups.length - 1]; if (g && g.k === k) g.rows.push(r); else groups.push({ k, rows: [r] }); }

  return (
    <AdminLayout active="journal" title="Journal des actions" subtitle="Qui a fait quoi, et quand. Conservé 180 jours.">
      {err && <div className="err" role="alert">{err}</div>}
      {root && <div className="seg seg-lg" role="group" aria-label="Type de journal">{[['actions', 'Actions'], ['erreurs', 'Erreurs du site']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>}
      {tab === 'erreurs' ? <div className="panel jpanel">
        {!errors && !err && <div className="mute jempty">Chargement…</div>}
        {errors && !errors.length && <div className="mute jempty">Aucune erreur enregistrée.</div>}
        {(errors || []).map(e => <div key={e._id} className="jline"><span className="jic bad"><Icon name="alert" size={18} /></span><div className="jbody"><b>{e.where}</b><span className="mute">{e.message}</span></div><span className="mute jtime">{new Date(e.at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span></div>)}
      </div> : <>
        <div className="jstats">{stats.map(([l, v, t]) => <div key={l} className="jstat"><span className={'kp-ic ' + t}><Icon name={t === 'p' ? 'shield' : t === 'b' ? 'user' : t === 'o' ? 'check' : 'list'} size={20} /></span><div><span className="lbl">{l}</span><b className="h">{v}</b></div></div>)}</div>
        <div className="jtools">
          <label className="jsearch"><Icon name="list" size={18} /><input placeholder="Rechercher (nom, action, table…)" value={q} onChange={e => setQ(e.target.value)} aria-label="Rechercher dans le journal" /></label>
          <div className="seg" role="group" aria-label="Filtrer par type">
            <button className={cat === 'all' ? 'on' : ''} aria-pressed={cat === 'all'} onClick={() => setCat('all')}>Tout<b>{all.length}</b></button>
            {CATS.map(([k, l]) => <button key={k} className={cat === k ? 'on' : ''} aria-pressed={cat === k} onClick={() => setCat(k)}>{l}<b>{counts[k] || 0}</b></button>)}
          </div>
        </div>
        {!rows && !err && <div className="panel mute jempty">Chargement…</div>}
        {groups.map(g => <section key={g.k} className="jday" aria-label={dayLabel(g.k)}>
          <h2 className="jdh">{dayLabel(g.k)}<span>{g.rows.length}</span></h2>
          <div className="panel jpanel">
            {g.rows.map(r => { const c = catOf(r.action); const bad = BAD.test(r.action); return (
              <div key={r._id} className="jline">
                <span className={'jic ' + (bad ? 'bad' : c[0])}><Icon name={bad ? 'alert' : c[2]} size={18} /></span>
                <div className="jbody"><b className={bad ? 'bad' : ''}>{r.action}</b>{r.detail && <span className="jdetail">{r.detail}</span>}</div>
                <div className="jwho"><span>{r.actor}</span>{r.role && ROLE_LABEL[r.role] && ROLE_LABEL[r.role] !== r.actor && <small>{ROLE_LABEL[r.role]}</small>}</div>
                <span className="mute jtime">{hm(r.at)}</span>
              </div>); })}
          </div>
        </section>)}
        {rows && !list.length && <div className="panel mute jempty">Aucune entrée pour ce filtre.</div>}
      </>}
    </AdminLayout>
  );
}

