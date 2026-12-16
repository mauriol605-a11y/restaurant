import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useLive, useTick } from '../useLive.js';
import { mins, mmss } from './Staff.jsx';
import { Icon } from '../components.jsx';
import { startAlarm, stopAlarm, testAlarm, printTicket } from '../alerts.js';

const LIMIT = 15 * 60; // 15 min = ticket « en retard »
const STATIONS = [['all', 'Tous'], ['chaud', 'Chaud'], ['froid', 'Froid'], ['dessert', 'Desserts'], ['bar', 'Bar']];
const ALLERGY = /allerg|gluten|arachide|noix|fruits à coque|lactose|sans /i;
const COLS = [
  ['new', 'À lancer', 'Aucune nouvelle commande', 'bell'],
  ['preparing', 'En préparation', 'Rien en cours', 'flame'],
  ['ready', 'Prêtes à servir', 'Aucun plat en attente', 'check']
];
const ago = (sec) => (sec < 60 ? 'à l\'instant' : sec < 3600 ? `depuis ${Math.floor(sec / 60)} min` : sec < 86400 ? `depuis ${Math.floor(sec / 3600)} h ${String(Math.floor(sec % 3600 / 60)).padStart(2, '0')}` : `depuis ${Math.floor(sec / 86400)} j`);
const hhmm = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export default function Kitchen() {
  const [orders, setOrders] = useState([]);
  const [station, setStation] = useState('all');
  const [view, setView] = useState('all');
  const [err, setErr] = useState('');
  const [live, setLive] = useState(true);
  const [focus, setFocus] = useState(false);
  const [sound, setSound] = useState(() => localStorage.getItem('kitchenSound') !== '0');
  const soundRef = useRef(sound); soundRef.current = sound;
  const toggleSound = () => { const v = !sound; setSound(v); localStorage.setItem('kitchenSound', v ? '1' : '0'); if (v) testAlarm(); else stopAlarm(); };
  const load = useCallback(() => api('/orders?status=new,preparing,ready', { auth: true }).then(setOrders).catch(e => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  useLive({ staff: true }, {
    connect: () => { setLive(true); load(); },
    disconnect: () => setLive(false),
    'order:new': (o) => { if (soundRef.current) startAlarm('cuisine', 'Nouvelle commande en cuisine !'); setOrders(a => a.some(x => x._id === o._id) ? a : [...a, o]); },
    'order:updated': (o) => setOrders(a => (o.status === 'served' || o.status === 'cancelled') ? a.filter(x => x._id !== o._id) : a.map(x => x._id === o._id ? o : x))
  });
  useTick(1000);
  useEffect(() => { if (!orders.some(o => o.status === 'new')) stopAlarm('cuisine'); }, [orders]);
  useEffect(() => () => stopAlarm('cuisine'), []);

  // Mode cuisine : plein écran, sans barre latérale ni menus.
  useEffect(() => { document.body.classList.toggle('kds-focus', focus); return () => document.body.classList.remove('kds-focus'); }, [focus]);
  useEffect(() => { const f = () => { if (!document.fullscreenElement) setFocus(false); }; document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  const toggleFocus = () => {
    const v = !focus; setFocus(v);
    try { if (v) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen?.(); } catch { /* sans plein écran, le mode reste actif */ }
  };

  const advance = async (o) => {
    const next = o.status === 'new' ? 'preparing' : 'ready';
    try { const u = await api(`/orders/${o._id}/status`, { method: 'PATCH', body: { status: next }, auth: true }); setOrders(a => a.map(x => x._id === u._id ? u : x)); } catch (e) { setErr(e.message); }
  };
  const cancel = async (o) => {
    const reason = prompt(`Annuler la commande n° ${o.number} ? Motif :`, 'Plat épuisé');
    if (reason === null) return;
    try { await api(`/orders/${o._id}/cancel`, { method: 'PATCH', body: { reason }, auth: true }); setOrders(a => a.filter(x => x._id !== o._id)); } catch (e) { setErr(e.message); }
  };
  const inStation = (o) => station === 'all' || o.items.some(i => i.station === station);
  const col = (st) => orders.filter(o => o.status === st && inStation(o)).sort((a, b) => new Date(st === 'ready' ? (a.times?.ready || a.updatedAt) : a.createdAt) - new Date(st === 'ready' ? (b.times?.ready || b.updatedAt) : b.createdAt));
  const count = (k) => orders.filter(o => o.status !== 'ready' && o.items.some(i => i.station === k)).length;
  const waiting = orders.filter(o => o.status !== 'ready' && inStation(o));
  const avg = waiting.length ? Math.round(waiting.reduce((s, o) => s + mins(o.createdAt), 0) / waiting.length) : 0;
  const oldest = waiting.length ? Math.max(...waiting.map(o => mins(o.createdAt))) : 0;
  const now = new Date();

  const Ticket = ({ o }) => {
    const s = mins(o.createdAt);
    const level = o.status === 'ready' ? 'done' : s > LIMIT ? 'late' : s > LIMIT * .66 ? 'warn' : 'ok';
    const items = o.items.filter(i => station === 'all' || i.station === station);
    const allergy = (o.note && ALLERGY.test(o.note)) || o.items.some(i => i.note && ALLERGY.test(i.note));
    const plates = items.reduce((n, i) => n + i.qty, 0);
    const readySince = o.status === 'ready' ? mins(o.times?.ready || o.updatedAt) : 0;
    return (
      <article className={`kx-t st-${o.status} ${level}${o.status === 'new' && s < 45 ? ' fresh' : ''}`} data-testid={`ticket-${o.number}`}>
        {allergy && <div className="kx-al"><Icon name="alert" size={17} stroke={2.6} />Allergie ou régime particulier : vérifier la remarque</div>}
        <header className="kx-th">
          <div className="kx-tab"><small>TABLE</small><b>{o.table}</b></div>
          <div className="kx-who"><b>{o.customerName}</b><span>n° {o.number} · {hhmm(o.createdAt)} · {plates} plat{plates > 1 ? 's' : ''}</span></div>
          {o.status === 'ready'
            ? <span className={'kx-clock done' + (readySince > 180 ? ' wait' : '')}><Icon name="check" size={16} stroke={3} />Prêt</span>
            : <span className={'kx-clock ' + level}><Icon name="clock" size={17} stroke={2.4} />{mmss(s)}</span>}
        </header>
        {o.status !== 'ready' && <div className="kx-prog" aria-hidden="true"><i style={{ width: Math.min(100, s / LIMIT * 100) + '%' }} /></div>}
        <ul className="kx-items">{items.map((i, k) => (
          <li key={k}>
            <span className="kx-q"><small>×</small>{i.qty}</span>
            <div className="kx-i">
              <b>{i.name}</b>
              {(i.options?.length > 0 || (station === 'all' && i.station)) && <div className="kx-opts">{station === 'all' && i.station && <span className="stn">{i.station}</span>}{i.options?.map(p => <span key={p.name + p.label}>{p.label}</span>)}</div>}
              {i.note && <div className={'kx-inote' + (ALLERGY.test(i.note) ? ' al' : '')}>{ALLERGY.test(i.note) && <Icon name="alert" size={14} />}{i.note}</div>}
            </div>
            {o.status !== 'ready' && i.photo && <img src={i.photo} alt="" loading="lazy" />}
          </li>))}
        </ul>
        {o.note && <div className={'kx-note' + (ALLERGY.test(o.note) ? ' al' : '')}>{ALLERGY.test(o.note) ? <Icon name="alert" size={16} /> : <Icon name="list" size={16} />}<span>{o.note}</span></div>}
        <footer className="kx-f">
          {o.status === 'new' && <button className="kx-act start" onClick={() => advance(o)}><Icon name="play" size={18} />Lancer la préparation</button>}
          {o.status === 'preparing' && <button className="kx-act done" onClick={() => advance(o)}><Icon name="check" size={22} stroke={3} />Plat prêt</button>}
          {o.status === 'ready' && <div className="kx-wait">Prêt {ago(readySince)} · en attente du serveur</div>}
          <div className="kx-tools"><button onClick={() => printTicket(o)}>Imprimer</button><button onClick={() => cancel(o)}>Annuler</button></div>
        </footer>
      </article>
    );
  };

  const shown = COLS.filter(([st]) => view === 'all' || view === st);
  return (
    <section className={'kx' + (focus ? ' focus' : '')} aria-label="Écran de cuisine">
      <header className="kx-bar">
        <div className="kx-row1">
          <div className="kx-title">
            <h1>Cuisine</h1>
            <span className={'kx-live' + (live ? '' : ' off')} role="status"><i />{live ? 'En direct' : 'Reconnexion…'}</span>
          </div>
          <div className="kx-acts">
            <button className={'kx-btn' + (sound ? ' on' : '')} onClick={toggleSound} aria-pressed={sound} title={sound ? 'Son activé' : 'Son coupé'}><Icon name={sound ? 'volume' : 'mute'} size={19} /><span>{sound ? 'Alarme activée' : 'Alarme coupée'}</span></button>
            <button className="kx-btn" onClick={toggleFocus} aria-pressed={focus} title="Plein écran sans menus"><Icon name={focus ? 'shrink' : 'expand'} size={19} /><span>{focus ? 'Quitter le plein écran' : 'Plein écran'}</span></button>
            <div className="kx-hour" aria-label="Heure"><b>{now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</b></div>
          </div>
        </div>
        <div className="kx-row2">
          <div className="kx-tabs" role="group" aria-label="Afficher">
            {[['all', 'Tout', col('new').length + col('preparing').length + col('ready').length, ''], ['new', 'À lancer', col('new').length, 'n'], ['preparing', 'En préparation', col('preparing').length, 'p'], ['ready', 'Prêtes à servir', col('ready').length, 'r']].map(([k, l, n, c]) => <button key={k} className={(view === k ? 'on ' : '') + c} aria-pressed={view === k} onClick={() => setView(k)}>{l}<b>{n}</b></button>)}
          </div>
          <div className="kx-st">
            <div className="seg dark kx-poste" role="group" aria-label="Poste">
              {STATIONS.map(([k, l]) => <button key={k} className={station === k ? 'on' : ''} aria-pressed={station === k} onClick={() => setStation(k)}>{k === 'all' ? 'Tous les postes' : l}{k !== 'all' && <b>{count(k)}</b>}</button>)}
            </div>
            <select className="kx-sel" aria-label="Poste (liste)" value={station} onChange={e => setStation(e.target.value)}>{STATIONS.map(([k, l]) => <option key={k} value={k}>{k === 'all' ? 'Tous les postes' : l}</option>)}</select>
          </div>
          <div className="kx-times"><span>Attente moyenne <b>{mmss(avg)}</b></span><span className={oldest > LIMIT ? 'late' : ''}>Plus ancienne <b>{mmss(oldest)}</b></span></div>
        </div>
      </header>
      {err && <div className="err" role="alert" style={{ margin: '0 18px' }}>{err}</div>}
      <div className={'kx-cols v-' + shown.length}>
        {shown.map(([st, title, empty, ic]) => (
          <section key={st} className={'kx-col c-' + st} aria-label={title}>
            <header><span className="ic"><Icon name={ic} size={18} stroke={2.4} /></span><h2>{title}</h2><b>{col(st).length}</b></header>
            <div className="kx-body">
              {!col(st).length ? <div className="kx-empty"><Icon name={ic} size={30} /><span>{empty}</span></div> : col(st).map(o => <Ticket key={o._id} o={o} />)}
            </div>
          </section>))}
      </div>
    </section>
  );
}

