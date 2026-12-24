import {
  db,
  nouvelId,
  statutDemande,
  type Client,
  type ContratMaintenance,
  type Demande,
  type Devis,
  type Employe,
  type Evaluation,
  type Intervention,
  type Position,
  type StatutDemande,
  type Projet,
  type RendezVous,
  type TypeDemandeClient,
} from './db'
import { jour, maintenant } from './format'
import { supabase } from './enLigne'
import { choisirTechnicien } from './affectation'
import { doublonClient } from './unicite'
import type { Alerte } from './alertes'

/** Personne de l'équipe qui s'occupe du client : nom, prénom, contact et qualité (jamais le salaire). */
export interface Intervenant {
  nom: string
  prenom: string
  telephone: string
  poste: string
}

/** Une demande du client et son avancement. */
export interface DemandeEspace {
  id: number
  type: Demande['type']
  date: string
  message: string
  dateSouhaitee?: string
  statut: StatutDemande
  datePrevue?: string
  reponse?: string
  intervenants: Intervenant[]
  interventionId?: number | null
  debutLe?: string
  finLe?: string
  evaluation?: Evaluation
}

/** Ce que le client voit dans son espace (jamais les notes internes de l'équipe). */
export interface DonneesEspaceClient {
  client: Pick<Client, 'nom' | 'telephone' | 'email' | 'adresse' | 'position'>
  demandes: DemandeEspace[]
  projets: Omit<Projet, 'note'>[]
  rendezvous: Omit<RendezVous, 'note'>[]
  /** Devis envoyés, avec le technicien affecté une fois accepté. */
  devis: (Devis & { intervenants?: Intervenant[]; travail?: Intervention['statut'] | 'À valider' | null })[]
  contrats: Omit<ContratMaintenance, 'note'>[]
  interventions: (Pick<
    Intervention,
    | 'id'
    | 'titre'
    | 'type'
    | 'date'
    | 'heure'
    | 'statut'
    | 'rapport'
    | 'finSignaleeLe'
    | 'valideeLe'
    | 'annonceLe'
    | 'arriveeLe'
    | 'evaluation'
  > & {
    intervenants: Intervenant[]
  })[]
}

/** Fiche montrée au client (les anciennes fiches n'ont qu'un nom complet). */
export const intervenant = (e: Employe): Intervenant => ({
  nom: e.nomFamille ?? (e.prenom ? '' : e.nom),
  prenom: e.prenom ?? '',
  telephone: e.telephone,
  poste: e.poste,
})

/** Avancement repris de l'intervention liée (c'est elle qui reflète le travail réel). */
const DEPUIS_INTERVENTION: Record<Intervention['statut'], StatutDemande> = {
  'À planifier': 'Prise en charge',
  Planifiée: 'Planifiée',
  'En cours': 'En cours',
  Terminée: 'Terminée',
  Annulée: 'Annulée',
}

/** Demande telle que le client la voit (même calcul que la base en ligne, api/index.php). */
export function demandePourClient(d: Demande, employes: Employe[], interventions: Intervention[]): DemandeEspace {
  const inter = d.interventionId ? interventions.find((i) => i.id === d.interventionId) : undefined
  const ids = [...new Set([d.employeId, ...(inter?.technicienIds ?? [])].filter((x): x is number => x != null))]
  return {
    id: d.id,
    type: d.type,
    date: d.date,
    message: d.message,
    dateSouhaitee: d.dateSouhaitee,
    statut: inter && d.statut !== 'Annulée' ? DEPUIS_INTERVENTION[inter.statut] : statutDemande(d),
    datePrevue: d.datePrevue || inter?.date || undefined,
    reponse: d.reponse,
    intervenants: ids.flatMap((id) => {
      const e = employes.find((x) => x.id === id)
      return e ? [intervenant(e)] : []
    }),
    interventionId: inter ? inter.id : null,
    debutLe: inter?.arriveeLe ?? d.debutLe,
    finLe: inter?.valideeLe ?? d.finLe,
    evaluation: inter?.evaluation ?? d.evaluation,
  }
}

