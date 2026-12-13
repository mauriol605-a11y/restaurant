import React, { useCallback, useEffect, useState } from 'react';
import { api, fcfa } from '../api.js';
import { useLive, useTick } from '../useLive.js';
import { StaffShell, mins } from './Staff.jsx';
import { Icon } from '../components.jsx';

const LBL = { libre: 'Libre', prep: 'En cuisine', servir: 'À servir', appel: 'Appel', mange: 'Repas' };
const ST = { new: 'Reçue', preparing: 'En préparation', ready: 'Prête' };

export default function Floor() {
  const [tables, setTables] = useState([]);
  const [orders, setOrders] = useState([]);
  const [calls, setCalls] = useState([]);
  const [sel, setSel] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    try {
      const [t, o, c] = await Promise.all([api('/floor', { auth: true }), api('/orders?status=new,preparing,ready', { auth: true }), api('/calls', { auth: true })]);
      setTables(t); setOrders(o); setCalls(c);
    } catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);
  const token = JSON.parse(localStorage.getItem('staff') || '{}').token;
  useLive({ token }, { connect: load, 'order:new': load, 'order:updated': load, 'call:new': load, 'call:updated': load });
  useTick(30000);

  const serve = async (o) => { try { await api(`/orders/${o._id}/status`, { method: 'PATCH', body: { status: 'served' }, auth: true }); load(); } catch (e) { setErr(e.message); } };
  const resolve = async (c) => { try { await api(`/calls/${c._id}/resolve`, { method: 'PATCH', auth: true }); load(); } catch (e) { setErr(e.message); } };

  const ready = orders.filter(o => o.status === 'ready');
  const selOrders = orders.filter(o => o.table === sel);
  const selCalls = calls.filter(c => c.table === sel);
  const busy = tables.filter(t => t.state !== 'libre').length;
  const queue = [
    ...calls.map(c => ({ k: 'c' + c._id, kind: c.type === 'bill' ? 'bill' : 'bell', table: c.table, t: c.type === 'bill' ? "Demande l'addition" : 'Appelle un serveur', sub: c.customerName || '', btn: 'Traité', run: () => resolve(c) })),
    ...ready.map(o => ({ k: 'o' + o._id, kind: 'serve', table: o.table, t: 'Plat prêt à servir', sub: `${o.customerName} · prêt depuis ${Math.max(1, Math.floor(mins(o.times?.ready || o.updatedAt) / 60))} min`, btn: 'Servi', run: () => serve(o) }))
  ];

  return (
    <StaffShell active="salle" title="Salle"
      tabs={<div className="ops-legend">{Object.entries(LBL).map(([k, l]) => <span key={k}><i className={'lg s-' + k} />{l}</span>)}</div>}>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="ops-strip">
        <div><span>Tables occupées</span><b>{busy}<small> / {tables.length}</small></b></div>
        <div><span>Appels</span><b className={calls.length ? 'c-re' : ''}>{calls.length}</b></div>
        <div><span>Plats à servir</span><b className="c-gr">{ready.length}</b></div>
        <div><span>En cuisine</span><b className="c-am">{orders.filter(o => o.status !== 'ready').length}</b></div>
      </div>

      <div className="salle">
        <section className="ops-panel">
          <h2>Plan des tables</h2>
          <div className="plan">
            {tables.map(t => (
              <button key={t.number} aria-label={`Table ${t.number}, ${LBL[t.state]}`} className={`pt s-${t.state}` + (sel === t.number ? ' sel' : '')} onClick={() => setSel(t.number)}>
                <b>{t.number}</b><small>{LBL[t.state]}</small>
              </button>))}
          </div>
        </section>

        <div className="salle-side">
          <section className="ops-panel">
            <h2>À traiter <span className={queue.length ? 'hot' : ''}>{queue.length}</span></h2>
            {!queue.length && <div className="ops-muted">Tout est à jour.</div>}
            <div className="queue">
              {queue.map(x => (
                <div key={x.k} className={'q-row ' + x.kind}>
                  <button className="q-main" onClick={() => setSel(x.table)}>
                    <span className="q-ic"><Icon name={x.kind === 'bill' ? 'receipt' : x.kind === 'bell' ? 'bell' : 'check'} size={22} /></span>
                    <span className="q-tx"><b>Table {x.table}</b><small>{x.t}</small><small>{x.sub}</small></span>
                  </button>
                  <button className="q-act" onClick={x.run}>{x.btn}</button>
                </div>))}
            </div>
          </section>

          <section className="ops-panel">
            {sel ? <>
              <h2>Table {sel} <span>{LBL[tables.find(t => t.number === sel)?.state || 'libre']}</span></h2>
              {!selOrders.length && !selCalls.length && <div className="ops-muted">Rien en cours sur cette table.</div>}
              {selOrders.map(o => (
                <div key={o._id} className="sel-order">
                  <div className="so-h"><b>{o.customerName} · n° {o.number}</b><span>{ST[o.status]}</span></div>
                  {o.items.map((l, i) => <div key={i} className="so-l"><span>{l.qty}× {l.name}</span><span>{fcfa(l.price * l.qty)}</span></div>)}
                  {o.note && <div className="so-note">{o.note}</div>}
                  <button className="q-act wide" disabled={o.status !== 'ready'} onClick={() => serve(o)}>{o.status === 'ready' ? 'Marquer servie' : 'En attente de la cuisine'}</button>
                </div>))}
            </> : <div className="ops-muted">Touchez une table du plan pour voir sa commande.</div>}
          </section>
        </div>
      </div>
    </StaffShell>
  );
}

