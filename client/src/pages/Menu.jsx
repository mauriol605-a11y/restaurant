import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, euro } from '../api.js';
import { useLive } from '../useLive.js';
import { useStore } from '../store.jsx';

const CATS = ['Entrées', 'Plats', 'Desserts', 'Boissons'];

export function Qty({ dish }) {
  const { qty, add, dec } = useStore();
  const q = qty(dish._id);
  if (!dish.available) return null;
  return q ? (
    <div className="stepper" onClick={(e) => e.stopPropagation()}>
      <button aria-label="Retirer" onClick={() => dec(dish._id)}>−</button><span>{q}</span><button aria-label="Ajouter" onClick={() => add(dish)}>+</button>
    </div>
  ) : (
    <button className="add" aria-label={`Ajouter ${dish.name}`} onClick={(e) => { e.stopPropagation(); add(dish); }}>+</button>
  );
}

export default function Menu() {
  const { customer, total, count } = useStore();
  const [dishes, setDishes] = useState(null);
  const [cat, setCat] = useState('Plats');
  const [open, setOpen] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api('/menu').then(setDishes).catch(e => setErr(e.message));
  useEffect(() => { load(); }, []);
  useLive({}, { 'menu:updated': load });
  const { add } = useStore();
  if (!customer.name) return <Navigate to="/identification" replace />;
  const list = (dishes || []).filter(d => d.category === cat);
  const featured = (dishes || []).find(d => d.featured && d.available);

  return (
    <div className="phone">
      <div className="hero">
        <img src="/img/terrasse.jpg" alt="" />
        <div style={{ position: 'absolute', left: 16, right: 16, top: 18, zIndex: 1 }} className="row">
          <span className="pill" style={{ background: 'rgba(255,255,255,.22)', color: '#fff' }}>Table {customer.table} · {customer.name.split(' ')[0]}</span>
        </div>
        <div className="in-hero"><h1 className="h" style={{ margin: 0, fontSize: 34, lineHeight: 1 }}>Chez Marcel</h1><div style={{ fontSize: 13.5, opacity: .85, marginTop: 4 }}>Cuisine de saison</div></div>
      </div>
      <div className="sheet">
        <div className="cats" role="tablist">{CATS.map(c => <button key={c} role="tab" className={c === cat ? 'on' : ''} onClick={() => setCat(c)}>{c}</button>)}</div>
        <div className="col" style={{ marginTop: 14, gap: 10 }}>
          {err && <div className="err">{err}</div>}
          {!dishes && !err && <div className="mute">Chargement de la carte…</div>}
          {featured && cat === featured.category && (
            <div className="chef" onClick={() => setOpen(featured)}>
              <img src={featured.photo} alt="" />
              <div className="t"><div><span style={{ background: 'var(--butter)', color: 'var(--ink)', fontSize: 11, fontWeight: 800, borderRadius: 6, padding: '3px 7px' }}>SUGGESTION DU CHEF</span><div className="h" style={{ fontSize: 21, marginTop: 6 }}>{featured.name} · {euro(featured.price)}</div></div>
                <button className="add" style={{ position: 'static', background: '#fff', color: 'var(--ink)' }} aria-label={`Ajouter ${featured.name}`} onClick={(e) => { e.stopPropagation(); add(featured); }}>+</button></div>
            </div>
          )}
          {list.map(d => (
            <div key={d._id} className={'dish' + (d.available ? '' : ' off')} onClick={() => setOpen(d)}>
              <div className="grow"><div className="name">{d.name}</div><div className="mute" style={{ fontSize: 12.5, marginTop: 2 }}>{d.description}</div>
                <div className="price" style={{ color: d.available ? 'var(--ink)' : 'var(--amber)' }}>{d.available ? euro(d.price) : 'Indisponible ce soir'}</div></div>
              <div className="img"><div className="tile"><img src={d.photo} alt="" style={d.available ? null : { filter: 'grayscale(1)' }} /></div><Qty dish={d} /></div>
            </div>
          ))}
        </div>
      </div>
      {count > 0 && <Link to="/panier" className="floatbar"><span>Voir mon panier · {euro(total)}</span><span className="n">{count}</span></Link>}
      {open && <Detail dish={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Detail({ dish, onClose }) {
  const { add } = useStore();
  const [n, setN] = useState(1);
  const [note, setNote] = useState('');
  return (
    <div className="modal" onClick={onClose}>
      <div className="box" onClick={(e) => e.stopPropagation()}>
        <div style={{ position: 'relative', height: 240 }}>
          <img src={dish.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          <button className="round" style={{ position: 'absolute', left: 16, top: 16, background: '#fff' }} onClick={onClose} aria-label="Fermer">✕</button>
        </div>
        <div className="col" style={{ padding: '20px 20px 0', gap: 14 }}>
          <div className="row" style={{ alignItems: 'flex-start' }}><div className="grow"><h2 className="h" style={{ margin: 0, fontSize: 30, lineHeight: 1.02 }}>{dish.name}</h2><div className="mute" style={{ marginTop: 6, fontSize: 14 }}>{dish.description}</div></div><div className="h" style={{ fontSize: 24 }}>{euro(dish.price)}</div></div>
          {dish.allergens?.length > 0 && <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{dish.allergens.map(a => <span key={a} className="pill" style={{ background: '#FFEFD8', color: 'var(--amber)' }}>{a}</span>)}</div>}
          <label className="col" style={{ gap: 6 }}><span className="lbl">Une précision ?</span><input className="in" value={note} onChange={e => setNote(e.target.value)} placeholder="Cuisson, sans oignons…" maxLength={120} /></label>
          <div className="row">
            <div className="row" style={{ background: 'var(--sand)', borderRadius: 28, height: 56, fontWeight: 800, gap: 0 }}>
              <button className="round" style={{ background: 'none', width: 46, height: 56 }} onClick={() => setN(Math.max(1, n - 1))} aria-label="Moins">−</button><span style={{ minWidth: 18, textAlign: 'center' }}>{n}</span><button className="round" style={{ background: 'none', width: 46, height: 56 }} onClick={() => setN(n + 1)} aria-label="Plus">+</button>
            </div>
            <button className="btn red grow" disabled={!dish.available} onClick={() => { add(dish, { qty: n, note: note.trim() }); onClose(); }}>{dish.available ? `Ajouter · ${euro(dish.price * n)}` : 'Indisponible'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
