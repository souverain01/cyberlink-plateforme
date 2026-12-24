import {
  db,
  type CompteRendu,
  type ConstatArrivee,
  type Evaluation,
  type Inscription,
  type Position,
  type StatutTache,
  type Tache,
} from './db'
import { dateFr, jour, maintenant } from './format'
import type { Alerte } from './alertes'
import { supabase } from './enLigne'
import { telCanonique } from './unicite'

/** Intervention vue par le technicien : avec le nom et le téléphone du client, sans les prix. */
export interface InterventionMembre {
  id: number
  titre: string
  type: string
  date: string
  heure: string
  statut: string
  adresse: string
  /** Compte rendu du technicien. */
  rapport?: string
  /** Fin signalée au client, en attente de sa validation. */
  finSignaleeLe?: string
  valideeLe?: string
  /** Problème signalé par le client : le travail reprend. */
  retourClient?: { le: string; message: string }
  /** Dernier envoi de l'équipe (relance l'alerte). */
  annonceLe?: string
  /** Venue du technicien confirmée par le client. */
  arriveeLe?: string
  /** Note du client sur le travail. */
  evaluation?: Evaluation
  /** Constat à l'arrivée et compte rendu signé par le client. */
  constat?: ConstatArrivee
  compteRendu?: CompteRendu
  client?: string
  telephoneClient?: string
  /** Adresse de la fiche client et localisation partagée par le client. */
  adresseClient?: string
  position?: Position
}

export interface RdvMembre {
  id: number
  objet: string
  date: string
  heure: string
  lieu: string
  statut: string
  client?: string
  telephoneClient?: string
  adresseClient?: string
  position?: Position
}

/** Ce que voit un membre de l'équipe dans son espace. */
export interface DonneesMembre {
  membre: { nom: string; poste: string; telephone: string }
  taches: Tache[]
  interventions: InterventionMembre[]
  rendezvous: RdvMembre[]
}

/** Réponse de la base : soit l'espace (compte validé), soit l'état de l'inscription. */
export type EtatMembre = { espace: DonneesMembre } | { inscription: Inscription | null }

const CACHE = 'espace-membre-cache'

/** Espace du compte connecté (en ligne). Gardé sur l'appareil pour être consulté hors connexion. */
export async function chargerMonEspace(): Promise<EtatMembre> {
  if (!navigator.onLine) {
    const c = localStorage.getItem(CACHE)
    if (c) return { espace: JSON.parse(c) as DonneesMembre }
  }
  const { data, error } = await supabase!.rpc('mon_espace')
  if (error) throw new Error(error.message)
  const d = data as (DonneesMembre & { inscription?: Inscription }) | null
  if (d?.membre) {
    localStorage.setItem(CACHE, JSON.stringify(d))
    return { espace: d }
  }
  localStorage.removeItem(CACHE)
  return { inscription: d?.inscription ?? null }
}

export const oublierEspaceMembre = () => localStorage.removeItem(CACHE)

/** Sans base en ligne : aperçu de l'espace d'un employé, avec les données de cet appareil. */
export async function espaceLocal(employeId: number): Promise<DonneesMembre | null> {
  const e = await db.employes.get(employeId)
  if (!e) return null
  const clients = await db.clients.toArray()
  const client = (id: number) => clients.find((c) => c.id === id)
  const interventions = await db.interventions.filter((i) => i.technicienIds.includes(employeId)).toArray()
  const rdvs = await db.rendezvous.filter((r) => r.technicienId === employeId).toArray()
  return {
    membre: { nom: e.nom, poste: e.poste, telephone: e.telephone },
    taches: await db.taches.where('employeId').equals(employeId).toArray(),
    interventions: interventions.map((i) => ({
      id: i.id,
      titre: i.titre,
      type: i.type,
      date: i.date,
      heure: i.heure,
      statut: i.statut,
      adresse: i.adresse,
      rapport: i.rapport,
      finSignaleeLe: i.finSignaleeLe,
      valideeLe: i.valideeLe,
      retourClient: i.retourClient,
      annonceLe: i.annonceLe,
      arriveeLe: i.arriveeLe,
      evaluation: i.evaluation,
      constat: i.constat,
      compteRendu: i.compteRendu,
      client: client(i.clientId)?.nom,
      telephoneClient: client(i.clientId)?.telephone,
      adresseClient: client(i.clientId)?.adresse,
      position: client(i.clientId)?.position,
    })),
    rendezvous: rdvs.map((r) => ({
      id: r.id,
      objet: r.objet,
      date: r.date,
      heure: r.heure,
      lieu: r.lieu,
      statut: r.statut,
      client: client(r.clientId)?.nom,
      telephoneClient: client(r.clientId)?.telephone,
      adresseClient: client(r.clientId)?.adresse,
      position: client(r.clientId)?.position,
    })),
  }
}

