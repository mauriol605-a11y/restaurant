export const home = (role) => ({ cuisine: '/staff/cuisine', salle: '/staff/salle', gerant: '/staff/gerant', superadmin: '/staff/admin', borne: '/pointage' }[role] || '/staff');
export const ROLE_LABEL = { cuisine: 'Cuisine', salle: 'Salle', gerant: 'Gérant', superadmin: 'Super admin', borne: 'Borne de pointage' };
