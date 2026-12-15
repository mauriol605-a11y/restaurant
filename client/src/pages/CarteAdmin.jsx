import React, { useCallback, useEffect, useState } from 'react';
import { api, fcfa } from '../api.js';
import AdminLayout from './AdminLayout.jsx';
import { Icon } from '../components.jsx';
import { uploadImage } from '../image.js';

const BASE_CATS = ['Pizzas', 'Pâtes', 'Burgers', 'Glaces', 'Boissons'];
const STATIONS = ['chaud', 'froid', 'dessert', 'bar'];
const ALL = ['Lait', 'Gluten', 'Fruits à coque', 'Œufs', 'Poisson', 'Arachides'];
const PHOTOS = ['pizza1', 'pizza2', 'pizza3', 'pizza4', 'pates1', 'pates2', 'pates3', 'burger1', 'burger2', 'glace1', 'glace2', 'glace3', 'glace4', 'cafe1', 'cafe2'];

// Options saisies en texte, une ligne par option : « Taille* : Moyenne, Grande +1500 » (* = obligatoire)
const optsToText = (opts = []) => opts.map(o => `${o.name}${o.required ? '*' : ''} : ${o.choices.map(c => c.label + (c.extra ? ` +${c.extra}` : '')).join(', ')}`).join('\n');
const textToOpts = (t = '') => t.split('\n').map(l => l.trim()).filter(Boolean).flatMap(l => {
  const i = l.indexOf(':');
  if (i < 1) return [];
  const head = l.slice(0, i).trim();
  const choices = l.slice(i + 1).split(',').map(c => c.trim()).filter(Boolean).map(c => { const m = c.match(/^(.*?)\s*\+\s*(\d+)$/); return m ? { label: m[1].trim(), extra: Number(m[2]) } : { label: c, extra: 0 }; });
  return choices.length ? [{ name: head.replace(/\*$/, '').trim(), required: head.endsWith('*'), choices }] : [];
});
const EMPTY = { name: '', description: '', price: '', category: 'Pizzas', station: 'chaud', photo: '/img/pizza3.jpg', allergens: [], available: true, featured: false, stock: '', nameEn: '', descriptionEn: '' };

