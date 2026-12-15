import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import AdminLayout from './AdminLayout.jsx';
import { BRAND } from '../brand.js';
import { api } from '../api.js';

// Les QR sont générés ici, avec l'adresse du site ouvert dans le navigateur (modifiable).
export default function Qr() {
  const [base, setBase] = useState(window.location.origin);
  const [codes, setCodes] = useState([]);
  const [main, setMain] = useState('');
  const [tc, setTc] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/tables/codes', { auth: true }).then(r => setTc(r)).catch(e => setErr(e.message)); }, []);
  const rotate = async () => {
    if (!confirm('Renouveler tous les codes ? Les QR codes déjà imprimés cesseront de fonctionner : il faudra les réimprimer.')) return;
    try { setTc(await api('/tables/codes/rotate', { method: 'POST', auth: true })); } catch (e) { setErr(e.message); }
  };
  useEffect(() => {
    if (!tc) return;
    let live = true;
    const clean = base.replace(/\/$/, '');
    Promise.all(tc.codes.map(c => QRCode.toDataURL(`${clean}/t/${c.table}?c=${c.code}`, { margin: 1, width: 360 }))).then(r => live && setCodes(r)).catch(() => live && setCodes([]));
    QRCode.toDataURL(clean, { margin: 1, width: 480 }).then(r => live && setMain(r)).catch(() => {});
    return () => { live = false; };
  }, [base, tc]);
  const local = /localhost|127\.0\.0\.1/.test(base);
  return (
    <AdminLayout active="qr" title="QR codes des tables" subtitle="À imprimer : un QR unique, ou un QR par table." image="terrasse" action={<button className="btn white auto" onClick={() => window.print()}>Imprimer</button>}>
      <div className="panel col">
        <label className="col" style={{ gap: 6 }}><span className="lbl">Adresse du site encodée dans les QR codes</span><input className="in" value={base} onChange={e => setBase(e.target.value)} inputMode="url" /></label>
        {local && <div className="err">Cette adresse ne fonctionne que sur cet ordinateur. Avant d'imprimer, mettez l'adresse publique du site (ex. https://votre-site.bj).</div>}
      </div>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="panel row wrap" style={{ gap: 12, alignItems: 'center' }}>
        <div className="grow" style={{ minWidth: 240 }}><b>Code de table à 4 chiffres</b><div className="mute" style={{ fontSize: 14 }}>Chaque QR contient le code de sa table, et il est imprimé dessous. Il prouve que le client est bien devant la table : sans lui, aucune commande n'est possible.{tc && !tc.required && ' (Actuellement désactivé sur ce serveur.)'}</div></div>
        <button className="btn line sm auto" onClick={rotate}>Renouveler les codes</button>
      </div>
      {main && <div className="panel row wrap" style={{ gap: 20, breakInside: 'avoid' }}>
        <img src={main} alt="QR code d'accueil du site" style={{ width: 150, height: 150 }} />
        <div className="col grow" style={{ gap: 6, minWidth: 220 }}><div className="h" style={{ fontSize: 22 }}>QR code unique (accueil)</div><div className="mute" style={{ fontSize: 14 }}>Le client le scanne avec l'appareil photo de son téléphone, puis saisit son numéro de table, son nom et son téléphone. Un seul QR suffit pour tout le restaurant.</div><a href={main} download="qr-accueil.png" className="btn sm soft auto" style={{ alignSelf: 'flex-start' }}>Télécharger</a></div>
      </div>}
      <div className="mute" style={{ fontSize: 14 }}>Ou un QR par table : le numéro de table est alors déjà rempli.</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(170px,1fr))', gap: 14 }}>
        {codes.map((src, i) => (
          <div key={i} className="panel col" style={{ alignItems: 'center', gap: 8, padding: 14, breakInside: 'avoid' }}>
            <div className="mute" style={{ fontSize: 12, fontWeight: 700 }}>{BRAND.name}</div>
            <img src={src} alt={`QR code de la table ${tc.codes[i].label || tc.codes[i].table}`} style={{ width: '100%', maxWidth: 160, height: 'auto' }} />
            <div className="h" style={{ fontSize: 22 }}>Table {tc.codes[i].label || tc.codes[i].table}</div>
            <div className="code-chip">Code {tc?.codes[i]?.code}</div>
            <a href={src} download={`table-${String(tc.codes[i].table).padStart(2, '0')}.png`} className="btn sm soft" style={{ width: '100%' }}>Télécharger</a>
          </div>))}
      </div>
    </AdminLayout>
  );
}

