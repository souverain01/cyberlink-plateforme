import { dejaPaye, totalDevis, type Facture } from './db'
import type { StatutDemande, StatutDevis, StatutIntervention, StatutProjet, StatutRdv, Tache } from './db'
import { jour, decaler } from './format'

type Ton = 'neutre' | 'marque' | 'ok' | 'alerte' | 'danger'

export const tonDevis = (s: StatutDevis): Ton =>
  (({ Brouillon: 'neutre', Envoyé: 'marque', Accepté: 'ok', Refusé: 'danger' }) as const)[s]

export const tonIntervention = (s: StatutIntervention): Ton =>
  (
    ({
      'À planifier': 'alerte',
      Planifiée: 'marque',
      'En cours': 'marque',
      Terminée: 'ok',
      Annulée: 'neutre',
    }) as const
  )[s]

export const tonDemande = (s: StatutDemande): Ton =>
  (
    ({
      Reçue: 'alerte',
      'Prise en charge': 'marque',
      Planifiée: 'marque',
      'En cours': 'marque',
      Terminée: 'ok',
      Annulée: 'neutre',
    }) as const
  )[s]

/** État d'un rappel de maintenance par rapport à aujourd'hui. */
export function echeance(date: string): { ton: Ton; texte: string; aFaire: boolean } {
  const t = jour()
  if (date < t) return { ton: 'danger', texte: 'En retard', aFaire: true }
  if (date <= decaler(t, { jours: 7 })) return { ton: 'alerte', texte: 'Cette semaine', aFaire: true }
  if (date <= decaler(t, { jours: 30 })) return { ton: 'marque', texte: 'Ce mois-ci', aFaire: false }
  return { ton: 'neutre', texte: 'Plus tard', aFaire: false }
}

export const tonProjet = (s: StatutProjet): Ton =>
  (({ 'En étude': 'alerte', 'En cours': 'marque', 'En pause': 'neutre', Terminé: 'ok', Annulé: 'danger' }) as const)[s]

export const tonRdv = (s: StatutRdv): Ton =>
  (({ 'À confirmer': 'alerte', Confirmé: 'marque', Effectué: 'ok', Annulé: 'neutre' }) as const)[s]

/** Couleur d'une tâche : terminée, annulée, en retard, en cours ou à faire. */
export const tonTache = (t: Pick<Tache, 'statut' | 'date'>): Ton =>
  t.statut === 'Terminée'
    ? 'ok'
    : t.statut === 'Annulée'
      ? 'neutre'
      : t.date && t.date < jour()
        ? 'danger'
        : t.statut === 'En cours'
          ? 'marque'
          : 'alerte'

/** État affiché : brouillon, à payer, partiellement payée, payée, en retard ou annulée. */
export function etatFacture(f: Pick<Facture, 'statut' | 'paiements' | 'lignes' | 'remise' | 'echeance'>) {
  if (f.statut === 'Brouillon') return { texte: 'Brouillon', ton: 'neutre' as const }
  if (f.statut === 'Annulée') return { texte: 'Annulée', ton: 'danger' as const }
  const reste = totalDevis(f) - dejaPaye(f)
  if (reste <= 0) return { texte: 'Payée', ton: 'ok' as const }
  if (f.echeance && f.echeance < jour()) return { texte: 'En retard', ton: 'danger' as const }
  if (dejaPaye(f) > 0) return { texte: 'Partiellement payée', ton: 'alerte' as const }
  return { texte: 'À payer', ton: 'marque' as const }
}
