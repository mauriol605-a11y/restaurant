import React, { useState , useEffect} from 'react';
import { t, useLang, dn } from '../i18n.js';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { getGeo } from '../face.js';
import { api, fcfa } from '../api.js';
import { useStore } from '../store.jsx';
import { Back, Icon } from '../components.jsx';

export default function Cart() {
  useLang();
  const { customer, setCustomer, cart, setCart, remove, total, count, rememberOrder } = useStore();
  const nav = useNavigate();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [net, setNet] = useState(false);
  const [policyGeo, setPolicyGeo] = useState(false);
  useEffect(() => { api('/site/policy').then(p => setPolicyGeo(!!p.geo)).catch(() => {}); }, []);
  if (!customer.table || !customer.name) return <Navigate to={customer.table ? `/t/${customer.table}` : "/"} replace />;

  const send = async () => {
    if (!customer.name.trim()) return setErr(t("Indiquez votre nom."));
    if (customer.phone.replace(/\D/g, '').length < 8) return setErr(t("Indiquez un numéro de téléphone valide."));
    setBusy(true); setErr(''); setNet(false);
    try {
      const geo = policyGeo ? await getGeo(8000) : null;
      const o = await api('/orders', { method: 'POST', body: { customerName: customer.name, phone: customer.phone, table: Number(customer.table), code: customer.code, note, ...(geo ? { geo } : {}), items: cart.map(l => ({ dishId: l.dishId, qty: l.qty, note: l.note, options: (l.options || []).map(o => ({ name: o.name, label: o.label })) })) } });
      rememberOrder(o); setCart([]);
      nav('/espace', { replace: true, state: { justSent: o.number } });
    } catch (e) { setErr(e.message); setNet(!!e.network); setBusy(false); }
  };
  const setQty = (i, d) => setCart(cart.map((x, j) => j === i ? { ...x, qty: x.qty + d } : x));

  return (
    <div className="shell cream"><div className="phone cream"><div className="cart">
      <div className="cart-hero">
        <img src="/img/pizza2.jpg" alt="" />
        <div className="top"><Back to="/carte" variant="glass" label={t("La carte")} /><span className="pill glassy">{t('Table')} {customer.table}</span></div>
        <div className="txt"><h1 className="h">{t("Mon panier")}</h1><p>{count ? t(count > 1 ? '{n} articles prêts à partir en cuisine' : '{n} article prêt à partir en cuisine', { n: count }) : t('Rien pour le moment')}</p></div>
      </div>

      <div className="cart-body">
        {cart.length === 0 ? (
          <div className="empty"><div className="big-ic"><Icon name="bag" size={34} /></div><b>{t("Votre panier est vide")}</b><span className="mute">{t("Choisissez vos plats sur la carte.")}</span><Link to="/carte" className="btn red auto" style={{ marginTop: 6 }}>{t("Voir la carte")}</Link></div>
        ) : (
          <div className="col" style={{ gap: 12 }}>
            {cart.map((l, i) => (
              <div key={i} className="line-item">
                <div className="tile ph-sq"><img src={l.photo} alt="" /></div>
                <div className="grow">
                  <b className="nm">{dn(l)}</b>
                  {l.options?.length > 0 && <div className="mute" style={{ fontSize: 12.5 }}>{l.options.map(o => o.label).join(' · ')}</div>}
                  {l.note && <div className="mute" style={{ fontSize: 12.5 }}>{l.note}</div>}
                  <div className="price">{fcfa(l.price * l.qty)}</div>
                </div>
                <div className="qty" role="group" aria-label={`Quantité ${dn(l)}`}>
                  <button onClick={() => l.qty > 1 ? setQty(i, -1) : remove(i)} aria-label={t("Moins")}><Icon name={l.qty > 1 ? 'minus' : 'trash'} size={17} stroke={2.6} /></button>
                  <b>{l.qty}</b>
                  <button onClick={() => setQty(i, 1)} aria-label={t("Plus")}><Icon name="plus" size={17} stroke={2.6} /></button>
                </div>
              </div>
            ))}
            <Link to="/carte" className="add-more"><Icon name="plus" size={18} stroke={2.6} />{t("Ajouter un autre plat")}</Link>
          </div>
        )}

        {cart.length > 0 && <>
          <section className="panel2">
            <div className="who"><div><div className="lbl">{t("Commande de")}</div><b>{customer.name}</b><span className="mute"> · {customer.phone} · Table {customer.table}</span></div><Link to={`/t/${customer.table}`} className="edit">{t("Modifier")}</Link></div>
            <textarea className="in white" value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder={t("Une remarque pour la cuisine ? Allergie, bien cuite…")} aria-label={t("Remarque pour la cuisine")} />
          </section>

          <section className="recap">
            <img src="/img/glace4.jpg" alt="" />
            <div className="in">
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <div><div className="lbl" style={{ color: 'rgba(255,255,255,.75)' }}>{t("Total à régler à la fin du repas")}</div><div className="h tot">{fcfa(total)}</div></div>
                <span className="pill glassy">{t('Table')} {customer.table}</span>
              </div>
              {err && <div className="errcard" role="alert"><span className="ei"><Icon name="alert" size={22} /></span><div><b>{net ? t('Connexion impossible') : t('Un souci est survenu')}</b><span>{err}</span>{net && <button type="button" className="retry" onClick={send}>{t('Réessayer')}</button>}</div></div>}
              <button className="send" disabled={!cart.length || busy} onClick={send}>{busy ? t('Envoi en cours…') : <>{t("Envoyer en cuisine")} <Icon name="arrow" size={22} /></>}</button>
            </div>
          </section>
        </>}
      </div>
    </div></div></div>
  );
}


