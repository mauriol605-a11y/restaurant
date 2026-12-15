import React, { useCallback, useEffect, useState } from 'react';
import { api, fcfa } from '../api.js';
import AdminLayout from './AdminLayout.jsx';

const ymd = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const back = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };
const PRESETS = [['Aujourd\'hui', 0], ['7 jours', 6], ['30 jours', 29], ['90 jours', 89]];
const dayLabel = (s) => new Date(s + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });

export default function Reports() {
  const [from, setFrom] = useState(back(6));
  const [to, setTo] = useState(back(0));
  const [r, setR] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    setErr('');
    api(`/reports?from=${from}&to=${to}`, { auth: true }).then(setR).catch(e => setErr(e.message));
  }, [from, to]);
  useEffect(() => { load(); }, [load]);

  const download = async (path, name) => {
    try {
      const res = await fetch(`/api/reports/${path}?from=${from}&to=${to}`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error('Export impossible');
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a'); a.href = url; a.download = `${name}-${from}-${to}.csv`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setErr(e.message); }
  };
  const Delta = ({ v }) => v == null ? <small className="mute">—</small> : <small className={'delta ' + (v >= 0 ? 'up' : 'down')}>{v >= 0 ? '▲' : '▼'} {Math.abs(v)} %</small>;

  const maxRev = Math.max(1, ...(r?.days || []).map(d => d.revenue));
  const maxQty = Math.max(1, ...(r?.dishes || []).map(d => d.qty));
  const maxH = Math.max(1, ...(r?.hours || [0]));
  const compact = (r?.days.length || 0) > 14;

  return (
    <AdminLayout active="rapports" title="Rapports" subtitle="L'historique de vos ventes, plat par plat, jour par jour."
      action={<div className="row wrap" style={{ gap: 8 }}><button className="btn red auto" onClick={() => download('export.csv', 'commandes')} disabled={!r}>Commandes (Excel)</button><button className="btn white auto" onClick={() => download('export-compta.csv', 'ecritures-ventes')} disabled={!r}>Écritures comptables</button></div>}>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="panel row wrap" style={{ gap: 10 }}>
        {PRESETS.map(([l, n]) => <button key={l} className={'opt' + (from === back(n) && to === back(0) ? ' on' : '')} onClick={() => { setFrom(back(n)); setTo(back(0)); }}>{l}</button>)}
        <label className="row" style={{ gap: 6 }}><span className="lbl">Du</span><input className="in" type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} style={{ width: 160 }} /></label>
        <label className="row" style={{ gap: 6 }}><span className="lbl">au</span><input className="in" type="date" value={to} min={from} max={back(0)} onChange={e => setTo(e.target.value)} style={{ width: 160 }} /></label>
      </div>
      {r && <>
        <div className="kpis2">
          <div className="kpi2"><div><span className="lbl">Chiffre d'affaires</span><b className="h">{fcfa(r.revenue)}</b><Delta v={r.previous.revenueChange} /></div></div>
          <div className="kpi2"><div><span className="lbl">Commandes</span><b className="h">{r.orders}</b><Delta v={r.previous.ordersChange} /></div></div>
          <div className="kpi2"><div><span className="lbl">Panier moyen</span><b className="h">{fcfa(r.basket)}</b></div></div>
          <div className="kpi2"><div><span className="lbl">Annulées</span><b className="h">{r.cancelled}</b></div></div>
        </div>
        <div className="mute" style={{ fontSize: 13.5 }}>Variation par rapport à la période précédente de même durée ({r.previous.from} → {r.previous.to}) : {fcfa(r.previous.revenue)} · {r.previous.orders} commande(s).</div>
        <section className="panel row wrap" style={{ gap: 10 }}>
          <b className="h grow" style={{ fontSize: 20, minWidth: 160 }}>Encaissements</b>
          {[['Espèces', r.byMethod.cash], ['Mobile Money', r.byMethod.momo], ['Carte', r.byMethod.card], ['Non encaissé', r.byMethod.unpaid]].map(([l, v]) => <div key={l} className="pay-chip"><span>{l}</span><b>{fcfa(v)}</b></div>)}
        </section>
        <section className="panel">
          <b className="h" style={{ fontSize: 20 }}>Chiffre d'affaires par jour</b>
          <div className="rbars" style={{ marginTop: 14 }}>{r.days.map(d => (
            <div key={d.date} className="rb" title={`${d.date} : ${fcfa(d.revenue)} · ${d.orders} commande(s)`}>
              {!compact && <small>{d.revenue ? fcfa(d.revenue).replace(' FCFA', '') : ''}</small>}
              <i style={{ height: Math.max(3, d.revenue / maxRev * 100) + '%' }} />
              {!compact && <span>{dayLabel(d.date)}</span>}
            </div>))}</div>
        </section>
        <section className="panel">
          <b className="h" style={{ fontSize: 20 }}>Par personne</b>
          {!r.staff.length && <div className="mute" style={{ marginTop: 10 }}>Aucune donnée sur la période (suivi des serveurs actif depuis cette version).</div>}
          {r.staff.length > 0 && <div className="tscroll"><table className="tbl-staff"><thead><tr><th>Nom</th><th>Servies</th><th>Valeur servie</th><th>Encaissements</th><th>Montant encaissé</th><th>Confirmées</th><th>Préparées</th></tr></thead><tbody>{r.staff.map(p => <tr key={p.name}><th scope="row">{p.name}</th><td>{p.served}</td><td>{fcfa(p.servedRevenue)}</td><td>{p.collected}</td><td>{fcfa(p.collectedRevenue)}</td><td>{p.confirmed}</td><td>{p.prepared}</td></tr>)}</tbody></table></div>}
        </section>
        <div className="cols3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))' }}>
          <section className="panel">
            <b className="h" style={{ fontSize: 20 }}>Plats les plus vendus</b>
            {!r.dishes.length && <div className="mute" style={{ marginTop: 10 }}>Aucune vente sur la période.</div>}
            <div className="col" style={{ gap: 12, marginTop: 12 }}>{r.dishes.slice(0, 10).map(d => (
              <div key={d.name}><div className="row"><span className="grow">{d.name}</span><b>{d.qty}</b><span className="mute" style={{ fontSize: 13, minWidth: 96, textAlign: 'right' }}>{fcfa(d.revenue)}</span></div>
                <div className="rline"><i style={{ width: d.qty / maxQty * 100 + '%' }} /></div></div>))}</div>
          </section>
          <section className="panel">
            <b className="h" style={{ fontSize: 20 }}>Heures d'affluence</b>
            <div className="rbars hours" style={{ marginTop: 14 }}>{r.hours.map((n, h) => (h >= 7 && h <= 23) && <div key={h} className="rb" title={`${h} h : ${n} commande(s)`}><i style={{ height: Math.max(3, n / maxH * 100) + '%' }} /><span>{h}h</span></div>)}</div>
          </section>
        </div>
      </>}
    </AdminLayout>
  );
}