/** Le client peut confirmer le début / la fin des travaux de sa demande. */
export const demandeASuivre = (d: DemandeEspace) =>
  d.intervenants.length > 0 && ['Prise en charge', 'Planifiée', 'En cours'].includes(d.statut)

/** Demande terminée que le client peut encore évaluer. */
export const demandeAEvaluer = (d: DemandeEspace) =>
  d.statut === 'Terminée' && d.intervenants.length > 0 && !d.evaluation

/** Depuis « Mes demandes » : le client confirme le début (« en_cours ») ou la fin (« termine ») des travaux. */
export async function suiviDemande(
  code: string,
  demandeId: number,
  etape: 'en_cours' | 'termine',
): Promise<Resultat<true>> {
  const c = normaliserCode(code)
  if (supabase) {
    const { error } = await supabase.rpc('suivi_demande', { code: c, ident: demandeId, etape })
    return error ? { erreur: messageErreur(error) } : true
  }
  const client = (await db.clients.toArray()).find((x) => x.codeAcces && normaliserCode(x.codeAcces) === c)
  const d = await db.demandes.get(demandeId)
  if (!client || !d || d.clientId !== client.id) return { erreur: 'Demande introuvable.' }
  const inter = d.interventionId ? await db.interventions.get(d.interventionId) : undefined
  const vue = demandePourClient(d, await db.employes.toArray(), inter ? [inter] : [])
  if (!demandeASuivre(vue)) return { erreur: 'Cette demande ne peut pas être modifiée.' }
  if (etape === 'en_cours' && vue.statut === 'En cours') return { erreur: 'Le début des travaux est déjà confirmé.' }
  const quand = maintenant()
  const statut = etape === 'en_cours' ? ('En cours' as const) : ('Terminée' as const)
  if (inter)
    await db.interventions.update(inter.id, {
      arriveeLe: inter.arriveeLe ?? quand,
      statut,
      ...(etape === 'termine' ? { valideeLe: quand, retourClient: undefined } : {}),
    })
  await db.demandes.update(demandeId, {
    debutLe: d.debutLe ?? quand,
    statut,
    traitee: true,
    ...(etape === 'termine' ? { finLe: quand } : {}),
  })
  return true
}

/** Le client note la personne qui a traité sa demande. */
export async function evaluerDemande(
  code: string,
  demandeId: number,
  note: number,
  commentaire: string,
): Promise<Resultat<true>> {
  const c = normaliserCode(code)
  if (supabase) {
    const { error } = await supabase.rpc('evaluer_demande', { code: c, ident: demandeId, note, commentaire })
    return error ? { erreur: messageErreur(error) } : true
  }
  const client = (await db.clients.toArray()).find((x) => x.codeAcces && normaliserCode(x.codeAcces) === c)
  const d = await db.demandes.get(demandeId)
  if (!client || !d || d.clientId !== client.id) return { erreur: 'Demande introuvable.' }
  const inter = d.interventionId ? await db.interventions.get(d.interventionId) : undefined
  const vue = demandePourClient(d, await db.employes.toArray(), inter ? [inter] : [])
  if (vue.statut !== 'Terminée') return { erreur: 'Vous pourrez évaluer une fois le travail terminé.' }
  if (vue.evaluation) return { erreur: 'Vous avez déjà donné votre avis. Merci !' }
  const evaluation = { note, commentaire, le: maintenant() }
  if (inter) await db.interventions.update(inter.id, { evaluation })
  else await db.demandes.update(demandeId, { evaluation })
  return true
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // sans 0/O ni 1/I, pour éviter les confusions

/** Nouveau code d'accès : 10 caractères tirés au hasard (impossible à deviner). */
export function nouveauCode(): string {
  const octets = crypto.getRandomValues(new Uint8Array(10))
  return Array.from(octets, (o) => ALPHABET[o % ALPHABET.length]).join('')
}

/** « abcde-fghij » ou « ABCDE FGHIJ » -> « ABCDEFGHIJ ». */
export const normaliserCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '')

/** Affichage lisible : « ABCDE-FGHIJ ». */
export const codeLisible = (code: string) => normaliserCode(code).replace(/^(.{5})(.+)$/, '$1-$2')

