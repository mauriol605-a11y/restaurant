import React, { useCallback, useEffect, useState } from 'react';
import { t, useLang } from '../i18n.js';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, fcfa } from '../api.js';
import { useLive } from '../useLive.js';
import { useStore } from '../store.jsx';
import { Back, CallButtons, Icon, StatusPill, hhmm } from '../components.jsx';
import { BRAND } from '../brand.js';
import { askNotify, canNotify, notifyReady } from '../alerts.js';

// « Mon espace » : le tableau de bord du client à sa table.
export default function Espace() {
  useLang();
  const { customer, orders: refs, leave, rememberOrder } = useStore();
  const nav = useNavigate();
  const { state } = useLocation();
  const [orders, setOrders] = useState(null);
  const [sent, setSent] = useState('');
  const [err, setErr] = useState('');
  const recover = async () => {
    setErr('');
    try {
      const r = await api('/orders/recover', { method: 'POST', body: { table: Number(customer.table), phone: customer.phone, code: customer.code } });
      if (!r.length) return setErr(t('Aucune commande trouvée avec ce numéro de téléphone.'));
      r.reverse().forEach(x => rememberOrder({ _id: x._id, accessKey: x.accessKey }));
    } catch (e) { setErr(e.message); }
  };
  const keyOf = (id) => refs.find(r => r.id === id)?.key || '';
  const load = useCallback(() => refs.length ? api('/orders/batch', { method: 'POST', body: { items: refs.map(r => ({ id: r.id, k: r.key })) } }).then(setOrders).catch(e => setErr(e.message)) : setOrders([]), [refs.map(r => r.id).join(',')]); // eslint-disable-line
  useEffect(() => { load(); }, [load]);
  const [readyMsg, setReadyMsg] = useState(null);
  const [askable, setAskable] = useState(canNotify());
  useLive({ orderKeys: refs.map(r => ({ id: r.id, k: r.key })) }, { 'order:updated': (o) => {
    setOrders(a => { const prev = (a || []).find(x => x._id === o._id); if (prev && prev.status !== 'ready' && o.status === 'ready') { notifyReady(o); setReadyMsg(o); } return (a || []).map(x => x._id === o._id ? o : x); });
  }, connect: load });
  if (!customer.name) return <Navigate to="/" replace />;

  const call = async (type) => { try { await api('/calls', { method: 'POST', body: { table: Number(customer.table), code: customer.code, type, customerName: customer.name } }); setSent(type); } catch (e) { setErr(e.message); } };
  const list = orders || [];
  const total = list.filter(o => o.status !== 'cancelled').reduce((s, o) => s + o.total, 0);
  const active = list.filter(o => o.status !== 'served' && o.status !== 'cancelled').length;
  const waiting = list.filter(o => o.status === 'pending');
  const quit = () => { if (confirm(t('Quitter la table ? Votre panier et vos commandes seront effacés de cet appareil.'))) { leave(); nav('/', { replace: true }); } };

  return (
    <div className="shell cream"><div className="phone cream">
      <div className="dash-hero"><img src="/img/terrasse.jpg" alt="" style={{ objectPosition: '50% 40%' }} />
        <div className="col" style={{ gap: 14 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}><Back to="/carte" variant="glass" label={t("La carte")} /><span className="pill" style={{ background: 'rgba(255,255,255,.22)', color: '#fff' }}>{BRAND.name}</span></div>
          <div><div style={{ opacity: .85, fontSize: 14 }}>{t('Mon espace')} · {t('Table')} {customer.table}</div><h1 className="h" style={{ margin: '2px 0 0', fontSize: 'clamp(30px,6vw,40px)', lineHeight: 1.02 }}>{t('Bonjour')} {customer.name.split(' ')[0]}</h1></div>
          <div className="row" style={{ gap: 10 }}>
            <div style={{ flex: 1, background: 'rgba(255,255,255,.16)', borderRadius: 18, padding: '10px 14px' }}><div style={{ fontSize: 12, opacity: .8 }}>{t("Commandes")}</div><b className="h" style={{ fontSize: 24 }}>{list.length}</b></div>
            <div style={{ flex: 1, background: 'rgba(255,255,255,.16)', borderRadius: 18, padding: '10px 14px' }}><div style={{ fontSize: 12, opacity: .8 }}>{t("En cours")}</div><b className="h" style={{ fontSize: 24 }}>{active}</b></div>
            <div style={{ flex: 3, background: 'rgba(255,255,255,.16)', borderRadius: 18, padding: '10px 14px' }}><div style={{ fontSize: 12, opacity: .8 }}>{t("À régler")}</div><b className="h" style={{ fontSize: 20, whiteSpace: 'nowrap' }}>{fcfa(total)}</b></div>
          </div>
        </div>
      </div>
      <div className="page" style={{ paddingTop: 18 }}>
        {state?.justSent && !waiting.length && <div className="ok" role="status">{t('Commande n° {n} envoyée en cuisine. Vous suivez son avancement ici en direct.', { n: state.justSent })}</div>}
        {waiting.length > 0 && <div className="ok" role="status">{t('Un serveur passe à votre table pour confirmer votre commande n° {n}. Elle part en cuisine juste après.', { n: waiting.map(o => o.number).join(', ') })}</div>}
        {readyMsg && <div className="ok ready-banner" role="alert"><b>{t("Votre plat est prêt !")}</b> {t('Commande n° {n} : un serveur arrive à votre table.', { n: readyMsg.number })}</div>}
        {askable && refs.length > 0 && <button className="btn soft sm" onClick={async () => { await askNotify(); setAskable(false); }}><Icon name="bell" size={18} /> {t("Me prévenir quand mon plat est prêt")}</button>}
        {err && <div className="err" role="alert">{err}</div>}
        {sent && <div className="ok" role="status">{sent === 'bill' ? t('Addition demandée : un serveur arrive.') : t('Un serveur arrive à votre table.')}</div>}
        <div className="sec-title"><h2 className="h">{t("Mes commandes")}</h2><Link to="/carte" className="pill-btn"><Icon name="plus" size={18} stroke={2.6} />{t("Commander")}</Link></div>
        {orders === null && <div className="mute">{t("Chargement…")}</div>}
        {orders && !list.length && customer.phone && <div className="card col" style={{ gap: 8 }}><span>{t('Vous avez changé de téléphone ou vidé votre navigateur ?')}</span><button className="btn line" onClick={recover}>{t('Retrouver mes commandes')}</button>{err && <div className="err">{err}</div>}</div>}
        {orders && !list.length && <div className="card mute" style={{ textAlign: 'center', padding: 28 }}>{t("Vous n'avez pas encore commandé.")}<div style={{ marginTop: 12 }}><Link to="/carte" className="btn soft sm auto" style={{ display: 'inline-flex' }}>{t("Voir la carte")}</Link></div></div>}
        <div className="col" style={{ gap: 12 }}>
          {list.map(o => (
            <Link key={o._id} to={`/suivi/${o._id}?k=${keyOf(o._id)}`} className={'ord ' + o.status}>
              <div className="row"><b className="grow">{t('Commande n°')} {o.number} · {hhmm(o.createdAt)}</b><StatusPill status={o.status} /></div>
              <div className="row" style={{ gap: 6 }}>{o.items.slice(0, 5).map((l, i) => <span key={i} className="tile" style={{ width: 44, height: 44, borderRadius: 12 }}><img src={l.photo} alt="" /></span>)}<span className="mute grow" style={{ fontSize: 13.5, marginLeft: 6 }}>{o.items.reduce((s, l) => s + l.qty, 0)} {t('article(s)')}</span><b>{fcfa(o.total)}</b></div>
            </Link>))}
        </div>
        {list.length > 0 && <CallButtons sent={sent} onCall={call} onReset={() => setSent('')} />}
        {list.length > 0 && <Link to="/addition" className="bill-link"><img src="/img/terrasse.jpg" alt="" /><span>{t("Voir l'addition de ma table")}</span><span><Icon name="arrow" size={22} /></span></Link>}
        <button className="quit" onClick={quit}>{t("Quitter la table")}</button>
      </div>
    </div></div>
  );
}

