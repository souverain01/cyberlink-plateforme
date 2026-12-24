import { useSyncExternalStore } from 'react'
import { DEPUIS_EN_LIGNE, TABLES, db, surModificationLocale } from './db'
import { TABLE_EN_LIGNE, supabase, type LigneEnLigne } from './enLigne'

/**
 * Synchronisation hors connexion -> en ligne.
 *
 * 1. Toute modification locale est notée dans la table « aEnvoyer » (voir db.ts).
 * 2. Dès qu'Internet est disponible, ces modifications sont envoyées à la base en ligne.
 * 3. Puis on récupère ce que les autres appareils ont envoyé depuis la dernière fois.
 * En cas de modification du même enregistrement sur deux appareils, la dernière envoyée l'emporte.
 */

export type EtatSync = {
  etape: 'inactif' | 'local' | 'hors-ligne' | 'en-cours' | 'a-jour' | 'erreur'
  enAttente: number
  derniere?: Date
  message?: string
}

let etat: EtatSync = { etape: supabase ? 'inactif' : 'local', enAttente: 0 }
const abonnes = new Set<() => void>()
function changer(partiel: Partial<EtatSync>) {
  etat = { ...etat, ...partiel }
  abonnes.forEach((f) => f())
}

/** État de la synchronisation, pour l'afficher dans l'interface. */
export function useEtatSync(): EtatSync {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => void abonnes.delete(f)
    },
    () => etat,
  )
}

const TABLES_SYNC = new Set<string>(TABLES)
const PAQUET = 100
let curseurCle = ''
const lireCurseur = () => Number(localStorage.getItem(curseurCle) || 0)

async function compterEnAttente() {
  changer({ enAttente: await db.aEnvoyer.count() })
}

/** Envoie les modifications locales en attente. */
async function envoyer() {
  const entrees = await db.aEnvoyer.orderBy('ts').toArray()
  for (let i = 0; i < entrees.length; i += PAQUET) {
    const paquet = entrees.slice(i, i + PAQUET)
    const lignes = await Promise.all(
      paquet.map(async (e) => {
        const donnees = await db.table(e.tbl).get(JSON.parse(e.cle))
        return { tbl: e.tbl, cle: e.cle, donnees: donnees ?? null, supprime: !donnees }
      }),
    )
    const { error } = await supabase!.from(TABLE_EN_LIGNE).upsert(lignes)
    if (error) {
      // Sans code : problème de réseau, on réessaiera plus tard.
      if (!error.code) throw new Error(error.message)
      // Refus de la base en ligne (droit manquant…) : on isole les lignes refusées une par une.
      for (const l of lignes) {
        const r = await supabase!.from(TABLE_EN_LIGNE).upsert([l])
        if (!r.error) continue
        if (!r.error.code) throw new Error(r.error.message)
        refus.push(`${l.tbl} : ${r.error.message}`)
        await remettreVersionEnLigne(l.tbl, l.cle)
      }
    }
    // On retire de la file seulement ce qui n'a pas été remodifié pendant l'envoi.
    await db.transaction('rw', db.aEnvoyer, async () => {
      for (const e of paquet) {
        const actuelle = await db.aEnvoyer.get(e.id)
        if (actuelle?.ts === e.ts) await db.aEnvoyer.delete(e.id)
      }
    })
  }
}

/** Messages des dernières modifications refusées par la base en ligne. */
const refus: string[] = []

/** Annule sur l'appareil une modification refusée : on reprend la version en ligne (ou on efface). */
async function remettreVersionEnLigne(tbl: string, cle: string) {
  const { data } = await supabase!
    .from(TABLE_EN_LIGNE)
    .select('tbl, cle, donnees, supprime, seq')
    .eq('tbl', tbl)
    .eq('cle', cle)
    .maybeSingle()
  await db.aEnvoyer.delete(`${tbl}|${cle}`)
  await appliquer([(data as LigneEnLigne | null) ?? { tbl, cle, donnees: null, supprime: true, seq: 0 }])
}

/** Récupère les modifications faites sur les autres appareils. */
async function recevoir() {
  let curseur = lireCurseur()
  for (;;) {
    const { data, error } = await supabase!
      .from(TABLE_EN_LIGNE)
      .select('tbl, cle, donnees, supprime, seq')
      .gt('seq', curseur)
      .order('seq')
      .limit(PAQUET)
    if (error) throw new Error(error.message)
    const lignes = (data ?? []) as LigneEnLigne[]
    if (!lignes.length) break
    await appliquer(lignes)
    curseur = lignes[lignes.length - 1].seq
    localStorage.setItem(curseurCle, String(curseur))
    if (lignes.length < PAQUET) break
  }
}