/** Lien direct vers l'espace d'un client (à lui envoyer sur WhatsApp). */
export const lienEspace = (code: string) => `${location.origin}${location.pathname}#/espace/${normaliserCode(code)}`

const sansNote = <T extends { note?: string }>({ note: _note, ...reste }: T) => reste

/** Sans base en ligne : les données sont celles de cet appareil (aperçu chez le gérant). */
async function depuisAppareil(code: string): Promise<DonneesEspaceClient | null> {
  const c = (await db.clients.toArray()).find((x) => x.codeAcces && normaliserCode(x.codeAcces) === code)
  if (!c) return null
  const [projets, rendezvous, devis, contrats, interventions, employes, demandes] = await Promise.all([
    db.projets.where('clientId').equals(c.id).toArray(),
    db.rendezvous.where('clientId').equals(c.id).toArray(),
    db.devis.where('clientId').equals(c.id).toArray(),
    db.contrats.where('clientId').equals(c.id).toArray(),
    db.interventions.where('clientId').equals(c.id).toArray(),
    db.employes.toArray(),
    db.demandes.filter((d) => d.clientId === c.id && d.type !== 'avis').toArray(),
  ])
  const equipe = (ids: number[]) =>
    ids.flatMap((id) => {
      const e = employes.find((x) => x.id === id)
      return e ? [intervenant(e)] : []
    })
  return {
    client: { nom: c.nom, telephone: c.telephone, email: c.email, adresse: c.adresse },
    demandes: demandes.map((d) => demandePourClient(d, employes, interventions)),
    projets: projets.map(sansNote),
    rendezvous: rendezvous.map(sansNote),
    devis: devis
      .filter((d) => d.statut !== 'Brouillon')
      .map((d) => {
        const inter = interventions.find((i) => i.devisId === d.id)
        const aValider = inter?.finSignaleeLe && !['Terminée', 'Annulée'].includes(inter.statut)
        return {
          ...d,
          intervenants: equipe(inter?.technicienIds ?? []),
          travail: aValider ? ('À valider' as const) : (inter?.statut ?? null),
        }
      }),
    contrats: contrats.map(sansNote),
    interventions: interventions.map(
      ({
        id,
        titre,
        type,
        date,
        heure,
        statut,
        rapport,
        technicienIds,
        finSignaleeLe,
        valideeLe,
        annonceLe,
        arriveeLe,
        evaluation,
      }) => ({
        id,
        titre,
        type,
        date,
        heure,
        statut,
        rapport,
        finSignaleeLe,
        valideeLe,
        annonceLe,
        arriveeLe,
        evaluation,
        intervenants: equipe(technicienIds),
      }),
    ),
  }
}

/**
 * Données de l'espace client pour ce code, ou null si le code n'existe pas (ou plus).
 * Lève une erreur si la base en ligne est injoignable.
 */
export async function chargerEspace(code: string): Promise<DonneesEspaceClient | null> {
  const c = normaliserCode(code)
  if (c.length < 10) return null
  if (!supabase) return depuisAppareil(c)
  const { data, error } = await supabase.rpc('espace_client', { code: c })
  if (error) throw new Error(error.message)
  const d = data as DonneesEspaceClient | null
  return d ? { ...d, demandes: d.demandes ?? [] } : null
}

export interface NouveauClient {
  prenom: string
  nom: string
  telephone: string
  email: string
  adresse: string
  /** Mot de passe choisi : avec l'e-mail, il ouvre l'espace depuis n'importe quel appareil. */
  motDePasse?: string
  /** Code de vérification reçu par e-mail (6 chiffres). */
  otp?: string
}

/** Connexion du client avec son e-mail et son mot de passe : renvoie le code de son espace. */
export async function connecterClient(
  email: string,
  motDePasse: string,
): Promise<{ code: string } | { erreur: string }> {
  if (!supabase) return { erreur: 'La base en ligne n’est pas configurée.' }
  if (!navigator.onLine) return { erreur: 'La connexion demande Internet.' }
  const { data, error } = await supabase.rpc('connexion_client', { email, motDePasse })
  if (error) return { erreur: error.code ? error.message : 'Impossible de joindre le serveur. Réessayez.' }
  return data as { code: string }
}

