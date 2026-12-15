import React, { useEffect, useRef, useState } from 'react';
import { cameraSupported, detect, loadFace, snapshot } from '../face.js';

// Caméra + détection du visage.
// mode « verify » : visage stable → contrôle de présence réelle (2 clignements OU tourner la tête) → gabarits + vignette.
// mode « enroll » : 5 captures guidées (face, gauche, droite, sourire, face).
const ENROLL = ['Regardez droit devant vous', 'Tournez très légèrement la tête à gauche', 'Tournez très légèrement la tête à droite', 'Souriez', 'Regardez droit, naturellement'];
const wait = (ms) => new Promise(r => setTimeout(r, ms));

export default function FaceScanner({ mode = 'verify', onResult, onCancel, paused = false, loop = false }) {
  const video = useRef(null);
  const [msg, setMsg] = useState('Démarrage de la caméra…');
  const [tone, setTone] = useState('idle'); // idle | ok | warn | bad
  const [step, setStep] = useState(0);
  const [err, setErr] = useState('');
  const pausedRef = useRef(paused); pausedRef.current = paused;
  const loopRef = useRef(loop); loopRef.current = loop;

  useEffect(() => {
    let stop = false, stream = null;
    const say = (m, t = 'idle') => { if (!stop) { setMsg(m); setTone(t); } };
    (async () => {
      if (!cameraSupported()) return setErr('Cette caméra n\'est pas accessible : le site doit être ouvert en HTTPS et la caméra autorisée.');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      } catch { return setErr('Caméra refusée ou introuvable. Autorisez la caméra dans le navigateur puis rechargez la page.'); }
      if (stop) return stream.getTracks().forEach(t => t.stop());
      video.current.srcObject = stream; await video.current.play().catch(() => {});
      say('Chargement de la reconnaissance faciale…');
      try { await loadFace(); } catch { return setErr('Impossible de charger la reconnaissance faciale. Vérifiez la connexion.'); }
      try { mode === 'enroll' ? await enroll() : await verifyLoop(); } catch (e) { if (!stop) setErr(e.message || 'Erreur de caméra'); }
    })();

    // Attend un visage bien cadré, stable sur `n` images consécutives.
    async function steady(n = 4, label = 'Placez votre visage dans le cadre') {
      let ok = 0, last = null;
      while (!stop) {
        if (pausedRef.current) { await wait(300); continue; }
        const d = await detect(video.current);
        if (!d) { ok = 0; say(label); }
        else if (d.size < 0.22) { ok = 0; say('Rapprochez-vous de la caméra', 'warn'); }
        else if (!d.centered) { ok = 0; say('Centrez votre visage dans le cadre', 'warn'); }
        else if (Math.abs(d.yaw - 0.5) > 0.1) { ok = 0; say('Regardez droit devant vous', 'warn'); }
        else { ok++; last = d; say('Ne bougez plus…', 'ok'); if (ok >= n) return last; }
        await wait(120);
      }
      return null;
    }

    async function verifyLoop() {
      while (!stop) {
        const first = await steady(4);
        if (!first) return;
        const thumb = snapshot(video.current, first.box);
        // Contrôle de présence réelle : une photo ou un écran ne cligne pas et ne tourne pas la tête.
        const kind = Math.random() < 0.5 ? 'blink' : 'turn';
        const ok = await challenge(kind);
        if (!ok) { say('Contrôle non réussi. Recommençons…', 'bad'); await wait(1200); continue; }
        const second = await steady(3, 'Regardez à nouveau la caméra');
        if (!second) return;
        say('Vérification…', 'ok');
        await onResult?.({ descriptors: [first.descriptor, second.descriptor], thumb, liveness: true });
        if (!loopRef.current) return; // en mode borne, on enchaîne avec la personne suivante
      }
    }

    async function challenge(kind) {
      const until = Date.now() + 9000;
      let base = 0, blinks = 0, closed = false, turned = false, samples = 0;
      say(kind === 'blink' ? 'Clignez deux fois des yeux' : 'Tournez la tête d\'un côté, puis revenez', 'warn');
      while (!stop && Date.now() < until) {
        const d = await detect(video.current);
        if (!d) { await wait(80); continue; }
        if (kind === 'blink') {
          samples++; base = Math.max(base, d.ear);
          if (samples > 3) {
            if (!closed && d.ear < base * 0.72) closed = true;
            else if (closed && d.ear > base * 0.85) { closed = false; blinks++; say(blinks === 1 ? 'Encore une fois' : 'Bien !', 'ok'); }
            if (blinks >= 2) return true;
          }
        } else {
          if (!turned && Math.abs(d.yaw - 0.5) > 0.14) { turned = true; say('Revenez face à la caméra', 'ok'); }
          else if (turned && Math.abs(d.yaw - 0.5) < 0.07) return true;
        }
        await wait(60);
      }
      return false;
    }

    async function enroll() {
      const got = [];
      for (let i = 0; i < ENROLL.length && !stop; i++) {
        setStep(i + 1);
        say(ENROLL[i]);
        await wait(900);
        let d = null, tries = 0;
        while (!stop && !d && tries++ < 120) {
          const x = await detect(video.current);
          if (x && x.size > 0.22 && x.centered && x.score > 0.7) d = x; else await wait(120);
        }
        if (!d) { if (!stop) setErr('Visage non détecté. Placez-vous face à la caméra, dans un endroit éclairé, puis recommencez.'); return; }
        got.push(d.descriptor); say('Capturé', 'ok'); await wait(350);
      }
      if (!stop) { say('Enregistrement…', 'ok'); await onResult?.({ descriptors: got }); }
    }
    return () => { stop = true; stream?.getTracks().forEach(t => t.stop()); };
  }, [mode]); // eslint-disable-line

  if (err) return <div className="fs-err" role="alert"><b>{err}</b>{onCancel && <button className="btn line sm" onClick={onCancel}>Fermer</button>}</div>;
  return (
    <div className="fs">
      <div className={'fs-cam ' + tone}>
        <video ref={video} muted playsInline aria-label="Caméra" />
        <div className="fs-oval" aria-hidden="true" />
      </div>
      <div className={'fs-msg ' + tone} role="status" aria-live="polite">{msg}</div>
      {mode === 'enroll' && <div className="fs-steps" aria-hidden="true">{ENROLL.map((_, i) => <i key={i} className={i < step ? 'on' : ''} />)}</div>}
    </div>
  );
}
