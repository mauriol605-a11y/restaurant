import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './styles.css';
createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);

// Application installable (écran d'accueil du téléphone) : service worker en production uniquement.
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));

// Les erreurs vues dans le navigateur sont envoyées au serveur (limitées, sans données personnelles).
const report = (message, stack) => { try { fetch('/api/client-error', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: String(message).slice(0, 300), stack: String(stack || '').slice(0, 600), url: location.pathname }), keepalive: true }); } catch { /* ignoré */ } };
window.addEventListener('error', (e) => report(e.message, e.error?.stack));
window.addEventListener('unhandledrejection', (e) => report(e.reason?.message || e.reason, e.reason?.stack));
