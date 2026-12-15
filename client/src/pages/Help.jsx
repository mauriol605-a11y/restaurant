import React, { useEffect, useState } from 'react';
import { api, getStaff } from '../api.js';
import { StaffShell } from './Staff.jsx';
import { Link } from '../components.jsx';

const GUIDES = {
  cuisine: ['Poste Cuisine', [
    ['Une nouvelle commande arrive', 'Un bip retentit et un ticket apparaît dans la colonne « Nouvelles ». Touchez « Commencer » : la commande passe « En préparation » et le client le voit.'],
    ['Quand le plat est prêt', 'Touchez « Prêt » : la salle est prévenue, et le client reçoit une notification. Si la commande est restée longtemps, le ticket devient orange puis rouge.'],
    ['Imprimer un ticket', 'Bouton « Imprimer » sur le ticket (imprimante de la cuisine). Le bip se coupe avec le bouton du haut si nécessaire.'],
    ['Un plat est épuisé', 'Dites-le au gérant ou à la salle : ils le passent « Épuisé » dans La carte et les clients ne peuvent plus le commander. Si un stock est suivi, ce passage se fait tout seul à zéro.'],
    ['Une commande à annuler', 'Prévenez la salle : elle l\'annule avec un motif, et le client est informé.']
  ]],
  salle: ['Poste Salle', [
    ['Lire le plan', 'Chaque case est une table. Couleurs : libre, à confirmer (pointillés jaunes), en préparation, à servir, appel, en train de manger. Touchez une table pour voir ses commandes.'],
    ['« À confirmer »', 'Un client inconnu à la table commande : allez voir s\'il est bien là, puis touchez « Oui, confirmer ». Si personne n\'est à cette table, touchez « Non, refuser ».'],
    ['Servir', 'Quand « Servir la table N » apparaît, portez le plat puis touchez « Marquer servi ».'],
    ['Répondre à un appel', 'Le client a touché « Appeler un serveur » ou « Demander l\'addition ». Allez à sa table puis marquez l\'appel comme traité.'],
    ['Encaisser', 'Touchez la table, vérifiez le total, puis « Espèces », « Mobile Money » ou « Carte » une fois l\'argent reçu. Le client peut afficher et imprimer son reçu sur son téléphone.'],
    ['Annuler une commande', 'Bouton « Annuler » avec un motif (ex. plat épuisé). Le client est informé.']
  ]],
  gerant: ['Gérant', [
    ['Vue d\'ensemble', 'Les chiffres du jour et les commandes en direct. Vous pouvez aussi ouvrir la Cuisine et la Salle depuis le menu.'],
    ['La carte et les stocks', 'Ajoutez, modifiez ou masquez un plat. Renseignez un « Stock » pour qu\'il s\'épuise tout seul à zéro. Les changements sont visibles tout de suite chez les clients.'],
    ['Plan de salle', 'Ajoutez ou renommez des tables, regroupez-les par zone (Salle, Terrasse…). Imprimez ensuite les QR codes.'],
    ['QR codes et codes de table', 'Imprimez un QR par table avec son code à 4 chiffres. Renouvelez les codes si un code a fuité : il faudra réimprimer.'],
    ['Rapports et comptabilité', 'Choisissez une période : chiffre d\'affaires, comparaison avec la période précédente, plats vendus, activité par personne. « Écritures comptables » donne un fichier à remettre à votre comptable (comptes et TVA à valider avec lui).'],
    ['Horaires', 'Planning de la semaine par personne, avec le total d\'heures. Chaque employé voit son planning sur cette page.'],
    ['Sécurité', 'Activez la double authentification dans « Mon compte ». Consultez le journal des actions en cas de doute.']
  ]]
};
const DAYS = (d) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

export default function Help() {
  const s = getStaff();
  const [shifts, setShifts] = useState(null);
  const off = new Date().getTimezoneOffset() * 60000;
  const today = new Date(Date.now() - off).toISOString().slice(0, 10);
  const end = new Date(Date.now() + 14 * 86400000 - off).toISOString().slice(0, 10);
  useEffect(() => { api(`/shifts?from=${today}&to=${end}`, { auth: true }).then(setShifts).catch(() => setShifts([])); }, []); // eslint-disable-line
  const role = s?.user.role;
  const sections = role === 'gerant' || role === 'superadmin' ? ['salle', 'cuisine', 'gerant'] : [role];
  return (
    <StaffShell title="Aide et guides" subtitle="Tout ce qu'il faut savoir pour votre poste. Imprimez cette page pour la fiche du mur.">
      <section className="panel help" aria-labelledby="h-plan">
        <h2 id="h-plan" className="h">Mon planning (14 prochains jours)</h2>
        {shifts && !shifts.length && <p className="mute">Aucun horaire prévu. Le gérant les ajoute dans « Horaires du personnel ».</p>}
        {(shifts || []).map(x => <div key={x._id} className="row"><span className="grow" style={{ textTransform: 'capitalize' }}>{DAYS(x.date)}</span><b>{x.start}–{x.end}</b></div>)}
      </section>
      {sections.map(k => <section key={k} className="panel help" aria-labelledby={'h-' + k}>
        <h2 id={'h-' + k} className="h">{GUIDES[k][0]}</h2>
        <dl>{GUIDES[k][1].map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>
      </section>)}
      <section className="panel help" aria-labelledby="h-gen">
        <h2 id="h-gen" className="h">Bon à savoir</h2>
        <dl>
          <div><dt>Ma session s'est fermée</dt><dd>Reconnectez-vous : vos données sont conservées. La session dure 12 heures.</dd></div>
          <div><dt>Mot de passe oublié</dt><dd>Demandez au super admin de le réinitialiser. Après 5 erreurs, le compte est bloqué 15 minutes.</dd></div>
          <div><dt>Double authentification</dt><dd>« Mon compte » → « Activer la double authentification » : scannez le QR avec Google Authenticator ou Authy.</dd></div>
          <div><dt>L'écran ne se met pas à jour</dt><dd>Vérifiez le réseau Wi-Fi puis rechargez la page. En cas de panne, appelez le support (voir MAINTENANCE.md).</dd></div>
        </dl>
        <p className="mute"><Link to="/confidentialite">Politique de confidentialité</Link></p>
      </section>
    </StaffShell>
  );
}