/** Mot de passe oublié (ou premier mot de passe) : code OTP reçu par e-mail + nouveau mot de passe. */
export async function motDePasseClient(
  email: string,
  otp: string,
  motDePasse: string,
): Promise<{ code: string } | { erreur: string }> {
  if (!supabase) return { erreur: 'La base en ligne n’est pas configurée.' }
  const { data, error } = await supabase.rpc('mdp_client', { email, otp, motDePasse })
  if (error) return { erreur: error.code ? error.message : 'Impossible de joindre le serveur. Réessayez.' }
  return data as { code: string }
}

/**
 * Le client crée lui-même son espace : une fiche client est ouverte et son code personnel lui est donné.
 * Renvoie le code, ou un message d'erreur.
 */
export async function inscrireClient(
  i: NouveauClient,
): Promise<{ code: string; existant?: boolean } | { erreur: string }> {
  if (!supabase) {
    // Une adresse e-mail et un numéro = un seul espace (le serveur applique la même règle).
    const doublon = await doublonClient(i.email, i.telephone)
    if (doublon) return { erreur: 'Cette adresse e-mail ou ce numéro de téléphone a déjà un espace client.' }
    const code = nouveauCode()
    await db.clients.add({
      nom: `${i.prenom} ${i.nom}`.trim(),
      telephone: i.telephone,
      email: i.email,
      adresse: i.adresse,
      note: 'Inscrit depuis l’espace clients',
      creeLe: jour(),
      codeAcces: code,
    })
    return { code }
  }
  const { data, error } = await supabase.rpc('inscription_client', { ...i })
  if (error) return { erreur: error.code ? error.message : 'Impossible de joindre le serveur. Réessayez.' }
  const r = data as { code?: string; existant?: boolean } | null
  return r?.code
    ? { code: r.code, existant: r.existant }
    : { erreur: 'Inscription impossible. Vérifiez vos informations.' }
}

export interface NouvelleDemande {
  type: TypeDemandeClient
  message: string
  dateSouhaitee: string
  /** Localisation jointe à la demande (celle enregistrée dans l'espace ou prise à l'instant). */
  position?: Position
  /** Lieu d'intervention. */
  pays?: string
  ville?: string
  quartier?: string
  typeEspace?: string
}

/** Demande envoyée par un client identifié : elle arrive dans « Demandes » liée à sa fiche. */
export async function envoyerDemandeClient(code: string, d: NouvelleDemande): Promise<boolean> {
  const c = normaliserCode(code)
  if (!supabase) {
    const client = (await db.clients.toArray()).find((x) => x.codeAcces && normaliserCode(x.codeAcces) === c)
    if (!client) return false
    const demande: Demande = {
      id: nouvelId(),
      date: maintenant(),
      traitee: false,
      type: d.type,
      nom: client.nom,
      telephone: client.telephone,
      email: client.email,
      message: d.message,
      dateSouhaitee: d.dateSouhaitee || undefined,
      clientId: client.id,
      position: d.position,
      pays: d.pays,
      ville: d.ville,
      quartier: d.quartier,
      typeEspace: d.typeEspace,
    }
    await db.demandes.add(demande)
    const adresse = [d.quartier, d.ville].filter(Boolean).join(', ')
    if (d.position || (adresse && !client.adresse))
      await db.clients.update(client.id, {
        ...(d.position ? { position: d.position } : {}),
        ...(adresse && !client.adresse ? { adresse } : {}),
      })
    return true
  }
  const { data, error } = await supabase.rpc('demande_client', {
    code: c,
    type_demande: d.type,
    message: d.message,
    date_souhaitee: d.dateSouhaitee,
    ident: nouvelId(),
    quand: maintenant(),
    ...(d.position ? { position: d.position } : {}),
    pays: d.pays ?? '',
    ville: d.ville ?? '',
    quartier: d.quartier ?? '',
    type_espace: d.typeEspace ?? '',
  })
  return !error && data === true
}

