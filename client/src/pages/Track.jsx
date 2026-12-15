import React, { useCallback, useEffect, useState } from 'react';
import { t, useLang, dn } from '../i18n.js';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, fcfa } from '../api.js';
import { useLive } from '../useLive.js';
import { Back, CallButtons, hhmm } from '../components.jsx';
import { useStore } from '../store.jsx';
import { notifyReady, enablePush, pushSupported } from '../alerts.js';

const PENDING = ['pending', 'Confirmation par un serveur'];
const BASE = [['new', 'Commande reçue'], ['preparing', 'En préparation'], ['ready', 'Prête, un serveur arrive'], ['served', 'Servie à votre table']];
const TITLES = { pending: 'Un serveur arrive.', new: 'Bien reçu !', preparing: 'En cuisine, ça mijote.', ready: 'Votre plat est prêt !', served: 'Bon appétit !' }; // traduits à l'affichage

const Wrap = ({ children }) => <div className="shell"><div className="phone"><div className="page">{children}</div></div></div>;

export default function Track() {
  useLang();
  const { id } = useParams();
  const [qs] = useSearchParams();
  const k = qs.get('k') || '';
  const [o, setO] = useState(null);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState('');
  const load = useCallback(() => api(`/orders/${id}?k=${encodeURIComponent(k)}`).then(setO).catch(e => setErr(e.message)), [id]);
  useEffect(() => { load(); }, [load]);
  useLive({ orderKeys: [{ id, k }] }, { 'order:updated': (n) => { setO(prev => { if (prev && prev.status !== 'ready' && n.status === 'ready') notifyReady(n); return n; }); }, connect: load });
  const { customer } = useStore();
  const [editing, setEditing] = useState(null); // lignes en cours de modification
  const [pushOn, setPushOn] = useState(false);
  const [menu, setMenu] = useState({});
  const startEdit = () => {
    setEditing(o.items.map(l => ({ dishId: l.dish, name: l.name, nameEn: l.nameEn, qty: l.qty, options: (l.options || []).map(p => ({ name: p.name, label: p.label })), note: l.note })));
    api('/menu').then(m => setMenu(Object.fromEntries(m.map(d => [d._id, d.options || []])))).catch(() => {});
  };
  const setOpt = (i, name, label, required) => setEditing(a => a.map((l, j) => j !== i ? l : { ...l, options: [...l.options.filter(p => p.name !== name), ...(label ? [{ name, label }] : [])] }));
  const setQty = (i, d) => setEditing(a => a.map((l, j) => j === i ? { ...l, qty: Math.min(20, Math.max(1, l.qty + d)) } : l));
  const dropLine = (i) => setEditing(a => a.filter((_, j) => j !== i));
  const saveEdit = async () => {
    try { setO(await api(`/orders/${id}/items`, { method: 'PUT', body: { key: k, items: editing.map(({ dishId, qty, options, note }) => ({ dishId, qty, options, note })) } })); setEditing(null); setErr(''); } catch (e) { setErr(e.message); }
  };
  const wantPush = async () => { try { await enablePush(api, id, k); setPushOn(true); setErr(''); } catch (e) { setErr(e.message); } };
  const cancel = async () => {
    if (!confirm(t('Annuler cette commande ?'))) return;
    try { setO(await api(`/orders/${id}/cancel`, { method: 'PATCH', body: { key: k } })); } catch (e) { setErr(e.message); }
  };
  const call = async (type) => { try { await api('/calls', { method: 'POST', body: { table: o.table, code: customer.code, type, customerName: o.customerName } }); setSent(type); } catch (e) { setErr(e.message); } };

  if (err && !o) return <Wrap><Back to="/espace" label={t("Mon espace")} /><div className="err">{err}</div></Wrap>;
  if (!o) return <Wrap><Back to="/espace" label={t("Mon espace")} /><div className="mute">{t("Chargement…")}</div></Wrap>;
  if (o.status === 'cancelled') return (
    <Wrap>
      <div className="row"><Back to="/espace" label={t("Mon espace")} /></div>
      <div><div className="mute" style={{ fontSize: 13, fontWeight: 600 }}>{t('Commande n°')} {o.number} · {t('Table')} {o.table}</div><h1 className="h" style={{ margin: '2px 0 0', fontSize: 32, lineHeight: 1.04 }}>{t("Commande annulée")}</h1></div>
      <div className="card">{o.cancelReason || t('Cette commande a été annulée.')}</div>
      <Link to="/carte" className="btn red">{t("Choisir d'autres plats")}</Link>
    </Wrap>
  );
  const STEPS = o.status === 'pending' ? [PENDING, ...BASE] : BASE;
  const idx = STEPS.findIndex(s => s[0] === o.status);
  const done = (i) => i < idx || (o.status === 'served' && i === idx);
  return (
    <Wrap>
      <div className="row"><Back to="/espace" label={t("Mon espace")} /></div>
      <div><div className="mute" style={{ fontSize: 13, fontWeight: 600 }}>{t('Commande n°')} {o.number} · {t('Table')} {o.table}</div><h1 className="h" style={{ margin: '2px 0 0', fontSize: 32, lineHeight: 1.04 }}>{t(TITLES[o.status])}</h1></div>
      <div style={{ position: 'relative', height: 150, borderRadius: 26, overflow: 'hidden', background: '#222', color: '#fff' }}>
        <img src={o.items[0]?.photo} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,rgba(0,0,0,.82),rgba(0,0,0,.1) 85%)' }} />
        <div style={{ position: 'absolute', left: 20, top: 0, bottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', opacity: .85 }}>{t("Envoyée à")}</div><div className="h" style={{ fontSize: 52, lineHeight: 1 }}>{hhmm(o.createdAt)}</div></div>
      </div>
      <div className="row" style={{ gap: 6 }}>{STEPS.map((s, i) => <span key={s[0]} style={{ flex: 1, height: 6, borderRadius: 3, background: done(i) ? 'var(--green)' : i === idx ? 'var(--red)' : 'var(--line)' }} />)}</div>
      <div className="card steps" aria-live="polite">{STEPS.map((s, i) => <div key={s[0]} className={'step ' + (done(i) ? 'done' : i === idx ? 'now' : '')}><span className="dot">{done(i) ? '✓' : ''}</span><span className="grow">{t(s[1])}</span></div>)}</div>
      {editing ? <div className="card col" style={{ gap: 10 }}>
        <b>{t("Modifier ma commande")}</b>
        {editing.map((l, i) => <div key={i} className="col" style={{ gap: 6 }}><div className="row"><span className="grow">{dn(l)}</span>
          <button className="qbtn" onClick={() => setQty(i, -1)} aria-label={`Retirer un ${dn(l)}`} disabled={l.qty <= 1}>−</button><b aria-live="polite">{l.qty}</b><button className="qbtn" onClick={() => setQty(i, 1)} aria-label={`Ajouter un ${dn(l)}`}>+</button>
          <button className="qbtn" onClick={() => dropLine(i)} aria-label={`Supprimer ${dn(l)}`} disabled={editing.length === 1}>×</button></div>
          {(menu[l.dishId] || []).map(g => <label key={g.name} className="row" style={{ gap: 8, fontSize: 13.5 }}><span className="mute" style={{ minWidth: 90 }}>{g.name}</span><select className="in" style={{ padding: '6px 8px' }} value={l.options.find(p => p.name === g.name)?.label || ''} onChange={e => setOpt(i, g.name, e.target.value)}>{!g.required && <option value="">{t('Aucun')}</option>}{g.required && !l.options.find(p => p.name === g.name) && <option value="" disabled>{t('Choisir')}</option>}{g.choices.map(c => <option key={c.label} value={c.label}>{c.label}{c.extra ? ` (+${c.extra})` : ''}</option>)}</select></label>)}
        </div>)}
        {err && <div className="err" role="alert">{err}</div>}
        <div className="row"><button className="btn red" onClick={saveEdit}>{t("Enregistrer")}</button><button className="btn line" onClick={() => { setEditing(null); setErr(''); }}>{t("Annuler")}</button></div>
        <div className="mute" style={{ fontSize: 13 }}>{t("Pour ajouter un autre plat, utilisez « Ajouter des plats » : il rejoint votre table.")}</div>
      </div> : <div className="card col" style={{ gap: 8, fontSize: 14.5 }}>
        {o.items.map((l, i) => <div key={i} className="row"><span className="grow">{l.qty} × {dn(l)}{l.options?.length > 0 && <span className="mute"> · {l.options.map(p => p.label).join(', ')}</span>}{l.note && <span className="mute"> · {l.note}</span>}</span><b>{fcfa(l.price * l.qty)}</b></div>)}
        <div className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}><span className="grow mute">{t("Total")}</span><b className="h" style={{ fontSize: 22 }}>{fcfa(o.total)}</b></div>
      </div>}
      {err && !editing && <div className="err" role="alert">{err}</div>}
      {o.status === 'pending' && <div className="card" role="status">{t('Un serveur va confirmer votre commande. Sans réponse en {n} minutes, elle sera annulée automatiquement.', { n: o.pendingMinutes || 10 })}</div>}
      {pushSupported() && ['pending', 'new', 'preparing'].includes(o.status) && (pushOn ? <div className="ok" role="status">{t('Vous serez prévenu(e) même si vous fermez la page.')}</div> : <button className="btn soft" onClick={wantPush}>{t("Me prévenir quand c'est prêt, même page fermée")}</button>)}
      {(o.status === 'served' || o.paid) && <Link to={`/recu/${o._id}?k=${k}`} className="btn soft">{t("Voir mon reçu")}</Link>}
      {sent && <div className="ok" role="status">{sent === 'bill' ? t('Addition demandée : un serveur arrive.') : t('Un serveur arrive à votre table.')}</div>}
      <CallButtons sent={sent} onCall={call} onReset={() => setSent('')} />
      <Link to="/carte" className="btn line">{t("Ajouter des plats")}</Link>
      {(o.status === 'new' || o.status === 'pending') && !editing && <button className="btn line" onClick={startEdit}>{t("Modifier ma commande")}</button>}
      {(o.status === 'new' || o.status === 'pending') && <button className="btn line" onClick={cancel} style={{ color: 'var(--red)' }}>{t("Annuler la commande")}</button>}
    </Wrap>
  );
}