/** Le membre fait avancer sa tâche (statut et compte rendu). */
export async function majTache(id: number, statut: StatutTache, compteRendu: string): Promise<boolean> {
  if (!supabase) {
    await db.taches.update(id, { statut, compteRendu })
    return true
  }
  const { data, error } = await supabase.rpc('maj_tache', { ident: id, statut, compte_rendu: compteRendu })
  return !error && data === true
}

/** Le technicien commence ou termine son intervention (avec son compte rendu). */
export async function majIntervention(id: number, statut: 'En cours' | 'Terminée', rapport: string): Promise<boolean> {
  if (!supabase) {
    // Même règle que le serveur : « Terminée » signale la fin, le client la valide.
    await db.interventions.update(
      id,
      statut === 'Terminée'
        ? { statut: 'En cours', rapport, finSignaleeLe: maintenant(), retourClient: undefined }
        : { statut: 'En cours', rapport, finSignaleeLe: undefined },
    )
    return true
  }
  const { data, error } = await supabase.rpc('maj_intervention', { ident: id, statut, rapport })
  return !error && data === true
}

/** Nom de l'employé relié au compte (mode sans serveur). */
async function nomTechnicienLocal(id: number) {
  const i = await db.interventions.get(id)
  const e = i?.technicienIds.length ? await db.employes.get(i.technicienIds[0]) : undefined
  return { i, nom: e?.nom ?? '' }
}

/** À son arrivée, le technicien consigne l'état trouvé avant de commencer. */
export async function enregistrerConstat(
  id: number,
  etat: string,
  anomalies: string,
): Promise<true | { erreur: string }> {
  if (!supabase) {
    const { i, nom } = await nomTechnicienLocal(id)
    if (!i || ['Terminée', 'Annulée'].includes(i.statut)) return { erreur: 'Intervention close.' }
    await db.interventions.update(id, {
      statut: 'En cours',
      constat: { le: maintenant(), etat, anomalies, technicien: nom },
    })
    return true
  }
  const { error } = await supabase.rpc('constat_intervention', { ident: id, etat, anomalies })
  return error ? { erreur: error.message || 'Enregistrement refusé.' } : true
}

/** Compte rendu de fin signé par le client sur l'écran : l'intervention est close et validée. */
export async function envoyerCompteRendu(
  id: number,
  cr: Omit<CompteRendu, 'le' | 'technicien'>,
): Promise<true | { erreur: string }> {
  if (!supabase) {
    const { i, nom } = await nomTechnicienLocal(id)
    if (!i || ['Terminée', 'Annulée'].includes(i.statut)) return { erreur: 'Intervention close.' }
    if (!i.constat) return { erreur: 'Remplissez d’abord le constat d’arrivée.' }
    const le = maintenant()
    await db.interventions.update(id, {
      compteRendu: { ...cr, le, technicien: nom },
      rapport: cr.travaux,
      statut: 'Terminée',
      finSignaleeLe: le,
      valideeLe: le,
      retourClient: undefined,
    })
    return true
  }
  const { error } = await supabase.rpc('compte_rendu_intervention', { ident: id, ...cr })
  return error ? { erreur: error.message || 'Envoi refusé.' } : true
}

/** Envoie la demande d'inscription (compte déjà créé et connecté si la base en ligne est utilisée). */
export async function demanderInscription(i: {
  nom: string
  telephone: string
  poste: string
  email: string
}): Promise<true | { erreur: string }> {
  if (!supabase) {
    // Un numéro = un seul compte (le serveur applique la même règle).
    const tel = telCanonique(i.telephone)
    const email = i.email.toLowerCase()
    if (tel && (await db.inscriptions.toArray()).some((x) => x.email !== email && telCanonique(x.telephone) === tel))
      return { erreur: 'Ce numéro de téléphone est déjà utilisé par un autre compte. Indiquez votre propre numéro.' }
    await db.inscriptions.put({ ...i, email, date: maintenant(), statut: 'En attente' })
    return true
  }
  const { data, error } = await supabase.rpc('demander_inscription', {
    nom: i.nom,
    telephone: i.telephone,
    poste: i.poste,
    quand: maintenant(),
  })
  if (error) return { erreur: error.code ? error.message : 'Envoi impossible. Vérifiez votre connexion Internet.' }
  return data === true ? true : { erreur: 'Envoi impossible. Vérifiez vos informations.' }
}