/** Le client enregistre sa localisation (GPS) : le technicien affecté et l'équipe la reçoivent. */
export async function envoyerPosition(code: string, p: Omit<Position, 'le'>): Promise<string | null> {
  const c = normaliserCode(code)
  if (!supabase) {
    const client = (await db.clients.toArray()).find((x) => x.codeAcces && normaliserCode(x.codeAcces) === c)
    if (!client) return 'Espace introuvable.'
    await db.clients.update(client.id, { position: { ...p, le: new Date().toISOString() } })
    return null
  }
  if (!navigator.onLine) return 'Envoyer votre localisation demande Internet.'
  const { error } = await supabase.rpc('position_client', { code: c, position: p })
  return error ? (error.code ? error.message : 'Impossible de joindre le serveur. Réessayez.') : null
}

type Resultat<T> = T | { erreur: string }

/**
 * Le client accepte ou refuse un devis. Accepté : l'intervention est créée et confiée
 * aussitôt à un technicien, dont la fiche est renvoyée.
 */
export async function repondreDevis(
  code: string,
  devisId: number,
  decision: 'Accepté' | 'Refusé',
  message = '',
): Promise<Resultat<{ intervenants: Intervenant[] }>> {
  const c = normaliserCode(code)
  if (supabase) {
    const { data, error } = await supabase.rpc('repondre_devis', { code: c, devis: devisId, decision, message })
    if (error) return { erreur: messageErreur(error) }
    return { intervenants: (data as { intervenants: Intervenant[] }).intervenants }
  }
  // Sans base en ligne : même traitement sur cet appareil.
  const client = (await db.clients.toArray()).find((x) => x.codeAcces && normaliserCode(x.codeAcces) === c)
  const d = await db.devis.get(devisId)
  if (!client || !d || d.clientId !== client.id) return { erreur: 'Devis introuvable.' }
  if (d.statut !== 'Envoyé') return { erreur: 'Ce devis a déjà reçu une réponse.' }
  await db.devis.update(devisId, {
    statut: decision,
    reponseClient: { decision, le: maintenant(), ...(message ? { message } : {}) },
  })
  if (decision === 'Refusé') return { intervenants: [] }
  const [employes, interventions] = await Promise.all([db.employes.toArray(), db.interventions.toArray()])
  let ids = interventions.find((i) => i.devisId === devisId)?.technicienIds
  if (!ids) {
    const tech = choisirTechnicien(employes, interventions)
    ids = tech ? [tech.id] : []
    await db.interventions.add({
      clientId: client.id,
      titre: d.objet || `Devis ${d.numero}`,
      type: 'Installation',
      date: '',
      heure: '',
      technicienIds: ids,
      statut: 'En cours',
      adresse: client.adresse ?? '',
      rapport: '',
      devisId,
    } as Omit<Intervention, 'id'> as Intervention)
  }
  return {
    intervenants: ids.flatMap((id) => {
      const e = employes.find((x) => x.id === id)
      return e ? [intervenant(e)] : []
    }),
  }
}

const messageErreur = (e: { message: string; code?: string }) =>
  e.code ? e.message : 'Impossible de joindre le serveur. Vérifiez votre connexion.'

/**
 * Code perdu, étape 1 : un code à 6 chiffres est envoyé par SMS (téléphone) ou par e-mail.
 * Renvoie le canal utilisé et le contact masqué (ex. « •• •• •• 56 »).
 */
export async function demanderCodeVerification(
  contact: string,
): Promise<Resultat<{ canal: 'sms' | 'email'; masque: string }>> {
  if (!supabase) return { erreur: 'Contactez-nous sur WhatsApp : nous vous renverrons votre code.' }
  const { data, error } = await supabase.rpc('code_perdu', { contact })
  return error ? { erreur: messageErreur(error) } : (data as { canal: 'sms' | 'email'; masque: string })
}

