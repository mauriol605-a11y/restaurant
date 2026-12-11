import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, fcfa } from '../api.js';
import { useLive } from '../useLive.js';
import { Back, hhmm } from '../components.jsx';

const STEPS = [['new', 'Commande reçue'], ['preparing', 'En préparation'], ['ready', 'Prête, un serveur arrive'], ['served', 'Servie à votre table']];
const TITLES = { new: 'Bien reçu !', preparing: 'En cuisine, ça mijote.', ready: 'Votre plat est prêt !', served: 'Bon appétit !' };

const Wrap = ({ children }) => <div className="shell"><div className="phone"><div className="page">{children}</div></div></div>;

export default function Track() {
  const { id } = useParams();
  const [o, setO] = useState(null);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState('');
  const load = useCallback(() => api(`/orders/${id}`).then(setO).catch(e => setErr(e.message)), [id]);
  useEffect(() => { load(); }, [load]);
  useLive({ orderId: id }, { 'order:updated': setO, connect: load });
  const call = async (type) => { try { await api('/calls', { method: 'POST', body: { table: o.table, type, customerName: o.customerName } }); setSent(type); } catch (e) { setErr(e.message); } };

  if (err && !o) return <Wrap><Back to="/espace" label="Mon espace" /><div className="err">{err}</div></Wrap>;
  if (!o) return <Wrap><Back to="/espace" label="Mon espace" /><div className="mute">Chargement…</div></Wrap>;
  const idx = STEPS.findIndex(s => s[0] === o.status);
  const done = (i) => i < idx || (o.status === 'served' && i === idx);
  return (
    <Wrap>
      <div className="row"><Back to="/espace" label="Mon espace" /></div>
      <div><div className="mute" style={{ fontSize: 13, fontWeight: 600 }}>Commande n° {o.number} · Table {o.table}</div><h1 className="h" style={{ margin: '2px 0 0', fontSize: 32, lineHeight: 1.04 }}>{TITLES[o.status]}</h1></div>
      <div style={{ position: 'relative', height: 150, borderRadius: 26, overflow: 'hidden', background: '#222', color: '#fff' }}>
        <img src={o.items[0]?.photo} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,rgba(0,0,0,.82),rgba(0,0,0,.1) 85%)' }} />
        <div style={{ position: 'absolute', left: 20, top: 0, bottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', opacity: .85 }}>Envoyée à</div><div className="h" style={{ fontSize: 52, lineHeight: 1 }}>{hhmm(o.createdAt)}</div></div>
      </div>
      <div className="row" style={{ gap: 6 }}>{STEPS.map((s, i) => <span key={s[0]} style={{ flex: 1, height: 6, borderRadius: 3, background: done(i) ? 'var(--green)' : i === idx ? 'var(--red)' : 'var(--line)' }} />)}</div>
      <div className="card steps" aria-live="polite">{STEPS.map((s, i) => <div key={s[0]} className={'step ' + (done(i) ? 'done' : i === idx ? 'now' : '')}><span className="dot">{done(i) ? '✓' : ''}</span><span className="grow">{s[1]}</span></div>)}</div>
      <div className="card col" style={{ gap: 8, fontSize: 14.5 }}>
        {o.items.map((l, i) => <div key={i} className="row"><span className="grow">{l.qty} × {l.name}{l.note && <span className="mute"> · {l.note}</span>}</span><b>{fcfa(l.price * l.qty)}</b></div>)}
        <div className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 8 }}><span className="grow mute">Total</span><b className="h" style={{ fontSize: 22 }}>{fcfa(o.total)}</b></div>
      </div>
      {sent && <div className="ok" role="status">{sent === 'bill' ? 'Addition demandée : un serveur arrive.' : 'Un serveur arrive à votre table.'}</div>}
      <div className="row wrap"><button className="btn soft" style={{ flex: '1 1 160px' }} onClick={() => call('waiter')}>Appeler un serveur</button><button className="btn red" style={{ flex: '1 1 160px' }} onClick={() => call('bill')}>Demander l'addition</button></div>
      <Link to="/carte" className="btn line">Ajouter des plats</Link>
    </Wrap>
  );
}
