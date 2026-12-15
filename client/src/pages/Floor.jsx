import React, { useCallback, useEffect, useState } from 'react';
import { api, fcfa } from '../api.js';
import { useLive } from '../useLive.js';
import { StaffShell, mins } from './Staff.jsx';
import { Icon } from '../components.jsx';
import { startAlarm, stopAlarm, testAlarm } from '../alerts.js';

const LBL = { libre: 'Libre', confirm: 'À confirmer', prep: 'En cuisine', servir: 'À servir', appel: 'Appel', mange: 'Repas' };

export default function Floor() {
  const [tables, setTables] = useState([]);
  const [orders, setOrders] = useState([]);
  const [calls, setCalls] = useState([]);
  const [sel, setSel] = useState(null);
  const [err, setErr] = useState('');
  const [bill, setBill] = useState(null);
  const [sound, setSound] = useState(() => localStorage.getItem('salleSound') !== '0');
  const soundRef = React.useRef(sound); soundRef.current = sound;
  const toggleSound = () => { const v = !sound; setSound(v); localStorage.setItem('salleSound', v ? '1' : '0'); if (v) testAlarm(); else stopAlarm(); };
  const load = useCallback(async () => {
    try {
      const [t, o, c] = await Promise.all([api('/floor', { auth: true }), api('/orders?status=pending,new,preparing,ready', { auth: true }), api('/calls', { auth: true })]);
      setTables(t); setOrders(o); setCalls(c);
    } catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  useLive({ staff: true }, { connect: load, 'order:new': load, 'order:pending': () => { if (soundRef.current) startAlarm('salle', 'Commande à confirmer à une table !'); load(); }, 'tables:updated': load, 'order:updated': load, 'call:new': () => { if (soundRef.current) startAlarm('appel', 'Un client appelle un serveur !'); load(); }, 'call:updated': load });

  const serve = async (o) => { try { await api(`/orders/${o._id}/status`, { method: 'PATCH', body: { status: 'served' }, auth: true }); load(); } catch (e) { setErr(e.message); } };
  const cancel = async (o) => {
    const reason = prompt(`Annuler la commande n° ${o.number} ? Motif (ex. plat épuisé) :`, 'Plat épuisé');
    if (reason === null) return;
    try { await api(`/orders/${o._id}/cancel`, { method: 'PATCH', body: { reason }, auth: true }); load(); } catch (e) { setErr(e.message); }
  };
  useEffect(() => { setBill(null); if (sel) api(`/tables/${sel}/bill`, { auth: true }).then(setBill).catch(() => {}); }, [sel, orders]);
  const pay = async (method) => {
    const label = { cash: 'espèces', momo: 'Mobile Money', card: 'carte' }[method];
    if (!confirm(`Encaisser ${fcfa(bill.total)} en ${label} pour la table ${sel} ?`)) return;
    try { await api(`/tables/${sel}/pay`, { method: 'POST', body: { method }, auth: true }); load(); }
    catch (e) { if (/pas encore servis/.test(e.message) && confirm(e.message)) { try { await api(`/tables/${sel}/pay`, { method: 'POST', body: { method, force: true }, auth: true }); load(); } catch (e2) { setErr(e2.message); } } else setErr(e.message); }
  };
  const confirmOrder = async (o) => { try { await api(`/orders/${o._id}/confirm`, { method: 'PATCH', auth: true }); load(); } catch (e) { setErr(e.message); } };
  const resolve = async (c) => { try { await api(`/calls/${c._id}/resolve`, { method: 'PATCH', auth: true }); load(); } catch (e) { setErr(e.message); } };

  const selOrders = orders.filter(o => o.table === sel);
  const selCalls = calls.filter(c => c.table === sel);
  const ready = orders.filter(o => o.status === 'ready');
  const pending = orders.filter(o => o.status === 'pending');
  useEffect(() => { if (!pending.length) stopAlarm('salle'); }, [pending.length]); // eslint-disable-line
  useEffect(() => { if (!calls.length) stopAlarm('appel'); }, [calls.length]);
  useEffect(() => () => { stopAlarm('salle'); stopAlarm('appel'); }, []);
  const todo = [...pending.map(o => ({ k: 'p' + o._id, t: `Table ${o.table} : confirmer la commande`, sub: `${o.customerName} · ${mins(o.createdAt) < 60 ? 'à l\'instant' : Math.floor(mins(o.createdAt) / 60) + ' min'}`, ok: false, table: o.table })),
    ...ready.map(o => ({ k: 'o' + o._id, t: `Servir la table ${o.table}`, sub: `prête depuis ${Math.max(1, Math.floor(mins(o.times?.ready || o.updatedAt) / 60))} min`, ok: true, table: o.table })),
    ...calls.map(c => ({ k: 'c' + c._id, t: c.type === 'bill' ? `Table ${c.table} demande l'addition` : `Table ${c.table} appelle un serveur`, sub: c.customerName || '', ok: false, table: c.table }))];

  return (
    <StaffShell title="Salle" subtitle="Le plan des tables en direct : servez les plats prêts et répondez aux appels." tabs={<div className="ws-tools"><button className={'sound-btn' + (sound ? ' on' : '')} onClick={toggleSound} aria-pressed={sound} title={sound ? 'Son activé' : 'Son coupé'}><Icon name={sound ? 'volume' : 'mute'} size={18} /><span>{sound ? 'Son activé' : 'Son coupé'}</span></button><span className={'ws-chip' + (calls.length ? ' hot' : '')}><Icon name="bell" size={16} />{calls.length} appel{calls.length > 1 ? 's' : ''} · {ready.length} à servir</span></div>}>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="ws-stats"><div><span>Tables occupées</span><b>{tables.filter(t => t.state !== 'libre').length}<small> / {tables.length}</small></b></div><div><span>Appels en attente</span><b>{calls.length}</b></div><div><span>Plats à servir</span><b>{ready.length}</b></div><div><span>En cuisine</span><b>{orders.filter(o => o.status !== 'ready').length}</b></div></div>
      <div className="floor-wrap">
        <div className="floor">
          <div className="legend">
            {Object.entries(LBL).map(([k, l]) => <span key={k}><i className={'dot s-' + k} />{l}</span>)}
            <span className="mute lg-count">{tables.filter(t => t.state !== 'libre').length} / {tables.length} occupées</span>
          </div>
          <div className="zones"><div>Bar</div><div>Passe cuisine</div></div>
          {[...new Set(tables.map(t => t.zone || 'Salle'))].map(z => <section key={z} aria-label={`Zone ${z}`}>
            {new Set(tables.map(t => t.zone)).size > 1 && <h2 className="zone-h">{z}</h2>}
            <div className="tgrid">
              {tables.filter(t => (t.zone || 'Salle') === z).map(t => (
                <button key={t.number} title={`Table ${t.label || t.number}`} className={`tbl s-${t.state}` + (sel === t.number ? ' sel' : '')} onClick={() => setSel(t.number)}>
                  <span className="h" style={{ fontSize: t.label ? 15 : 20, lineHeight: 1 }}>{t.label || t.number}</span><small>{LBL[t.state]}</small>
                </button>))}
            </div>
          </section>)}
        </div>
        <div className="side-col">
          <div className="panel col todo" style={{ gap: 10 }}>
            <div className="row"><span className="h grow" style={{ fontSize: 20 }}>À faire maintenant</span><span className="pill">{todo.length}</span></div>
            {!todo.length && <div className="mute">Tout est à jour, bravo !</div>}
            {todo.map(x => <button key={x.k} onClick={() => setSel(x.table)} className={'todo-item ' + (x.ok ? 'serve' : 'call')}><span className="ti-ic"><Icon name={x.ok ? 'check' : x.t.includes('addition') ? 'receipt' : 'bell'} size={20} /></span><span className="grow"><b>{x.t}</b><small>{x.sub}</small></span><Icon name="right" size={18} /></button>)}
          </div>
          <div className="panel col" style={{ gap: 14 }}>
            {sel ? <>
              <div className="row" style={{ justifyContent: 'space-between' }}><div><div className="lbl">Table sélectionnée</div><div className="h" style={{ fontSize: 44, lineHeight: 1 }}>{sel}</div></div><span className="pill">{LBL[tables.find(t => t.number === sel)?.state || 'libre']}</span></div>
              {!selOrders.length && !selCalls.length && <div className="mute">Rien en cours sur cette table.</div>}
              {selOrders.map(o => (
                <div key={o._id} className="col" style={{ gap: 10, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
                  <div className="row"><b className="grow">{o.customerName} · n° {o.number}</b><span className="pill">{{ pending: 'À confirmer', new: 'Reçue', preparing: 'En préparation', ready: 'Prête' }[o.status]}</span></div>
                  {o.items.map((l, i) => <div key={i} className="row" style={{ fontSize: 14.5, fontWeight: 600 }}><div className="tile" style={{ width: 40, height: 40, borderRadius: 10 }}><img src={l.photo} alt="" /></div><span className="grow">{l.qty} × {l.name}{l.options?.length > 0 && <small className="mute"> · {l.options.map(p => p.label).join(', ')}</small>}</span><span className="mute">{fcfa(l.price * l.qty)}</span></div>)}
                  {o.note && <div style={{ background: '#FFEFD8', color: 'var(--amber)', borderRadius: 12, padding: '10px 12px', fontSize: 13.5, fontWeight: 700 }}>{o.note}</div>}
                  {o.status === 'pending' && <div className="paybox"><span style={{ fontSize: 13.5, fontWeight: 600 }}>Cette personne est-elle bien à la table {o.table} ? <b style={{ color: 'var(--red)' }}>Annulation automatique dans {Math.max(0, (o.pendingMinutes ?? 10) - Math.floor(mins(o.createdAt) / 60))} min.</b></span><div className="row" style={{ gap: 8 }}><button className="pay-btn go" onClick={() => confirmOrder(o)}>Oui, confirmer</button><button className="pay-btn" style={{ background: 'var(--pink)' }} onClick={() => cancel(o)}>Non, refuser</button></div></div>}
                  {o.status !== 'pending' && <button className="btn sm" disabled={o.status !== 'ready'} onClick={() => serve(o)} style={{ width: '100%' }}>{o.status === 'ready' ? 'Marquer servie' : 'En attente de la cuisine'}</button>}
                  <button className="link-danger" onClick={() => cancel(o)}>Annuler cette commande</button>
                </div>))}
              {bill && bill.total > 0 && <div className="paybox">
                <div className="row"><span className="grow">À encaisser · table {sel}</span><b className="h" style={{ fontSize: 24 }}>{fcfa(bill.total)}</b></div>
                <div className="row" style={{ gap: 8 }}>{[['cash', 'Espèces'], ['momo', 'Mobile Money'], ['card', 'Carte']].map(([m, l]) => <button key={m} className="pay-btn" onClick={() => pay(m)}>{l}</button>)}</div>
              </div>}
              {selCalls.map(c => <div key={c._id} className="row" style={{ background: '#FFD5CF', borderRadius: 14, padding: '10px 12px' }}><b className="grow" style={{ color: '#6D0F05' }}>{c.type === 'bill' ? 'Demande l\'addition' : 'Appelle un serveur'}</b><button className="btn sm auto" onClick={() => resolve(c)}>Traité</button></div>)}
            </> : <div className="mute">Touchez une table du plan pour voir sa commande.</div>}
          </div>
        </div>
      </div>
    </StaffShell>
  );
}