/** Code perdu, étape 2 : le bon code à 6 chiffres donne un nouveau code d'accès (l'ancien ne marche plus). */
export async function verifierCodeVerification(
  contact: string,
  code: string,
): Promise<Resultat<{ espaces: { nom: string; code: string }[] }>> {
  if (!supabase) return { erreur: 'Contactez-nous sur WhatsApp : nous vous renverrons votre code.' }
  const { data, error } = await supabase.rpc('verifier_code', { contact, code })
  return error ? { erreur: messageErreur(error) } : (data as { espaces: { nom: string; code: string }[] })
}

/**
 * Le client valide la fin des travaux signalée par le technicien, ou signale un problème
 * (l'intervention revient alors au technicien avec son message).
 */
export async function validerFinTravaux(
  code: string,
  interventionId: number,
  decision: 'valider' | 'probleme',
  message = '',
): Promise<Resultat<true>> {
  const c = normaliserCode(code)
  if (supabase) {
    const { error } = await supabase.rpc('valider_fin', { code: c, ident: interventionId, decision, message })
    return error ? { erreur: messageErreur(error) } : true
  }
  const client = (await db.clients.toArray()).find((x) => x.codeAcces && normaliserCode(x.codeAcces) === c)
  const i = await db.interventions.get(interventionId)
  if (!client || !i || i.clientId !== client.id) return { erreur: 'Intervention introuvable.' }
  if (!i.finSignaleeLe || ['Terminée', 'Annulée'].includes(i.statut)) return { erreur: 'Rien à valider.' }
  if (decision === 'valider')
    await db.interventions.update(interventionId, {
      statut: 'Terminée',
      valideeLe: maintenant(),
      retourClient: undefined,
    })
  else
    await db.interventions.update(interventionId, {
      finSignaleeLe: undefined,
      retourClient: { le: maintenant(), message },
    })
  return true
}

type InterventionClient = DonneesEspaceClient['interventions'][number]

/**
 * Intervention dont le client suit le travail (boutons « En cours » / « Terminé ») :
 * un technicien est affecté, le jour prévu est arrivé (ou le travail a commencé) et rien n'est clos.
 */
export function suiviAFaire(i: InterventionClient, aujourdhui = jour()): boolean {
  if (!i.intervenants.length || i.finSignaleeLe || ['Terminée', 'Annulée'].includes(i.statut)) return false
  if (i.arriveeLe) return true
  return i.date ? i.date <= aujourdhui : i.statut === 'En cours'
}

/** Fin signalée par le technicien, en attente de la validation du client. */
export const finAValider = (i: InterventionClient) =>
  Boolean(i.finSignaleeLe) && !['Terminée', 'Annulée'].includes(i.statut)

/** Intervention terminée que le client n'a pas encore évaluée (pendant 30 jours). */
export function evaluationAFaire(i: InterventionClient): boolean {
  const ilYa30Jours = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10)
  return i.statut === 'Terminée' && !i.evaluation && i.intervenants.length > 0 && (i.valideeLe ?? '') >= ilYa30Jours
}

async function interventionDuClient(code: string, id: number) {
  const c = normaliserCode(code)
  const client = (await db.clients.toArray()).find((x) => x.codeAcces && normaliserCode(x.codeAcces) === c)
  const i = await db.interventions.get(id)
  return client && i && i.clientId === client.id ? i : undefined
}

/** Le client indique que le technicien travaille (« en_cours ») ou que le travail est fini (« termine »). */
export async function suiviTravaux(
  code: string,
  interventionId: number,
  etape: 'en_cours' | 'termine',
): Promise<Resultat<true>> {
  if (supabase) {
    const { error } = await supabase.rpc('suivi_travaux', { code: normaliserCode(code), ident: interventionId, etape })
    return error ? { erreur: messageErreur(error) } : true
  }
  const i = await interventionDuClient(code, interventionId)
  if (!i) return { erreur: 'Intervention introuvable.' }
  if (!i.technicienIds.length || ['Terminée', 'Annulée'].includes(i.statut))
    return { erreur: 'Aucun technicien attendu pour cette intervention.' }
  const quand = maintenant()
  if (etape === 'en_cours') {
    if (i.arriveeLe) return { erreur: 'Le travail est déjà indiqué en cours.' }
    await db.interventions.update(interventionId, { arriveeLe: quand, statut: 'En cours' })
  } else
    await db.interventions.update(interventionId, {
      arriveeLe: i.arriveeLe ?? quand,
      statut: 'Terminée',
      valideeLe: quand,
      retourClient: undefined,
    })
  return true
}

