import React, { useEffect, useState } from 'react';
import { t, useLang, dn, dd } from '../i18n.js';
import { Link, Navigate } from 'react-router-dom';
import { api, fcfa } from '../api.js';
import { useLive } from '../useLive.js';
import { useStore } from '../store.jsx';
import { Back, LangSwitch } from '../components.jsx';
import { BRAND } from '../brand.js';

const BASE_CATS = ['Pizzas', 'Pâtes', 'Burgers', 'Glaces', 'Boissons'];

export function Qty({ dish, onNeed }) {
  const { qty, add, dec } = useStore();
  const q = qty(dish._id);
  if (!dish.available) return null;
  const needs = dish.options?.length > 0;
  const plus = () => (needs ? onNeed?.() : add(dish));
  return q ? (
    <div className="stepper" onClick={(e) => e.stopPropagation()}>
      <button aria-label={t("Retirer")} onClick={() => dec(dish._id)}>−</button><span>{q}</span><button aria-label={t("Ajouter")} onClick={plus}>+</button>
    </div>
  ) : (
    <button className="add" aria-label={`${t('Ajouter')} ${dn(dish)}`} onClick={(e) => { e.stopPropagation(); plus(); }}>+</button>
  );
}

export default function Menu() {
  useLang();
  const { customer, total, count, orders, add } = useStore();
  const [dishes, setDishes] = useState(null);
  const [cat, setCat] = useState('Pizzas');
  const [open, setOpen] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api('/menu').then(setDishes).catch(e => setErr(e.message));
  useEffect(() => { load(); }, []);
  useLive({}, { 'menu:updated': load });
  if (!customer.table || !customer.name) return <Navigate to={customer.table ? `/t/${customer.table}` : "/"} replace />;
  const CATS = [...BASE_CATS, ...new Set((dishes || []).map(d => d.category).filter(c => !BASE_CATS.includes(c)))];
  const list = (dishes || []).filter(d => d.category === cat);
  const featured = (dishes || []).find(d => d.featured && d.available);

  return (
    <div className="shell"><div className="phone wide">
      <div className="hero">
        <img src="/img/terrasse.jpg" alt="" style={{ objectPosition: '50% 40%' }} />
        <div className="top">
          <Back to={`/t/${customer.table}`} variant="glass" label={t("Mes infos")} />
          <div className="row" style={{ gap: 8 }}>
            <LangSwitch />
            <span className="pill" style={{ background: 'rgba(255,255,255,.22)', color: '#fff' }}>{t('Table')} {customer.table}</span>
            {orders.length > 0 && <Link to="/espace" className="pill" style={{ background: '#fff', color: 'var(--ink)' }}>{t("Mon espace")}</Link>}
          </div>
        </div>
        <div className="in-hero"><h1 className="h" style={{ margin: 0, fontSize: 'clamp(30px,5vw,44px)', lineHeight: 1 }}>{BRAND.name}</h1><div style={{ fontSize: 14, opacity: .88, marginTop: 4 }}>{t(BRAND.tagline)} · {BRAND.city}</div></div>
      </div>
      <div className="sheet">
        <div className="cats" role="tablist">{CATS.map(c => <button key={c} role="tab" aria-selected={c === cat} className={c === cat ? 'on' : ''} onClick={() => setCat(c)}>{t(c)}</button>)}</div>
        {err && <div className="err" style={{ marginTop: 12 }}>{err}</div>}
        {!dishes && !err && <div className="mute" style={{ marginTop: 14 }}>{t("Chargement de la carte…")}</div>}
        <div className="dishes">
          {featured && cat === featured.category && (
            <div className="chef" onClick={() => setOpen(featured)}>
              <img src={featured.photo} alt="" />
              <div className="t"><div><span style={{ background: 'var(--butter)', color: 'var(--ink)', fontSize: 11, fontWeight: 800, borderRadius: 6, padding: '3px 7px' }}>{t("SUGGESTION DU CHEF")}</span><div className="h" style={{ fontSize: 22, marginTop: 6 }}>{featured.name} · {fcfa(featured.price)}</div></div>
                <button className="add" style={{ position: 'static', background: '#fff', color: 'var(--ink)', flex: 'none' }} aria-label={`${t('Ajouter')} ${dn(featured)}`} onClick={(e) => { e.stopPropagation(); featured.options?.length ? setOpen(featured) : add(featured); }}>+</button></div>
            </div>
          )}
          {list.map(d => (
            <div key={d._id} className={'dish' + (d.available ? '' : ' off')} onClick={() => setOpen(d)}>
              <div className="grow"><div className="name">{dn(d)}</div><div className="mute" style={{ fontSize: 12.5, marginTop: 2 }}>{dd(d)}</div>
                <div className="price" style={{ color: d.available ? 'var(--ink)' : 'var(--amber)' }}>{d.available ? fcfa(d.price) : t('Indisponible ce soir')}{d.available && d.stock != null && d.stock <= 5 && <small className="low"> · {t('plus que {n}', { n: d.stock })}</small>}</div></div>
              <div className="img"><div className="tile"><img src={d.photo} alt="" style={d.available ? null : { filter: 'grayscale(1)' }} /></div><Qty dish={d} onNeed={() => setOpen(d)} /></div>
            </div>
          ))}
        </div>
      </div>
      {count > 0 && <Link to="/panier" className="floatbar"><span>{t('Voir mon panier')} · {fcfa(total)}</span><span className="n">{count}</span></Link>}
      {open && <Detail dish={open} onClose={() => setOpen(null)} />}
    </div></div>
  );
}

