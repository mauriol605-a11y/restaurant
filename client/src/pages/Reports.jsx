import React, { useCallback, useEffect, useState } from 'react';
import { api, fcfa, getStaff } from '../api.js';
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

  const exportCsv = async () => {
    try {
      const res = await fetch(`/api/reports/export.csv?from=${from}&to=${to}`, { headers: { Authorization: 'Bearer ' + getStaff().token } });
      if (!res.ok) throw new Error('Export impossible');
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a'); a.href = url; a.download = `commandes-${from}-${to}.csv`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setErr(e.message); }
  };

  const maxRev = Math.max(1, ...(r?.days || []).map(d => d.revenue));
  const maxQty = Math.max(1, ...(r?.dishes || []).map(d => d.qty));
  const maxH = Math.max(1, ...(r?.hours || [0]));
  const compact = (r?.days.length || 0) > 14;

  return (
    <AdminLayout active="rapports" title="Rapports" subtitle="L'historique de vos ventes, plat par plat, jour par jour."
      action={<button className="btn red auto" onClick={exportCsv} disabled={!r}>Exporter en CSV (Excel)</button>}>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="panel row wrap" style={{ gap: 10 }}>
        {PRESETS.map(([l, n]) => <button key={l} className={'opt' + (from === back(n) && to === back(0) ? ' on' : '')} onClick={() => { setFrom(back(n)); setTo(back(0)); }}>{l}</button>)}
        <label className="row" style={{ gap: 6 }}><span className="lbl">Du</span><input className="in" type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} style={{ width: 160 }} /></label>
        <label className="row" style={{ gap: 6 }}><span className="lbl">au</span><input className="in" type="date" value={to} min={from} max={back(0)} onChange={e => setTo(e.target.value)} style={{ width: 160 }} /></label>
      </div>
      {r && <>
        <div className="kpis2">
          <div className="kpi2"><div><span className="lbl">Chiffre d'affaires</span><b className="h">{fcfa(r.revenue)}</b></div></div>
          <div className="kpi2"><div><span className="lbl">Commandes</span><b className="h">{r.orders}</b></div></div>
          <div className="kpi2"><div><span className="lbl">Panier moyen</span><b className="h">{fcfa(r.basket)}</b></div></div>
          <div className="kpi2"><div><span className="lbl">Annulées</span><b className="h">{r.cancelled}</b></div></div>
        </div>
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
