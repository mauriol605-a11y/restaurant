import React from 'react';
import AdminLayout from './AdminLayout.jsx';

export const mins = (d) => Math.max(0, Math.floor((Date.now() - new Date(d)) / 1000));
export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

// Page « poste » (cuisine, salle, aide) : en-tête + outils à droite ; le cadre est fourni par StaffFrame.
export function StaffShell({ title, subtitle, tabs, children }) {
  return <AdminLayout title={title} subtitle={subtitle} action={tabs}>{children}</AdminLayout>;
}
