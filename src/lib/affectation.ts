import type { Employe, Intervention } from './db'

/** Employé dont le poste indique un technicien (« Technicien », « Technicienne réseau »…). */
export const estTechnicien = (e: Employe) => /techni/i.test(e.poste ?? '')

const EN_COURS: Intervention['statut'][] = ['À planifier', 'Planifiée', 'En cours']

/**
 * Technicien à qui confier une nouvelle intervention : celui qui a le moins d'interventions
 * en cours, à égalité l'ordre alphabétique. Même calcul que le serveur (api/index.php, technicien_auto).
 */
export function choisirTechnicien(employes: Employe[], interventions: Intervention[]): Employe | undefined {
  const charge = new Map<number, number>()
  for (const i of interventions)
    if (EN_COURS.includes(i.statut)) for (const id of i.technicienIds) charge.set(id, (charge.get(id) ?? 0) + 1)
  return employes
    .filter(estTechnicien)
    .sort((a, b) => (charge.get(a.id) ?? 0) - (charge.get(b.id) ?? 0) || a.nom.localeCompare(b.nom, 'fr'))[0]
}
