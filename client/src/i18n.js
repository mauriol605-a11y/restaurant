import { useSyncExternalStore } from 'react';
import DICT from './i18n-en.js';

// Deux langues : français (par défaut) et anglais. Le texte français sert de clé ; sans traduction, il s'affiche tel quel.
let lang = (() => { try { return localStorage.getItem('lang') || ((navigator.language || 'fr').startsWith('en') ? 'en' : 'fr'); } catch { return 'fr'; } })();
const subs = new Set();
export const getLang = () => lang;
export function setLang(l) {
  lang = l === 'en' ? 'en' : 'fr';
  try { localStorage.setItem('lang', lang); } catch { /* ignoré */ }
  document.documentElement.lang = lang;
  subs.forEach(f => f());
}
export const useLang = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => lang);
if (typeof document !== 'undefined') document.documentElement.lang = lang;

// t('Texte') ou t('Table {n}', { n: 4 })
export function t(fr, vars) {
  let s = (lang === 'en' && DICT[fr]) || fr;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return s;
}
export const locale = () => (lang === 'en' ? 'en-GB' : 'fr-FR');

// Nom / description d'un plat (ou d'une ligne de commande) dans la langue choisie ; retombe sur le français.
export const dn = (x) => (lang === 'en' && x?.nameEn) || x?.name || '';
export const dd = (x) => (lang === 'en' && x?.descriptionEn) || x?.description || '';
