import { useEffect, useRef } from 'react';
import { connect } from './api.js';

// Écoute des événements temps réel. handlers: { 'order:new': fn, ... }
export function useLive(auth, handlers) {
  const ref = useRef(handlers);
  ref.current = handlers;
  const key = JSON.stringify(auth);
  useEffect(() => {
    const s = connect(auth);
    for (const ev of Object.keys(ref.current)) s.on(ev, (p) => ref.current[ev]?.(p));
    s.on('connect', () => ref.current.connect?.());
    return () => s.close();
  }, [key]);
}

export function useTick(ms = 1000) {
  const [, set] = React.useState(0);
  useEffect(() => { const t = setInterval(() => set(x => x + 1), ms); return () => clearInterval(t); }, [ms]);
}
import React from 'react';
