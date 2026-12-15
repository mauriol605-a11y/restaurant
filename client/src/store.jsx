import React, { createContext, useContext, useEffect, useState } from 'react';

const Ctx = createContext(null);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };

export function Provider({ children }) {
  const [customer, setCustomer] = useState(() => load('customer', { name: '', phone: '', table: '' }));
  const [cart, setCart] = useState(() => load('cart', []));
  // Commandes du client : { id, key } — la clé secrète donne seule accès au suivi de la commande.
  const [orders, setOrders] = useState(() => load('myOrders', []).filter(x => x && typeof x === 'object' && x.id && x.key));
  useEffect(() => localStorage.setItem('customer', JSON.stringify(customer)), [customer]);
  useEffect(() => localStorage.setItem('cart', JSON.stringify(cart)), [cart]);
  useEffect(() => localStorage.setItem('myOrders', JSON.stringify(orders)), [orders]);

  const qty = (id) => cart.filter(l => l.dishId === id).reduce((s, l) => s + l.qty, 0);
  const add = (dish, extra = {}) => setCart(c => {
    const note = extra.note || '';
    const options = extra.options || [];
    const key = options.map(o => o.name + ':' + o.label).join('|');
    const i = c.findIndex(l => l.dishId === dish._id && l.note === note && (l.options || []).map(o => o.name + ':' + o.label).join('|') === key);
    if (i >= 0) return c.map((l, j) => j === i ? { ...l, qty: l.qty + (extra.qty || 1) } : l);
    const unit = dish.price + options.reduce((t, o) => t + (o.extra || 0), 0);
    return [...c, { dishId: dish._id, name: dish.name, nameEn: dish.nameEn, price: unit, photo: dish.photo, note, options, qty: extra.qty || 1 }];
  });
  const dec = (dishId) => setCart(c => {
    const i = c.findLastIndex(l => l.dishId === dishId);
    if (i < 0) return c;
    return c.flatMap((l, j) => j !== i ? [l] : l.qty > 1 ? [{ ...l, qty: l.qty - 1 }] : []);
  });
  const remove = (i) => setCart(c => c.filter((_, j) => j !== i));
  const total = cart.reduce((s, l) => s + l.price * l.qty, 0);
  const count = cart.reduce((s, l) => s + l.qty, 0);
  const leave = () => { setCustomer({ name: '', phone: '', table: '' }); setCart([]); setOrders([]); };
  const rememberOrder = (o) => setOrders(a => [{ id: o._id, key: o.accessKey }, ...a.filter(x => x.id !== o._id)].slice(0, 20));
  return <Ctx.Provider value={{ customer, setCustomer, cart, setCart, qty, add, dec, remove, total, count, orders, rememberOrder, leave }}>{children}</Ctx.Provider>;
}
export const useStore = () => useContext(Ctx);