async function appliquer(lignes: LigneEnLigne[]) {
  const tables = [...TABLES].map((t) => db.table(t))
  await db.transaction('rw', [...tables, db.aEnvoyer], async (tx) => {
    // Indique aux « hooks » de db.ts de ne pas renvoyer ces changements en ligne.
    ;(tx as unknown as Record<symbol, boolean>)[DEPUIS_EN_LIGNE] = true
    for (const l of lignes) {
      if (!TABLES_SYNC.has(l.tbl)) continue
      // Une modification locale pas encore envoyée est prioritaire : elle partira au prochain envoi.
      if (await db.aEnvoyer.get(`${l.tbl}|${l.cle}`)) continue
      if (l.supprime) await db.table(l.tbl).delete(JSON.parse(l.cle))
      else await db.table(l.tbl).put(l.donnees)
    }
  })
}

let enCours: Promise<void> | null = null
let relancer = false

/** Lance une synchronisation complète (sans effet si déjà en cours ou hors ligne). */
export function synchroniser(): Promise<void> {
  if (!supabase || !curseurCle) return Promise.resolve()
  if (enCours) {
    relancer = true
    return enCours
  }
  enCours = (async () => {
    if (!navigator.onLine) {
      await compterEnAttente()
      changer({ etape: 'hors-ligne' })
      return
    }
    changer({ etape: 'en-cours' })
    try {
      refus.length = 0
      await envoyer()
      await recevoir()
      changer({
        etape: refus.length ? 'erreur' : 'a-jour',
        derniere: new Date(),
        message: refus.length ? `Refusé par la base en ligne : ${refus.join(' ; ')}` : undefined,
      })
    } catch (e) {
      changer({
        etape: navigator.onLine ? 'erreur' : 'hors-ligne',
        message: e instanceof Error ? e.message : String(e),
      })
    }
    await compterEnAttente()
  })().finally(() => {
    enCours = null
    if (relancer) {
      relancer = false
      void synchroniser()
    }
  })
  return enCours
}

let minuterie: ReturnType<typeof setTimeout> | undefined

/**
 * Démarre la synchronisation automatique pour l'utilisateur connecté :
 * au démarrage, au retour d'Internet, après chaque modification et toutes les minutes.
 * Renvoie une fonction pour l'arrêter (à la déconnexion).
 */
export function demarrerSynchro(utilisateurId: string): () => void {
  curseurCle = `sync-curseur-${utilisateurId}`
  const bientot = () => {
    clearTimeout(minuterie)
    minuterie = setTimeout(() => void synchroniser(), 1500)
    void compterEnAttente()
  }
  const surReseau = () => void synchroniser()
  const surVisible = () => document.visibilityState === 'visible' && void synchroniser()
  const arret = surModificationLocale(bientot)
  addEventListener('online', surReseau)
  addEventListener('offline', surReseau)
  document.addEventListener('visibilitychange', surVisible)
  const intervalle = setInterval(() => void synchroniser(), 60_000)
  void synchroniser()
  return () => {
    arret()
    removeEventListener('online', surReseau)
    removeEventListener('offline', surReseau)
    document.removeEventListener('visibilitychange', surVisible)
    clearInterval(intervalle)
    clearTimeout(minuterie)
    curseurCle = ''
    changer({ etape: 'inactif' })
  }
}

/** Repart de zéro : tout renvoyer et tout récupérer (utile après une restauration de sauvegarde). */
export async function resynchroniserTout() {
  if (!curseurCle) return
  localStorage.removeItem(curseurCle)
  await db.transaction('rw', [db.aEnvoyer, ...TABLES.map((t) => db.table(t))], async () => {
    for (const t of TABLES) {
      const cles = await db.table(t).toCollection().primaryKeys()
      await db.aEnvoyer.bulkPut(
        cles.map((k) => ({ id: `${t}|${JSON.stringify(k)}`, tbl: t, cle: JSON.stringify(k), ts: Date.now() })),
      )
    }
  })
  await synchroniser()
}

/** Efface toutes les données de l'appareil (à la déconnexion). */
export async function viderAppareil() {
  await db.transaction('rw', [db.aEnvoyer, ...TABLES.map((t) => db.table(t))], async (tx) => {
    ;(tx as unknown as Record<symbol, boolean>)[DEPUIS_EN_LIGNE] = true
    await db.aEnvoyer.clear()
    for (const t of TABLES) await db.table(t).clear()
  })
  for (const k of Object.keys(localStorage)) if (k.startsWith('sync-curseur-')) localStorage.removeItem(k)
  changer({ enAttente: 0 })
}