export default function CarteAdmin() {
  const [dishes, setDishes] = useState([]);
  const [cat, setCat] = useState('Pizzas');
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [newCat, setNewCat] = useState(false);
  const CATS = [...BASE_CATS, ...new Set(dishes.map(d => d.category).filter(c => !BASE_CATS.includes(c)))];
  const load = useCallback(() => api('/menu').then(setDishes).catch(e => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const toggle = async (d) => { try { await api(`/dishes/${d._id}/availability`, { method: 'PATCH', body: { available: !d.available }, auth: true }); load(); } catch (e) { setErr(e.message); } };
  const save = async (e) => {
    e.preventDefault(); setErr('');
    const price = Math.round(Number(String(edit.price).replace(/\s/g, '').replace(',', '.')));
    if (!edit.name.trim() || !(price >= 0) || Number.isNaN(price)) return setErr('Un nom et un prix en FCFA sont requis.');
    try { const wasNew = !edit._id; await api(edit._id ? `/dishes/${edit._id}` : '/dishes', { method: edit._id ? 'PUT' : 'POST', body: { ...edit, category: edit.category.trim(), price, options: textToOpts(edit.optionsText) }, auth: true }); setCat(edit.category.trim()); setEdit(null); setNewCat(false); setOkMsg(wasNew ? `« ${edit.name.trim()} » est ajouté à la carte : les clients le voient tout de suite, la cuisine et la salle sont prévenues.` : `« ${edit.name.trim()} » est mis à jour.`); setTimeout(() => setOkMsg(''), 8000); load(); } catch (e2) { setErr(e2.message); }
  };
  const del = async () => { if (!edit._id || !confirm(`Supprimer « ${edit.name} » ?`)) return; try { await api(`/dishes/${edit._id}`, { method: 'DELETE', auth: true }); setEdit(null); load(); } catch (e) { setErr(e.message); } };
  const set = (k) => (e) => setEdit({ ...edit, [k]: e.target.value });

  return (
    <AdminLayout active="carte" title="La carte" subtitle="Les changements apparaissent tout de suite chez les clients." image="pizza2" action={<button className="btn red auto" onClick={() => { setNewCat(false); setEdit({ ...EMPTY, category: cat }); }}>Ajouter un plat</button>}>
      {err && <div className="err" role="alert">{err}</div>}
      {okMsg && <div className="ok" role="status">{okMsg}</div>}
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 18 }}>
        <div className="col" style={{ flex: '2 1 460px', minWidth: 0 }}>
          <div className="tabs">{CATS.map(c => <button key={c} className="btn sm" style={{ background: cat === c ? 'var(--ink)' : '#fff', color: cat === c ? '#fff' : 'var(--ink)', border: '1px solid var(--line)' }} onClick={() => setCat(c)}>{c}</button>)}</div>
          <div className="panel" style={{ padding: 0 }}>
            {dishes.filter(d => d.category === cat).map(d => (
              <div key={d._id} className="dishrow" style={{ background: edit?._id === d._id ? 'var(--sand)' : undefined }}>
                <div className="tile" style={{ width: 56, height: 56, borderRadius: 14 }}><img src={d.photo} alt="" /></div>
                <button className="grow" style={{ background: 'none', border: 0, padding: 0, fontWeight: 700, textAlign: 'left', minWidth: 140 }} onClick={() => setEdit({ ...d, optionsText: optsToText(d.options) })}>{d.name}<div className="mute" style={{ fontSize: 13, fontWeight: 500 }}>{fcfa(d.price)}</div></button>
                <span style={{ fontSize: 13, fontWeight: 700, color: d.available ? 'var(--green)' : 'var(--mute)' }}>{d.available ? 'Disponible' : 'Épuisé'}{d.stock != null && <small style={{ display: 'block', fontWeight: 600 }}>Stock : {d.stock}</small>}</span>
                <button className={'sw' + (d.available ? ' on' : '')} onClick={() => toggle(d)} role="switch" aria-checked={d.available} aria-label={`${d.name} disponible`} />
              </div>))}
            {!dishes.some(d => d.category === cat) && <div className="mute" style={{ padding: 20 }}>Aucun plat dans cette catégorie.</div>}
          </div>
        </div>
        {edit && <form className="panel col" style={{ flex: '1 1 320px' }} onSubmit={save}>
          <div className="row"><span className="h grow" style={{ fontSize: 20 }}>{edit._id ? 'Modifier le plat' : 'Nouveau plat'}</span><button type="button" className="back" onClick={() => setEdit(null)}><span aria-hidden="true">←</span>Retour</button></div>
          <div className="dish-photo"><img src={edit.photo} alt="Photo du plat" />
            <label className="btn soft sm dp-up"><Icon name="camera" size={16} />{busy ? 'Envoi…' : 'Ajouter ma photo'}<input type="file" accept="image/*" hidden disabled={busy} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true); setErr(''); try { setEdit(x => ({ ...x, photo: '' })); const url = await uploadImage(f, 'dish'); setEdit(x => ({ ...x, photo: url })); } catch (e2) { setErr(e2.message); setEdit(x => ({ ...x, photo: '/img/pizza3.jpg' })); } finally { setBusy(false); } }} /></label></div>
          <div className="mute" style={{ fontSize: 12.5 }}>Prenez la photo du plat avec votre téléphone, ou choisissez-en une dans la bibliothèque :</div>
          <div className="row wrap" style={{ gap: 6 }}>{PHOTOS.map(p => <button type="button" key={p} onClick={() => setEdit({ ...edit, photo: `/img/${p}.jpg` })} className="tile" style={{ width: 40, height: 40, borderRadius: 10, padding: 0, border: edit.photo === `/img/${p}.jpg` ? '2px solid var(--ink)' : '2px solid transparent' }} aria-label={`Photo ${p}`}><img src={`/img/${p}.jpg`} alt="" /></button>)}</div>
          <label className="col" style={{ gap: 6 }}><span className="lbl">Nom</span><input className="in" value={edit.name} onChange={set('name')} /></label>
          <div className="row"><label className="col grow" style={{ gap: 6 }}><span className="lbl">Prix (FCFA)</span><input className="in" value={edit.price} onChange={set('price')} inputMode="numeric" /></label>
            <label className="col grow" style={{ gap: 6 }}><span className="lbl">Catégorie</span>{newCat ? <input className="in" autoFocus placeholder="ex. Salades" value={edit.category} onChange={set('category')} maxLength={30} /> : <select className="in" value={edit.category} onChange={e => { if (e.target.value === '__new') { setNewCat(true); setEdit({ ...edit, category: '' }); } else set('category')(e); }}>{CATS.map(c => <option key={c}>{c}</option>)}<option value="__new">+ Nouvelle catégorie…</option></select>}</label></div>
          <label className="col" style={{ gap: 6 }}><span className="lbl">Stock (laisser vide = non suivi)</span><input className="in" value={edit.stock ?? ''} onChange={set('stock')} inputMode="numeric" placeholder="ex. 20 portions" /><span className="mute" style={{ fontSize: 12 }}>Chaque commande le diminue ; à 0, le plat passe en « épuisé » tout seul.</span></label>
          <label className="col" style={{ gap: 6 }}><span className="lbl">Poste en cuisine</span><select className="in" value={edit.station} onChange={set('station')}>{STATIONS.map(c => <option key={c}>{c}</option>)}</select></label>
          <label className="col" style={{ gap: 6 }}><span className="lbl">Description</span><textarea className="in" value={edit.description} onChange={set('description')} /></label>
          <label className="col" style={{ gap: 6 }}><span className="lbl">Description en anglais (facultatif)</span><textarea className="in" value={edit.descriptionEn ?? ''} onChange={set('descriptionEn')} /></label>
          <label className="col" style={{ gap: 6 }}><span className="lbl">Nom en anglais (facultatif)</span><input className="in" value={edit.nameEn ?? ''} onChange={set('nameEn')} /></label>
          <label className="col" style={{ gap: 6 }}><span className="lbl">Options au choix (une par ligne)</span>
            <textarea className="in" rows={3} value={edit.optionsText ?? optsToText(edit.options)} onChange={set('optionsText')} placeholder={'Taille* : Moyenne, Grande +1500\nSuppléments : Olives +300, Fromage +500'} />
            <span className="mute" style={{ fontSize: 12 }}>« * » après le nom = choix obligatoire. « +1500 » = supplément en FCFA.</span></label>
          <div><div className="lbl" style={{ marginBottom: 8 }}>Allergènes</div><div className="row wrap" style={{ gap: 8 }}>{ALL.map(a => { const on = edit.allergens.includes(a); return <button type="button" key={a} className="btn sm" style={{ height: 36, background: on ? 'var(--ink)' : 'var(--sand)', color: on ? '#fff' : 'var(--ink)' }} onClick={() => setEdit({ ...edit, allergens: on ? edit.allergens.filter(x => x !== a) : [...edit.allergens, a] })}>{a}</button>; })}</div></div>
          <label className="row" style={{ gap: 8 }}><input type="checkbox" checked={edit.featured} onChange={e => setEdit({ ...edit, featured: e.target.checked })} /> Suggestion du chef</label>
          <div className="row"><button className="btn red" style={{ flex: 1 }}>Enregistrer</button>{edit._id && <button type="button" className="btn line sm" onClick={del}>Supprimer</button>}</div>
        </form>}
      </div>
    </AdminLayout>
  );
}