/** Le client note le technicien (1 à 5 étoiles) une fois le travail terminé. */
export async function evaluerTechnicien(
  code: string,
  interventionId: number,
  note: number,
  commentaire: string,
): Promise<Resultat<true>> {
  if (supabase) {
    const { error } = await supabase.rpc('evaluer_technicien', {
      code: normaliserCode(code),
      ident: interventionId,
      note,
      commentaire,
    })
    return error ? { erreur: messageErreur(error) } : true
  }
  const i = await interventionDuClient(code, interventionId)
  if (!i) return { erreur: 'Intervention introuvable.' }
  if (i.statut !== 'Terminée') return { erreur: 'Vous pourrez évaluer le technicien une fois le travail terminé.' }
  if (i.evaluation) return { erreur: 'Vous avez déjà évalué cette intervention. Merci !' }
  await db.interventions.update(interventionId, { evaluation: { note, commentaire, le: maintenant() } })
  return true
}

/** Ce que le client remplit pour demander un contrat de maintenance. */
export interface DemandeContrat {
  equipement: string
  equipements: string
  frequenceMois: number
  adresseSite: string
  representant: string
  qualiteRepresentant: string
  ifuClient: string
  rccmClient: string
  message: string
}

/** Le client demande l'établissement d'un contrat de maintenance (vérifié puis validé par l'équipe). */
export async function demanderContrat(code: string, f: DemandeContrat): Promise<Resultat<true>> {
  const c = normaliserCode(code)
  if (supabase) {
    const { error } = await supabase.rpc('demander_contrat', { code: c, ...f })
    return error ? { erreur: messageErreur(error) } : true
  }
  const client = (await db.clients.toArray()).find((x) => x.codeAcces && normaliserCode(x.codeAcces) === c)
  if (!client) return { erreur: 'Espace introuvable.' }
  const { message, ...champs } = f
  await db.contrats.add({
    ...champs,
    clientId: client.id,
    prochaineDate: jour(),
    actif: false,
    note: '',
    etat: 'Demandé',
    demandeLe: maintenant(),
    messageClient: message,
  } as ContratMaintenance)
  return true
}

/** Le client signe son contrat dans son espace (après la signature du Prestataire). */
export async function signerContrat(
  code: string,
  contratId: number,
  s: { nom: string; qualite: string; image: string; lu: boolean },
): Promise<Resultat<true>> {
  const c = normaliserCode(code)
  if (supabase) {
    const { error } = await supabase.rpc('signer_contrat', { code: c, ident: contratId, ...s })
    return error ? { erreur: messageErreur(error) } : true
  }
  const client = (await db.clients.toArray()).find((x) => x.codeAcces && normaliserCode(x.codeAcces) === c)
  const k = await db.contrats.get(contratId)
  if (!client || !k || k.clientId !== client.id) return { erreur: 'Contrat introuvable.' }
  if (k.etat === 'Signé') return { erreur: 'Ce contrat est déjà signé.' }
  if (k.etat !== 'Validé' || !k.signatureAdmin) return { erreur: 'Ce contrat n’est pas encore prêt à être signé.' }
  await db.contrats.update(contratId, {
    etat: 'Signé',
    signatureClient: { nom: s.nom, qualite: s.qualite || undefined, image: s.image, le: maintenant() },
  })
  return true
}

const nomComplet = (p: Intervenant) => [p.prenom, p.nom].filter(Boolean).join(' ')

