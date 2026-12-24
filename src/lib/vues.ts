import { useMemo, useSyncExternalStore } from 'react'

/**
 * Alertes déjà vues, par compte (« alertes-vues:<compte> » sur cet appareil).
 * Partagé entre la cloche et les pastilles rouges des onglets : voir une alerte
 * d'un côté la marque vue de l'autre.
 */
const EVENEMENT = 'alertes-vues'
const cleStockage = (cle: string) => `alertes-vues:${cle}`

export function lireVues(cle: string): Set<string> {
  try {
    const v = localStorage.getItem(cleStockage(cle))
    return new Set(v ? (JSON.parse(v) as string[]) : [])
  } catch {
    return new Set()
  }
}

/**
 * Ajoute des alertes aux vues. `actuelles` : alertes encore présentes ; les autres sont oubliées
 * pour que la liste ne grossisse pas (une situation qui revient redevient « nouvelle »).
 */
export function marquerVues(cle: string, ids: string[], actuelles?: string[]) {
  const avant = lireVues(cle)
  if (ids.every((id) => avant.has(id)) && !actuelles) return
  const garder = actuelles ? new Set(actuelles) : null
  const v = [...new Set([...avant, ...ids])].filter((id) => !garder || garder.has(id))
  localStorage.setItem(cleStockage(cle), JSON.stringify(v))
  dispatchEvent(new Event(EVENEMENT))
}

const abonner = (maj: () => void) => {
  addEventListener(EVENEMENT, maj)
  addEventListener('storage', maj) // autre onglet du navigateur
  return () => {
    removeEventListener(EVENEMENT, maj)
    removeEventListener('storage', maj)
  }
}

/** Alertes vues pour ce compte, mises à jour dès qu'elles changent (cloche ou onglet). */
export function useVues(cle: string): Set<string> {
  const brut = useSyncExternalStore(abonner, () => localStorage.getItem(cleStockage(cle)))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => lireVues(cle), [cle, brut])
}

/**
 * Alertes déjà comptées par les compteurs « à faire » des onglets (demandes non traitées,
 * échéances, avis, rendez-vous du jour, inscriptions) : on ne les compte pas deux fois.
 */
const DEJA_COMPTEES = [/^demande-\d+$/, /^maintenance-/, /^avis-/, /^rdv-/, /^inscription-/]
export const dejaComptee = (id: string) => DEJA_COMPTEES.some((r) => r.test(id))

/** Alertes « à traiter » : comptées tant que la situation n'est pas réglée, même déjà vues. */
const A_TRAITER = [/^sans-technicien-/, /^retour-/, /^contrat-demande-/, /^stock-/]
export const aTraiter = (id: string) => A_TRAITER.some((r) => r.test(id))