function Detail({ dish, onClose }) {
  useLang();
  const { add } = useStore();
  const [n, setN] = useState(1);
  const [note, setNote] = useState('');
  const [pick, setPick] = useState({});
  const opts = dish.options || [];
  const chosen = opts.flatMap(o => { const c = o.choices.find(x => x.label === pick[o.name]); return c ? [{ name: o.name, label: c.label, extra: c.extra || 0 }] : []; });
  const missing = opts.find(o => o.required && !pick[o.name]);
  const unit = dish.price + chosen.reduce((t, o) => t + o.extra, 0);
  return (
    <div className="modal" onClick={onClose}>
      <div className="box" role="dialog" aria-label={dn(dish)} onClick={(e) => e.stopPropagation()}>
        <div style={{ position: 'relative', height: 240 }}>
          <img src={dish.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          <button className="back" style={{ position: 'absolute', left: 14, top: 14, background: '#fff' }} onClick={onClose}><span aria-hidden="true">←</span>{t("Retour")}</button>
        </div>
        <div className="col" style={{ padding: '20px 20px 0', gap: 14 }}>
          <div className="row" style={{ alignItems: 'flex-start' }}><div className="grow"><h2 className="h" style={{ margin: 0, fontSize: 28, lineHeight: 1.04 }}>{dn(dish)}</h2><div className="mute" style={{ marginTop: 6, fontSize: 14 }}>{dish.description}</div></div><div className="h" style={{ fontSize: 20, textAlign: 'right' }}>{fcfa(dish.price)}</div></div>
          {dish.allergens?.length > 0 && <div className="row wrap" style={{ gap: 8 }}>{dish.allergens.map(a => <span key={a} className="pill" style={{ background: '#FFEFD8', color: 'var(--amber)' }}>{a}</span>)}</div>}
          {opts.map(o => (
            <div key={o.name} className="col" style={{ gap: 8 }}>
              <span className="lbl">{o.name}{o.required ? t(' · obligatoire') : t(' · facultatif')}</span>
              <div className="row wrap" style={{ gap: 8 }}>{o.choices.map(c => {
                const on = pick[o.name] === c.label;
                return <button type="button" key={c.label} className={'opt' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setPick({ ...pick, [o.name]: on && !o.required ? undefined : c.label })}>{c.label}{c.extra > 0 && <small> +{fcfa(c.extra)}</small>}</button>;
              })}</div>
            </div>))}
          <label className="col" style={{ gap: 6 }}><span className="lbl">{t("Une précision ?")}</span><input className="in" value={note} onChange={e => setNote(e.target.value)} placeholder={t("Peu pimenté, sans oignon…")} maxLength={120} /></label>
          <div className="row">
            <div className="row" style={{ background: 'var(--sand)', borderRadius: 28, height: 56, fontWeight: 800, gap: 0 }}>
              <button className="round" style={{ background: 'none', width: 46, height: 56 }} onClick={() => setN(Math.max(1, n - 1))} aria-label={t("Moins")}>−</button><span style={{ minWidth: 18, textAlign: 'center' }}>{n}</span><button className="round" style={{ background: 'none', width: 46, height: 56 }} onClick={() => setN(n + 1)} aria-label={t("Plus")}>+</button>
            </div>
            <button className="btn red grow" disabled={!dish.available || !!missing} onClick={() => { add(dish, { qty: n, note: note.trim(), options: chosen }); onClose(); }}>{!dish.available ? t('Indisponible') : missing ? `${t('Choisissez')} : ${missing.name}` : `${t('Ajouter')} · ${fcfa(unit * n)}`}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

