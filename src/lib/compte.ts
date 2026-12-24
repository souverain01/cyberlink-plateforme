import { useEffect, useState } from 'react'
import { supabase, type Session } from './enLigne'
import { demarrerSynchro, viderAppareil } from './sync'
import { PROFIL_LOCAL, type Droit, type Profil } from './droits'
import { db } from './db'

/**
 * Session du compte connecté. La session est gardée sur l'appareil :
 * une fois connecté, l'application reste utilisable hors connexion.
 * `undefined` = vérification en cours, `null` = personne de connecté.
 */
export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null)
  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_evenement, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const utilisateurId = session?.user.id
  useEffect(() => {
    if (utilisateurId) return demarrerSynchro(utilisateurId)
  }, [utilisateurId])

  return session
}

const cleCache = (email: string) => `profil-${email.toLowerCase()}`

function lireCache(email: string): Profil | undefined {
  try {
    return (JSON.parse(localStorage.getItem(cleCache(email)) ?? 'null') as Profil | null) ?? undefined
  } catch {
    return undefined
  }
}

/** Lit la fiche du compte (nom, rôle, droits) dans la base en ligne. */
export async function chargerProfil(email: string): Promise<Profil | null> {
  const { data, error } = await supabase!
    .from('membres')
    .select('email, nom, role, droits, actif, employe')
    .ilike('email', email)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return {
    email: String(data.email).toLowerCase(),
    nom: data.nom || String(data.email).split('@')[0],
    role: data.role === 'admin' ? 'admin' : 'membre',
    droits: (data.droits ?? []) as Droit[],
    actif: data.actif !== false,
    employe: data.employe ? Number(data.employe) : undefined,
  }
}

/**
 * Profil et droits du compte connecté, gardés sur l'appareil pour fonctionner hors connexion
 * et relus régulièrement (un changement de droits par l'administrateur s'applique tout seul).
 * `undefined` = pas encore connu, `null` = compte non autorisé.
 */
export function useProfil(session: Session | null | undefined): Profil | null | undefined {
  const email = session?.user.email?.toLowerCase() ?? ''
  const [lu, setLu] = useState<{ email: string; profil: Profil | null } | null>(null)

  useEffect(() => {
    if (!supabase || !email) return
    let actif = true
    const relire = async () => {
      if (!navigator.onLine) return
      try {
        const p = await chargerProfil(email)
        if (!actif) return
        setLu({ email, profil: p })
        if (p) localStorage.setItem(cleCache(email), JSON.stringify(p))
        else localStorage.removeItem(cleCache(email))
      } catch {
        // Pas de réseau : on garde les droits connus.
      }
    }
    void relire()
    const intervalle = setInterval(() => void relire(), 120_000)
    addEventListener('online', relire)
    return () => {
      actif = false
      clearInterval(intervalle)
      removeEventListener('online', relire)
    }
  }, [email])

  if (!supabase) return PROFIL_LOCAL
  if (!email) return undefined
  return lu?.email === email ? lu.profil : lireCache(email)
}

/** Connexion avec le jeton renvoyé par le bouton Google. */
export async function seConnecterGoogle(credential: string): Promise<string | null> {
  if (!supabase) return 'La base en ligne n’est pas configurée.'
  const { error } = await supabase.auth.signInWithGoogle(credential)
  return error ? error.message : null
}

export async function seConnecter(email: string, motDePasse: string): Promise<string | null> {
  if (!supabase) return 'La base en ligne n’est pas configurée.'
  if (!navigator.onLine) return 'La première connexion demande Internet.'
  const { error } = await supabase.auth.signInWithPassword({ email, password: motDePasse })
  return error ? error.message : null
}

/** Longueur minimale d'un mot de passe (vérifiée aussi par le serveur). */
export const MDP_MIN = 8

