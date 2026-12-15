import React, { useEffect, useState } from 'react';
import { t, t as tr, useLang, dn } from '../i18n.js';
import { Navigate } from 'react-router-dom';
import { api, fcfa } from '../api.js';
import { useStore } from '../store.jsx';
import { Back } from '../components.jsx';

export default function Bill() {
  useLang();
  const { customer } = useStore();
  const [orders, setOrders] = useState(null);
  const [split, setSplit] = useState(1);
  const [tip, setTip] = useState(0);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (customer.name) api('/orders/lookup', { method: 'POST', body: { table: Number(customer.table), phone: customer.phone } }).then(setOrders).catch(e => setErr(e.message)); }, []); // eslint-disable-line
  if (!customer.name) return <Navigate to="/" replace />;
  const lines = (orders || []).flatMap(o => o.items);
  const sub = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const total = sub + Math.round(sub * tip / 100);
  const ask = async () => { try { await api('/calls', { method: 'POST', body: { table: Number(customer.table), code: customer.code, type: 'bill', customerName: customer.name } }); setSent(true); } catch (e) { setErr(e.message); } };
  return (
    <div className="shell"><div className="phone"><div className="page">
      <div className="row"><Back to="/espace" label={t("Mon espace")} /><h1 className="h" style={{ margin: 0, fontSize: 30 }}>{t("L'addition")}</h1></div>
      {!orders && !err && <div className="mute">{t("Chargement…")}</div>}
      {orders && !lines.length && <div className="card mute">{t("Aucune commande sur cette table pour l'instant.")}</div>}
      {lines.length > 0 && <>
        <div className="card col" style={{ gap: 10 }}>
          {lines.map((l, i) => <div key={i} className="row"><span className="grow">{l.qty} × {dn(l)}{l.options?.length > 0 && <span className="mute"> · {l.options.map(p => p.label).join(', ')}</span>}</span><b>{fcfa(l.price * l.qty)}</b></div>)}
          <div className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 10, alignItems: 'baseline' }}><span className="grow mute">{t("Total")}</span><span className="h" style={{ fontSize: 30 }}>{fcfa(total)}</span></div>
        </div>
        <div><div className="lbl" style={{ marginBottom: 8 }}>{t("Partager l'addition")}</div>
          <div className="row" style={{ background: 'var(--sand)', borderRadius: 20, padding: '10px 12px 10px 18px' }}><div className="grow"><b>{t(split > 1 ? '{n} personnes' : '{n} personne', { n: split })}</b><div className="mute" style={{ fontSize: 13 }}>{fcfa(Math.ceil(total / split))} {t('chacune')}</div></div>
            <button className="round" style={{ background: '#fff' }} onClick={() => setSplit(Math.max(1, split - 1))} aria-label={t("Moins")}>−</button><b>{split}</b><button className="round" style={{ background: '#fff' }} onClick={() => setSplit(split + 1)} aria-label={t("Plus")}>+</button></div></div>
        <div><div className="lbl" style={{ marginBottom: 8 }}>Pourboire (facultatif)</div>
          <div className="row" style={{ gap: 8 }}>{[0, 5, 10].map(t => <button key={t} className="btn sm" style={{ background: tip === t ? 'var(--ink)' : 'var(--sand)', color: tip === t ? '#fff' : 'var(--ink)' }} onClick={() => setTip(t)}>{t ? t + ' %' : tr('Non')}</button>)}</div></div>
        {err && <div className="err">{err}</div>}
        {sent ? <div className="ok" role="status">{t("Un serveur arrive avec le terminal de paiement.")}</div>
          : <button className="btn red" onClick={ask}>{tr('Prévenir le serveur')} · {fcfa(total)}</button>}
        <div className="mute" style={{ textAlign: 'center', fontSize: 12 }}>{t("Le règlement se fait au serveur, à votre table.")}</div>
      </>}
    </div></div></div>
  );
}