/** Alertes de la cloche de l'espace client. */
export function alertesClient(d: DonneesEspaceClient): Alerte[] {
  const a: Alerte[] = []
  const aujourdhui = jour()
  for (const i of d.interventions) {
    if (i.statut === 'Annulée') continue
    if (i.finSignaleeLe && i.statut !== 'Terminée')
      a.push({
        id: `fin-${i.id}-${i.finSignaleeLe}`,
        genre: 'devis',
        titre: `Fin des travaux à valider : ${i.titre}`,
        detail: 'Le technicien a terminé. Confirmez que tout est en ordre.',
        quand: i.finSignaleeLe,
      })
    else if (evaluationAFaire(i))
      a.push({
        id: `evaluer-${i.id}`,
        genre: 'avis',
        titre: `Évaluez votre technicien : ${i.titre}`,
        detail: 'Donnez une note de 1 à 5 étoiles en un clic.',
        quand: i.valideeLe ?? aujourdhui,
      })
    else if (suiviAFaire(i, aujourdhui) && !i.arriveeLe)
      a.push({
        id: `arrivee-${i.id}-${i.date || 'sans-date'}`,
        genre: 'travail',
        titre: `Le technicien est-il arrivé ? ${i.titre}`,
        detail: 'Indiquez « En cours » dès qu’il commence, puis « Terminé ».',
        quand: i.date || aujourdhui,
      })
    else if (i.statut !== 'Terminée' && i.intervenants.length) {
      const date = i.date ? `${i.date.split('-').reverse().join('/')}${i.heure ? ` à ${i.heure}` : ''}` : ''
      a.push({
        // Date ou nouvel envoi de l'équipe : nouvelle alerte.
        id: `technicien-${i.id}-${i.intervenants.map(nomComplet).join('-')}-${i.date}-${i.heure}-${i.annonceLe ?? ''}`,
        genre: 'travail',
        titre: date
          ? `Intervention prévue le ${date}`
          : `Technicien affecté : ${i.intervenants.map(nomComplet).join(', ')}`,
        detail: date
          ? `${i.titre} · avec ${i.intervenants.map(nomComplet).join(', ')}`
          : `${i.titre} · il vous appellera pour fixer la date`,
        quand: i.annonceLe ?? (i.date || aujourdhui),
      })
    }
  }
  for (const c of d.contrats)
    if (c.etat === 'Validé')
      a.push({
        id: `contrat-${c.id}-${c.valideLe ?? ''}`,
        genre: 'maintenance',
        titre: `Votre contrat est prêt à signer : ${c.numero ?? ''}`,
        detail: 'Lisez-le dans « Maintenance » et signez-le directement sur l’écran.',
        quand: c.valideLe ?? aujourdhui,
      })
    else if (c.etat === 'Refusé')
      a.push({
        id: `contrat-refus-${c.id}`,
        genre: 'maintenance',
        titre: 'Demande de contrat non retenue',
        detail: c.motifRefus || c.equipement,
        quand: c.demandeLe ?? aujourdhui,
      })
  for (const v of d.devis)
    if (v.statut === 'Envoyé' && (!v.validite || v.validite >= aujourdhui))
      a.push({
        id: `devis-${v.id}`,
        genre: 'devis',
        titre: `Nouveau devis à étudier : ${v.numero}`,
        detail: v.objet,
        quand: v.date,
      })
  for (const r of d.rendezvous)
    if (r.date >= aujourdhui && !['Annulé', 'Effectué'].includes(r.statut))
      a.push({
        id: `rdv-${r.id}-${r.date}-${r.heure}`,
        genre: 'rdv',
        titre: `Rendez-vous le ${r.date.split('-').reverse().join('/')}${r.heure ? ` à ${r.heure}` : ''}`,
        detail: r.objet,
        quand: `${r.date}T${r.heure || '00:00'}`,
      })
  for (const dm of d.demandes)
    if (dm.reponse)
      a.push({
        id: `reponse-${dm.id}-${dm.reponse.length}`,
        genre: 'demande',
        titre: 'Message de notre équipe',
        detail: dm.reponse.slice(0, 90),
        quand: dm.date,
      })
  return a.sort((x, y) => y.quand.localeCompare(x.quand))
}

/** Ouvre l'espace client sur l'onglet « Créer mon espace ». */
export function allerCreerEspace() {
  sessionStorage.setItem('espace-creer', '1')
  if (location.hash.startsWith('#/espace')) window.dispatchEvent(new Event('espace-creer'))
  else location.hash = '#/espace'
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
