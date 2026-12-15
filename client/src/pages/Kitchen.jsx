import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useLive, useTick } from '../useLive.js';
import { StaffShell, mins, mmss } from './Staff.jsx';
import { Icon } from '../components.jsx';
import { startAlarm, stopAlarm, testAlarm, printTicket } from '../alerts.js';

const LIMIT = 15 * 60; // 15 min = ticket « en retard »
const STATIONS = [['all', 'Tous les postes'], ['chaud', 'Chaud'], ['froid', 'Froid'], ['dessert', 'Desserts'], ['bar', 'Bar']];
const ALLERGY = /allerg|gluten|arachide|noix|fruits à coque|lactose/i;
const GROUPS = [['new', 'À lancer', 'Aucune nouvelle commande.'], ['preparing', 'En préparation', 'Rien en préparation.'], ['ready', 'Prêtes à servir', 'Aucun plat prêt.']];
const BADGE = { new: 'Nouvelle', preparing: 'En préparation', ready: 'Prête' };

export default function Kitchen() {
  const [orders, setOrders] = useState([]);
  const [station, setStation] = useState('all');
  const [view, setView] = useState('all');
  const [err, setErr] = useState('');
  const [sound, setSound] = useState(() => localStorage.getItem('kitchenSound') !== '0');
  const soundRef = React.useRef(sound);
  soundRef.current = sound;
  const toggleSound = () => { const v = !sound; setSound(v); localStorage.setItem('kitchenSound', v ? '1' : '0'); if (v) testAlarm(); else stopAlarm(); };
  const load = useCallback(() => api('/orders?status=new,preparing,ready', { auth: true }).then(setOrders).catch(e => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  useLive({ staff: true }, {
    connect: load,
    'order:new': (o) => { if (soundRef.current) startAlarm('cuisine', 'Nouvelle commande en cuisine !'); setOrders(a => a.some(x => x._id === o._id) ? a : [...a, o]); },
    'order:updated': (o) => setOrders(a => (o.status === 'served' || o.status === 'cancelled') ? a.filter(x => x._id !== o._id) : a.map(x => x._id === o._id ? o : x))
  });
  useTick(1000);
  useEffect(() => { if (!orders.some(o => o.status === 'new')) stopAlarm('cuisine'); }, [orders]);
  useEffect(() => () => stopAlarm('cuisine'), []);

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
  const col = (st) => orders.filter(o => o.status === st && inStation(o));
  const count = (k) => orders.filter(o => o.status !== 'ready' && (k === 'all' || o.items.some(i => i.station === k))).length;
  const waiting = orders.filter(o => o.status !== 'ready' && inStation(o));
  const avg = waiting.length ? Math.round(waiting.reduce((s, o) => s + mins(o.createdAt), 0) / waiting.length) : 0;
  const oldest = waiting.length ? Math.max(...waiting.map(o => mins(o.createdAt))) : 0;

  const Ticket = ({ o }) => {
    const s = mins(o.createdAt);
    const level = o.status === 'ready' ? 'done' : s > LIMIT ? 'late' : s > LIMIT * .66 ? 'warn' : 'ok';
    const items = o.items.filter(i => station === 'all' || i.station === station);
    const allergy = o.note && ALLERGY.test(o.note);
    return (
      <article className={`kt st-${o.status} ${level}`} data-testid={`ticket-${o.number}`}>
        <header className="kt-h">
          <div className="kt-table"><small>TABLE</small><b>{o.table}</b></div>
          <div className="kt-meta"><b>{o.customerName}</b><span>n° {o.number} · {new Date(o.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span></div>
          {o.status === 'ready'
            ? <span className="kt-time ok"><Icon name="check" size={18} stroke={3} />Prêt</span>
            : <span className="kt-time"><Icon name="clock" size={18} />{mmss(s)}</span>}
        </header>
        {o.status !== 'ready' && <div className="kt-bar" aria-hidden="true"><i style={{ width: Math.min(100, s / LIMIT * 100) + '%' }} /></div>}
        <ul className="kt-items">{items.map((i, k) => (
          <li key={k}>
            <span className="kt-q">{i.qty}<small>×</small></span>
            <div className="kt-i">
              <b>{i.name}</b>
              {i.options?.length > 0 && <div className="kt-opts">{i.options.map(p => <span key={p.name + p.label}>{p.label}</span>)}</div>}
              {i.note && <div className={'kt-inote' + (ALLERGY.test(i.note) ? ' al' : '')}>{ALLERGY.test(i.note) && <Icon name="alert" size={15} />}{i.note}</div>}
            </div>
            <img src={i.photo} alt="" loading="lazy" />
          </li>))}
        </ul>
        {o.note && <div className={'kt-note' + (allergy ? ' al' : '')}>{allergy ? <Icon name="alert" size={16} /> : null}<span>{allergy ? '' : 'Remarque : '}{o.note}</span></div>}
        <footer className="kt-f">
          {o.status === 'new' && <button className="kt-act start" onClick={() => advance(o)}>Lancer la préparation</button>}
          {o.status === 'preparing' && <button className="kt-act done" onClick={() => advance(o)}><Icon name="check" size={20} stroke={3} /> Plat prêt</button>}
          {o.status === 'ready' && <div className="kt-wait">Prêt depuis {Math.max(1, Math.floor(mins(o.times?.ready || o.updatedAt) / 60))} min · en attente du serveur</div>}
          <div className="kt-tools"><button onClick={() => printTicket(o)}>Imprimer</button><button onClick={() => cancel(o)}>Annuler</button></div>
        </footer>
      </article>
    );
  };

  const shown = GROUPS.filter(([st]) => view === 'all' || view === st);
  const total = shown.reduce((n, [st]) => n + col(st).length, 0);
  const viewCount = (st) => col(st).length;

  return (
    <StaffShell title="Cuisine" subtitle="Les commandes arrivent ici en direct. Lancez la préparation, puis marquez le plat prêt."
      tabs={<button className={'sound-btn' + (sound ? ' on' : '')} onClick={toggleSound} aria-pressed={sound} title={sound ? 'Son activé' : 'Son coupé'}><Icon name={sound ? 'volume' : 'mute'} size={18} /><span>{sound ? 'Alarme activée' : 'Alarme coupée'}</span></button>}>
      {err && <div className="err" role="alert">{err}</div>}
      <section className="kds" aria-label="Écran de cuisine">
        <div className="kds-top">
          <div className="kds-stats">
            <div><span>À lancer</span><b>{viewCount('new')}</b></div>
            <div><span>En préparation</span><b>{viewCount('preparing')}</b></div>
            <div><span>Prêtes</span><b>{viewCount('ready')}</b></div>
            <div><span>Attente moyenne</span><b>{mmss(avg)}</b></div>
            <div className={oldest > LIMIT ? 'late' : ''}><span>Plus ancienne</span><b>{mmss(oldest)}</b></div>
          </div>
          <div className="kds-filters">
            <div className="seg dark" role="group" aria-label="Afficher">
              {[['all', 'Tout'], ...GROUPS.map(([st, l]) => [st, l])].map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>)}
            </div>
            <div className="seg dark" role="group" aria-label="Poste">
              {STATIONS.map(([k, l]) => <button key={k} className={station === k ? 'on' : ''} aria-pressed={station === k} onClick={() => setStation(k)}>{l}{k !== 'all' && <b>{count(k)}</b>}</button>)}
            </div>
          </div>
        </div>
        {shown.map(([st, title, empty]) => (view === 'all' && !col(st).length) ? null : (
          <div key={st} className={'kds-grp g-' + st}>
            <h2><i />{title}<span>{col(st).length}</span></h2>
            {!col(st).length ? <div className="kds-empty">{empty}</div> : <div className="kds-grid">{col(st).map(o => <Ticket key={o._id} o={o} />)}</div>}
          </div>))}
        {!total && view === 'all' && <div className="kds-idle"><Icon name="flame" size={44} /><b>Tout est à jour</b><span>Les nouvelles commandes apparaissent ici avec une alarme sonore.</span></div>}
      </section>
    </StaffShell>
  );
}