/**
 * Création du mot de passe. Avec `code` (donné par l'administrateur ou reçu par e-mail) : première
 * connexion ou nouveau mot de passe. Avec `otp` (6 chiffres reçus par e-mail) : création du compte,
 * par exemple pour demander son inscription à l'espace membre. Dans les deux cas l'adresse est prouvée. Renvoie un message d'erreur, ou `null` si c'est bon.
 */
export async function creerMotDePasse(
  email: string,
  motDePasse: string,
  code?: string,
  otp?: string,
  codeInstallation?: string,
): Promise<string | null> {
  if (!supabase) return 'La base en ligne n’est pas configurée.'
  if (!navigator.onLine) return 'Cette étape demande Internet.'
  if (motDePasse.length < MDP_MIN) return `Le mot de passe doit faire au moins ${MDP_MIN} caractères.`
  const { error } = await supabase.auth.signUp({ email, password: motDePasse, code, otp, codeInstallation })
  return error ? error.message : null
}

/** Mot de passe oublié : `email` vrai si un code part par e-mail, faux s'il faut le demander à l'administrateur. */
export async function motDePasseOublie(email: string): Promise<{ email: boolean } | { erreur: string }> {
  if (!supabase) return { erreur: 'La base en ligne n’est pas configurée.' }
  if (!navigator.onLine) return { erreur: 'Cette étape demande Internet.' }
  const { data, error } = await supabase.rpc('mot_de_passe_oublie', { email })
  return error ? { erreur: error.message } : (data as { email: boolean })
}

/** Change le mot de passe du compte connecté ; les autres appareils sont déconnectés. */
export async function changerMotDePasse(actuel: string, nouveau: string): Promise<string | null> {
  if (!supabase) return 'La base en ligne n’est pas configurée.'
  if (!navigator.onLine) return 'Cette étape demande Internet.'
  if (nouveau.length < MDP_MIN) return `Le nouveau mot de passe doit faire au moins ${MDP_MIN} caractères.`
  const { error } = await supabase.rpc('changer_mot_de_passe', { actuel, nouveau })
  return error ? error.message : null
}

/** Ferme les sessions des autres appareils. Renvoie leur nombre, ou un message d'erreur. */
export async function deconnecterAutres(): Promise<number | string> {
  if (!supabase) return 'La base en ligne n’est pas configurée.'
  if (!navigator.onLine) return 'Cette étape demande Internet.'
  const { data, error } = await supabase.rpc('deconnecter_autres')
  return error ? error.message : ((data as { fermees: number }).fermees ?? 0)
}

/** Administrateur : nouveau code de connexion (valable 72 h) pour un compte autorisé. */
export async function codeConnexion(
  email: string,
): Promise<{ code: string; heures: number; email?: boolean } | { erreur: string }> {
  if (!supabase) return { erreur: 'La base en ligne n’est pas configurée.' }
  const { data, error } = await supabase.rpc('code_connexion', { email })
  return error ? { erreur: error.message } : (data as { code: string; heures: number; email?: boolean })
}

/** Le compte connecté a-t-il prouvé son adresse ? (sinon il n'a aucun droit, même autorisé) */
export async function adresseVerifiee(): Promise<boolean | undefined> {
  if (!supabase || !navigator.onLine) return undefined
  const { data, error } = await supabase.rpc('etat_compte')
  return error ? undefined : (data as { verifie: boolean }).verifie
}

/** Nombre de modifications pas encore envoyées en ligne (pour prévenir avant de se déconnecter). */
export const modificationsEnAttente = () => db.aEnvoyer.count()

/**
 * Déconnexion : les données sont effacées de l'appareil,
 * pour que la personne suivante sur ce téléphone ne voie rien qui ne lui est pas destiné.
 */
export async function seDeconnecter() {
  const email = (await supabase?.auth.getSession())?.data.session?.user.email
  await supabase?.auth.signOut({ scope: 'local' })
  if (email) localStorage.removeItem(cleCache(email))
  await viderAppareil()
}
