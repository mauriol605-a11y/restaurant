import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, euro, getStaff, setStaff } from '../api.js';
import { Logo } from './Landing.jsx';

const CATS = ['Entrées', 'Plats', 'Desserts', 'Boissons'];
const STATIONS = ['chaud', 'froid', 'dessert', 'bar'];
const ALL = ['Lait', 'Gluten', 'Fruits à coque', 'Œufs', 'Poisson', 'Moutarde'];
const PHOTOS = ['burrata', 'assiette', 'tomates', 'magret', 'risotto', 'bar', 'tarte', 'mousse', 'cocktails', 'flamme'];
const EMPTY = { name: '', description: '', price: '', category: 'Plats', station: 'chaud', photo: '/img/magret.jpg', allergens: [], available: true, featured: false };

export default function Admin() {
  const nav = useNavigate();
  const [dishes, setDishes] = useState([]);
  const [stats, setStats] = useState(null);
  const [cat, setCat] = useState('Plats');
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState('');
  const [qr, setQr] = useState(null);
  const [table, setTable] = useState(1);
  const load = useCallback(async () => {
    try { const [d, s] = await Promise.all([api('/menu'), api('/stats', { auth: true })]); setDishes(d); setStats(s); } catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api(`/tables/${table}/qr`, { auth: true }).then(setQr).catch(() => setQr(null)); }, [table]);

  const toggle = async (d) => { try { await api(`/dishes/${d._id}/availability`, { method: 'PATCH', body: { available: !d.available }, auth: true }); load(); } catch (e) { setErr(e.message); } };
  const save = async (e) => {
    e.preventDefault(); setErr('');
    const body = { ...edit, price: Math.round(parseFloat(String(edit.price).replace(',', '.')) * 100) };
    if (!body.name.trim() || !(body.price >= 0)) return setErr('Nom et prix valides requis.');
    try { await api(edit._id ? `/dishes/${edit._id}` : '/dishes', { method: edit._id ? 'PUT' : 'POST', body, auth: true }); setEdit(null); load(); } catch (e2) { setErr(e2.message); }
  };
  const del = async () => { if (!edit._id || !confirm(`Supprimer « ${edit.name} » ?`)) return; try { await api(`/dishes/${edit._id}`, { method: 'DELETE', auth: true }); setEdit(null); load(); } catch (e) { setErr(e.message); } };
  const startEdit = (d) => setEdit({ ...d, price: (d.price / 100).toFixed(2).replace('.', ',') });
  const set = (k) => (e) => setEdit({ ...edit, [k]: e.target.value });
  const out = () => { setStaff(null); nav('/staff'); };

  return (
    <div className="admin light">
      <aside className="side"><img className="bg" src="/img/cuisine.jpg" alt="" /><div className="sh" />
        <div style={{ padding: '0 6px 22px' }}><Logo color="#fff" /></div>
        <button className="nv on">La carte</button>
        <Link to="/staff/cuisine" className="nv">Cuisine</Link>
        <Link to="/staff/salle" className="nv">Salle</Link>
        <button className="nv" onClick={out}>Se déconnecter</button>
        <div style={{ marginTop: 'auto', borderRadius: 22, overflow: 'hidden', height: 170, position: 'relative' }}>
          <img src="/img/maitre.jpg" alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 18%' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg,rgba(0,0,0,.85),rgba(0,0,0,.05) 70%)' }} />
          <div style={{ position: 'absolute', left: 14, right: 14, bottom: 12 }}><div className="h" style={{ fontSize: 18, lineHeight: 1.1 }}>Service du soir ouvert</div><div style={{ fontSize: 12.5, opacity: .8 }}>{getStaff()?.user.name}</div></div>
        </div>
      </aside>
      <main className="main">
        <div className="banner"><img src="/img/burrata.jpg" alt="" style={{ objectPosition: '50% 45%' }} />
          <div><div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--butter)' }}>Chez Marcel · Gérant</div><h1 className="h" style={{ margin: '8px 0 0', fontSize: 46, lineHeight: 1 }}>La carte</h1><div style={{ marginTop: 8, opacity: .82 }}>Les changements apparaissent tout de suite chez les clients.</div></div>
          <button className="btn red" style={{ width: 'auto' }} onClick={() => setEdit({ ...EMPTY, category: cat })}>+ Ajouter un plat</button></div>
        {stats && <div className="kpis"><div className="kpi"><span className="lbl">Commandes aujourd'hui</span><b className="h">{stats.orders}</b></div><div className="kpi"><span className="lbl">Chiffre du jour</span><b className="h">{euro(stats.revenue)}</b></div><div className="kpi"><span className="lbl">Panier moyen</span><b className="h">{euro(stats.basket)}</b></div><div className="kpi"><span className="lbl">Temps de préparation</span><b className="h">{stats.avgPrepMinutes} min</b></div></div>}
        {err && <div className="err" role="alert">{err}</div>}
        <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 20 }}>
          <div className="col" style={{ flex: '2 1 520px', minWidth: 0 }}>
            <div className="row" style={{ gap: 8 }}>{CATS.map(c => <button key={c} className="btn sm" style={{ background: cat === c ? 'var(--ink)' : 'var(--sand)', color: cat === c ? '#fff' : 'var(--ink)', border: cat === c ? 0 : '1px solid var(--line)' }} onClick={() => setCat(c)}>{c}</button>)}</div>
            <div className="panel" style={{ padding: 0, overflowX: 'auto' }}>
              <table className="t"><thead><tr><th></th><th>Plat</th><th>Prix</th><th>Statut</th></tr></thead><tbody>
                {dishes.filter(d => d.category === cat).map(d => (
                  <tr key={d._id} style={{ background: edit?._id === d._id ? 'var(--sand)' : undefined }}>
                    <td style={{ width: 72 }}><div className="tile" style={{ width: 56, height: 56, borderRadius: 14 }}><img src={d.photo} alt="" /></div></td>
                    <td><button style={{ background: 'none', border: 0, padding: 0, fontWeight: 700, textAlign: 'left' }} onClick={() => startEdit(d)}>{d.name}</button></td>
                    <td><b>{euro(d.price)}</b></td>
                    <td><button className={'sw' + (d.available ? ' on' : '')} onClick={() => toggle(d)} role="switch" aria-checked={d.available} aria-label={`${d.name} disponible`} /> <span style={{ fontSize: 13, fontWeight: 700, color: d.available ? 'var(--green)' : 'var(--mute)', marginLeft: 6 }}>{d.available ? 'Disponible' : 'Épuisé'}</span></td>
                  </tr>))}
              </tbody></table>
            </div>
            <div className="panel row" style={{ flexWrap: 'wrap', gap: 16 }}>
              {qr && <img src={qr.dataUrl} alt={`QR code table ${table}`} width="110" height="110" style={{ borderRadius: 12 }} />}
              <div className="grow" style={{ minWidth: 200 }}><div className="h" style={{ fontSize: 18 }}>QR code de la table</div><div className="mute" style={{ fontSize: 13.5, margin: '2px 0 8px' }}>{qr?.url}</div>
                <div className="row"><input className="in" type="number" min="1" max="28" value={table} onChange={e => setTable(Math.min(28, Math.max(1, Number(e.target.value) || 1)))} style={{ width: 90, height: 44 }} aria-label="Numéro de table" />
                  {qr && <a className="btn sm" style={{ width: 'auto' }} href={qr.dataUrl} download={`table-${table}.png`}>Télécharger</a>}</div></div>
            </div>
          </div>
          {edit && <form className="panel col" style={{ flex: '1 1 320px', minWidth: 0 }} onSubmit={save}>
            <div className="row"><span className="h grow" style={{ fontSize: 20 }}>{edit._id ? 'Modifier le plat' : 'Nouveau plat'}</span><button type="button" className="round" onClick={() => setEdit(null)} aria-label="Fermer">✕</button></div>
            <div style={{ height: 150, borderRadius: 18, overflow: 'hidden' }}><img src={edit.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{PHOTOS.map(p => <button type="button" key={p} onClick={() => setEdit({ ...edit, photo: `/img/${p}.jpg` })} className="tile" style={{ width: 38, height: 38, borderRadius: 10, padding: 0, border: edit.photo === `/img/${p}.jpg` ? '2px solid var(--ink)' : '2px solid transparent' }} aria-label={`Photo ${p}`}><img src={`/img/${p}.jpg`} alt="" /></button>)}</div>
            <label className="col" style={{ gap: 6 }}><span className="lbl">Nom</span><input className="in" value={edit.name} onChange={set('name')} /></label>
            <div className="row"><label className="col grow" style={{ gap: 6 }}><span className="lbl">Prix (€)</span><input className="in" value={edit.price} onChange={set('price')} inputMode="decimal" /></label>
              <label className="col grow" style={{ gap: 6 }}><span className="lbl">Catégorie</span><select className="in" value={edit.category} onChange={set('category')}>{CATS.map(c => <option key={c}>{c}</option>)}</select></label></div>
            <label className="col" style={{ gap: 6 }}><span className="lbl">Poste en cuisine</span><select className="in" value={edit.station} onChange={set('station')}>{STATIONS.map(c => <option key={c}>{c}</option>)}</select></label>
            <label className="col" style={{ gap: 6 }}><span className="lbl">Description</span><textarea className="in" value={edit.description} onChange={set('description')} /></label>
            <div><div className="lbl" style={{ marginBottom: 8 }}>Allergènes</div><div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{ALL.map(a => { const on = edit.allergens.includes(a); return <button type="button" key={a} className="btn sm" style={{ height: 36, background: on ? 'var(--ink)' : 'var(--sand)', color: on ? '#fff' : 'var(--ink)' }} onClick={() => setEdit({ ...edit, allergens: on ? edit.allergens.filter(x => x !== a) : [...edit.allergens, a] })}>{a}</button>; })}</div></div>
            <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={edit.featured} onChange={e => setEdit({ ...edit, featured: e.target.checked })} /> Suggestion du chef</label>
            <div className="row"><button className="btn red" style={{ flex: 1 }}>Enregistrer</button>{edit._id && <button type="button" className="btn line sm" onClick={del}>Supprimer</button>}</div>
          </form>}
        </div>
      </main>
    </div>
  );
}
