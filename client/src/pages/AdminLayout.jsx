import React from 'react';
import { getStaff } from '../api.js';
import { ROLE_LABEL } from '../roles.js';

// En-tête d'une page de l'espace du personnel (le cadre et la barre latérale sont dans StaffFrame).
export default function AdminLayout({ title, subtitle, action, children }) {
  const s = getStaff();
  return (
    <>
      <div className="ph-head">
        <div><div className="eyebrow">{s ? ROLE_LABEL[s.user.role] : ''}</div><h1 className="h">{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
        {action}
      </div>
      {children}
    </>
  );
}
