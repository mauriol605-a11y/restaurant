import React from 'react';
import { Back } from '../components.jsx';
import { BRAND } from '../brand.js';

// Information sur les données personnelles. Texte à faire valider par le restaurant (et son conseil juridique).
export default function Privacy() {
  const days = 30;
  return (
    <div className="shell cream"><div className="phone cream"><div className="page" style={{ paddingTop: 20, gap: 14 }}>
      <div className="row"><Back to="/" label="Retour" /></div>
      <h1 className="h" style={{ margin: 0, fontSize: 30 }}>Vos informations</h1>
      <div className="card col" style={{ gap: 12, fontSize: 15, lineHeight: 1.5 }}>
        <div><b>Qui est responsable ?</b><br />{BRAND.name}, {BRAND.city}.</div>
        <div><b>Ce que nous recueillons</b><br />Votre prénom ou nom, votre numéro de téléphone et votre numéro de table, uniquement quand vous passez commande.</div>
        <div><b>Pourquoi</b><br />Préparer et servir votre commande à la bonne table, vous prévenir quand elle est prête, vous retrouver en cas de problème. Rien d'autre : pas de publicité, pas de revente.</div>
        <div><b>Qui y a accès</b><br />L'équipe du restaurant (cuisine, salle, gérant) et le prestataire qui héberge le site. Votre téléphone n'est jamais affiché publiquement.</div>
        <div><b>Combien de temps</b><br />Votre numéro de téléphone est effacé automatiquement {days} jours après votre commande. Le montant de la commande est conservé sans votre numéro, pour la comptabilité.</div>
        <div><b>Vos droits</b><br />Vous pouvez demander à voir, corriger ou effacer vos informations à tout moment en le demandant à un membre de l'équipe ou par téléphone au restaurant. Vous pouvez aussi quitter la table depuis « Mon espace » : vos informations sont alors effacées de votre téléphone.</div>
      </div>
      <div className="mute" style={{ fontSize: 12.5 }}>Dernière mise à jour : décembre 2026.</div>
    </div></div></div>
  );
}
