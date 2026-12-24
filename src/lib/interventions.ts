import { db, type Intervention } from './db'
import { decaler, jour } from './format'

/**
 * Clôture une intervention. Si elle vient d'un contrat de maintenance,
 * la prochaine maintenance est recalculée à partir de la date de l'intervention.
 */
export async function terminerIntervention(i: Intervention) {
  await db.transaction('rw', db.interventions, db.contrats, async () => {
    const date = i.date || jour()
    await db.interventions.update(i.id, { statut: 'Terminée', date })
    if (i.contratId === undefined) return
    const contrat = await db.contrats.get(i.contratId)
    if (contrat) await db.contrats.update(contrat.id, { prochaineDate: decaler(date, { mois: contrat.frequenceMois }) })
  })
}

/** Adresse du formulaire d'avis du site vitrine, à envoyer aux clients. */
export const lienAvis = () => `${location.origin}${location.pathname}#/avis`
