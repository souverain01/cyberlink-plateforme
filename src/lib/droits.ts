import { createContext, useContext } from 'react'

/**
 * Droits qu'un administrateur peut donner à un compte.
 * Ils sont vérifiés deux fois : dans l'application (boutons cachés)
 * et surtout par le serveur (public/api/noyau.php), qui refuse tout le reste.
 */
export const DROITS = [
  { id: 'vendre', label: 'Vendre (onglet Boutique) et imprimer les reçus' },
  { id: 'remise', label: 'Faire des remises sur une vente' },
  { id: 'annuler', label: 'Annuler une vente' },
  { id: 'prixAchat', label: "Voir les prix d'achat et les bénéfices" },
  { id: 'produits', label: 'Ajouter et modifier les produits, les prix et le stock' },
  { id: 'rapports', label: 'Voir le tableau de bord et les ventes de tous les vendeurs' },
  { id: 'depenses', label: 'Gérer les dépenses' },
  { id: 'clients', label: 'Espace clients : clients, projets, rendez-vous, devis, interventions, maintenance et avis' },
  { id: 'factures', label: 'Émettre les factures proforma et les factures définitives, enregistrer les paiements' },
  { id: 'personnel', label: 'Personnel, présences et salaires' },
  { id: 'vitrine', label: 'Modifier le site vitrine' },
  {
    id: 'technicien',
    label:
      "Espace technicien : ses travaux, les tâches disponibles, les maintenances à prévoir, son programme et le catalogue (sans prix d'achat)",
  },
] as const

export type Droit = (typeof DROITS)[number]['id'] | 'admin'

/** Ensembles de droits prêts à l'emploi, modifiables ensuite case par case. */
export const MODELES: Record<string, Droit[]> = {
  Vendeur: ['vendre'],
  'Chef de boutique': ['vendre', 'remise', 'annuler', 'produits', 'rapports'],
  'Secrétariat / technique': ['clients'],
  Comptable: ['rapports', 'prixAchat', 'depenses', 'personnel', 'factures'],
  Facturation: ['factures'],
  Technicien: ['technicien'],
}

export interface Profil {
  email: string
  nom: string
  role: 'admin' | 'membre'
  droits: Droit[]
  actif: boolean
  /** Fiche employé reliée au compte (id de « Employés et techniciens »). */
  employe?: number
}

/** Sans base en ligne, il n'y a pas de comptes : l'appareil a tous les droits. */
export const PROFIL_LOCAL: Profil = { email: '', nom: 'Administrateur', role: 'admin', droits: [], actif: true }

export const aLeDroit = (p: Profil | null | undefined, d: Droit) =>
  Boolean(p?.actif && (p.role === 'admin' || p.droits.includes(d)))

export const ProfilContexte = createContext<Profil>(PROFIL_LOCAL)

/** Profil du compte connecté et fonction pour tester un droit : `peut('remise')`. */
export function useDroits() {
  const profil = useContext(ProfilContexte)
  return { profil, peut: (d: Droit) => aLeDroit(profil, d) }
}