/** Alertes de la cloche de l'espace membre : ce qui est confié au membre et pas encore fini. */
export function alertesMembre(d: DonneesMembre): Alerte[] {
  const aujourdhui = jour()
  const a: Alerte[] = []
  const ilYa7Jours = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10)
  for (const i of d.interventions) {
    if (i.retourClient && !i.finSignaleeLe && i.statut !== 'Terminée')
      a.push({
        id: `retour-${i.id}-${i.retourClient.le}`,
        genre: 'avis',
        titre: `Le client signale un problème : ${i.titre}`,
        detail: i.retourClient.message.slice(0, 90),
        quand: i.retourClient.le,
      })
    if (i.arriveeLe && i.arriveeLe >= ilYa7Jours && !['Terminée', 'Annulée'].includes(i.statut))
      a.push({
        id: `arrivee-${i.id}-${i.arriveeLe}`,
        genre: 'travail',
        titre: `Le client confirme votre arrivée : ${i.titre}`,
        detail: `${i.client ?? ''} · le ${dateFr(i.arriveeLe.slice(0, 10))} à ${i.arriveeLe.slice(11, 16)}`,
        quand: i.arriveeLe,
      })
    if (i.position && i.position.le >= ilYa7Jours && !['Terminée', 'Annulée'].includes(i.statut))
      a.push({
        id: `position-${i.id}-${i.position.le}`,
        genre: 'travail',
        titre: `Le client a partagé sa localisation : ${i.titre}`,
        detail: [i.client, i.position.repere].filter(Boolean).join(' · '),
        quand: i.position.le,
      })
    if (i.evaluation && i.evaluation.le >= ilYa7Jours)
      a.push({
        id: `evaluation-${i.id}`,
        genre: 'avis',
        titre: `Le client vous a noté ${i.evaluation.note}/5 : ${i.titre}`,
        detail: i.evaluation.commentaire ? `« ${i.evaluation.commentaire.slice(0, 80)} »` : (i.client ?? ''),
        quand: i.evaluation.le,
      })
    if (i.statut === 'Terminée' && i.valideeLe && i.valideeLe >= ilYa7Jours)
      a.push({
        id: `validee-${i.id}`,
        genre: 'devis',
        titre: `Fin validée par le client : ${i.titre}`,
        detail: i.client ?? '',
        quand: i.valideeLe,
      })
  }
  for (const i of d.interventions)
    if (!['Terminée', 'Annulée'].includes(i.statut) && !i.finSignaleeLe)
      a.push({
        id: `travail-${i.id}-${i.date || 'sans-date'}-${i.heure}-${i.annonceLe ?? ''}`,
        genre: 'travail',
        titre: `Intervention confiée : ${i.titre}`,
        detail: [i.client, i.date ? `le ${dateFr(i.date)}${i.heure ? ` à ${i.heure}` : ''}` : 'date à fixer']
          .filter(Boolean)
          .join(' · '),
        quand: i.date || aujourdhui,
      })
  for (const t of d.taches)
    if (t.statut === 'À faire' || t.statut === 'En cours')
      a.push({
        id: `tache-${t.id}-${t.annonceLe ?? ''}`,
        genre: 'travail',
        titre: `Tâche confiée : ${t.titre}`,
        detail: t.date ? `Pour le ${dateFr(t.date)}${t.heure ? ` à ${t.heure}` : ''}` : t.description.slice(0, 90),
        quand: t.date || aujourdhui,
      })
  for (const r of d.rendezvous)
    if (r.date >= aujourdhui && !['Effectué', 'Annulé'].includes(r.statut))
      a.push({
        id: `rdv-${r.id}-${r.date}`,
        genre: 'rdv',
        titre: `Rendez-vous : ${r.objet}`,
        detail: [r.client, `le ${dateFr(r.date)}${r.heure ? ` à ${r.heure}` : ''}`].filter(Boolean).join(' · '),
        quand: `${r.date}T${r.heure || '00:00'}`,
      })
  return a.sort((x, y) => x.quand.localeCompare(y.quand))
}
