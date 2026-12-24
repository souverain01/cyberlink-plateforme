/**
 * Connexion à la base en ligne : l'API PHP + MySQL installée dans Laragon (dossier api/ du site).
 *
 * L'adresse de l'API se règle dans le fichier .env.local (VITE_API_URL, par exemple « api/ »).
 * Sans elle, l'application fonctionne uniquement sur l'appareil, sans synchronisation.
 *
 * Ce petit client reprend les appels de l'ancien client Supabase (from / rpc / auth),
 * pour que le reste de l'application n'ait presque pas à changer.
 */

const adresse = (import.meta.env.VITE_API_URL as string | undefined)?.trim()

/**
 * Sans serveur, l'application tourne « sur cet appareil » (gestion ouverte sans connexion, pour un essai).
 * C'est permis uniquement sur le PC ou le réseau local : sur un site public (GitHub Pages, hébergeur…)
 * sans serveur, la gestion et les espaces restent fermés, sinon n'importe qui y entrerait.
 */
const hote = location.hostname
export const serveurAbsent =
  !adresse &&
  location.protocol !== 'file:' &&
  !/^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(hote) &&
  !hote.endsWith('.local') &&
  !hote.endsWith('.test')

/** Session gardée sur l'appareil : une fois connecté, l'application marche hors connexion. */
export interface Session {
  access_token: string
  user: { id: string; email: string }
}

export interface ErreurEnLigne {
  message: string
  /** Absent pour un problème de réseau ou de serveur (on réessaiera plus tard). */
  code?: string
}

// Les données renvoyées dépendent de chaque appel, comme avec Supabase.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Donnees = any
export interface Reponse {
  data: Donnees
  error: ErreurEnLigne | null
}

// --- Session ---------------------------------------------------------------

const CLE_SESSION = 'cyberlink-session'
type Ecouteur = (evenement: string, session: Session | null) => void
const ecouteurs = new Set<Ecouteur>()

function lireSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(CLE_SESSION) ?? 'null') as Session | null
  } catch {
    return null
  }
}

function definirSession(s: Session | null) {
  if (s) localStorage.setItem(CLE_SESSION, JSON.stringify(s))
  else localStorage.removeItem(CLE_SESSION)
  ecouteurs.forEach((f) => f(s ? 'SIGNED_IN' : 'SIGNED_OUT', s))
}

// Connexion ou déconnexion dans un autre onglet : cet onglet suit.
if (typeof window !== 'undefined')
  addEventListener('storage', (e) => {
    if (e.key === CLE_SESSION) ecouteurs.forEach((f) => f('STORAGE', lireSession()))
  })

// --- Appels à l'API --------------------------------------------------------

async function appeler(action: string, corps: unknown = {}): Promise<Reponse> {
  const session = lireSession()
  let r: Response
  try {
    r = await fetch(`${adresse}index.php?action=${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(session ? { 'X-Jeton': session.access_token } : {}) },
      body: JSON.stringify(corps),
    })
  } catch {
    return { data: null, error: { message: 'Serveur injoignable : vérifiez la connexion.' } }
  }
  const j = (await r.json().catch(() => null)) as { data?: unknown; erreur?: string; code?: string } | null
  if (r.ok && j) return { data: j.data ?? null, error: null }
  // Session expirée ou fermée ailleurs : retour à l'écran de connexion.
  if (r.status === 401 && session) definirSession(null)
  return {
    data: null,
    error: {
      message: j?.erreur ?? `Erreur du serveur (${r.status}).`,
      // Erreur du serveur (5xx) : sans code, l'envoi sera simplement retenté plus tard.
      code: r.status < 500 ? (j?.code ?? String(r.status)) : undefined,
    },
  }
}

type Filtre = [string, 'eq' | 'ilike' | 'gt' | 'in', unknown]

/** Requête sur une table, écrite comme avec Supabase : from('membres').select('…').eq('email', x). */
class Requete implements PromiseLike<Reponse> {
  private etat: {
    table: string
    op: 'select' | 'upsert' | 'insert' | 'update' | 'delete'
    colonnes: string
    filtres: Filtre[]
    ordre?: string
    limite?: number
    valeurs?: unknown
  }
  private seule = false

  constructor(table: string) {
    this.etat = { table, op: 'select', colonnes: '*', filtres: [] }
  }
  select(colonnes = '*') {
    this.etat.colonnes = colonnes
    return this
  }
  eq(colonne: string, valeur: unknown) {
    this.etat.filtres.push([colonne, 'eq', valeur])
    return this
  }
  ilike(colonne: string, valeur: string) {
    this.etat.filtres.push([colonne, 'ilike', valeur])
    return this
  }
  gt(colonne: string, valeur: unknown) {
    this.etat.filtres.push([colonne, 'gt', valeur])
    return this
  }
  in(colonne: string, valeurs: unknown[]) {
    this.etat.filtres.push([colonne, 'in', valeurs])
    return this
  }
  order(colonne: string) {
    this.etat.ordre = colonne
    return this
  }
  limit(n: number) {
    this.etat.limite = n
    return this
  }
  maybeSingle() {
    this.seule = true
    return this
  }
  upsert(valeurs: unknown) {
    Object.assign(this.etat, { op: 'upsert', valeurs })
    return this
  }
  insert(valeurs: unknown) {
    Object.assign(this.etat, { op: 'insert', valeurs })
    return this
  }
  update(valeurs: unknown) {
    Object.assign(this.etat, { op: 'update', valeurs })
    return this
  }
  delete() {
    this.etat.op = 'delete'
    return this
  }
  then<A = Reponse, B = never>(
    reussite?: ((r: Reponse) => A | PromiseLike<A>) | null,
    echec?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return appeler('table', this.etat)
      .then((r) => (this.seule && !r.error ? { ...r, data: Array.isArray(r.data) ? (r.data[0] ?? null) : r.data } : r))
      .then(reussite, echec)
  }
}

export interface ClientEnLigne {
  from: (table: string) => Requete
  rpc: (nom: string, args?: Record<string, unknown>) => Promise<Reponse>
  auth: {
    getSession: () => Promise<{ data: { session: Session | null } }>
    onAuthStateChange: (f: Ecouteur) => { data: { subscription: { unsubscribe: () => void } } }
    signInWithPassword: (i: { email: string; password: string }) => Promise<Reponse>
    /** `code` : code de connexion donné par l'administrateur (ou reçu par e-mail). */
    /** `otp` : code à 6 chiffres reçu par e-mail pour créer son compte. */
    signUp: (i: {
      email: string
      password: string
      code?: string
      otp?: string
      codeInstallation?: string
    }) => Promise<Reponse>
    /** Jeton d'identité renvoyé par le bouton « Se connecter avec Google ». */
    signInWithGoogle: (credential: string) => Promise<Reponse>
    signOut: (o?: { scope?: string }) => Promise<{ error: null }>
  }
}

async function ouvrir(action: 'connexion' | 'inscription' | 'google', corps: object): Promise<Reponse> {
  const r = await appeler(action, corps)
  if (!r.error) definirSession((r.data as { session: Session }).session)
  return r
}

export const supabase: ClientEnLigne | null = adresse
  ? {
      from: (table) => new Requete(table),
      rpc: async (nom, args = {}) => appeler('rpc', { nom, args }),
      auth: {
        getSession: async () => ({ data: { session: lireSession() } }),
        onAuthStateChange: (f) => {
          ecouteurs.add(f)
          return { data: { subscription: { unsubscribe: () => void ecouteurs.delete(f) } } }
        },
        signInWithPassword: ({ email, password }) => ouvrir('connexion', { email, motDePasse: password }),
        signUp: ({ email, password, code, otp, codeInstallation }) =>
          ouvrir('inscription', { email, motDePasse: password, code, otp, codeInstallation }),
        signInWithGoogle: (credential) => ouvrir('google', { credential }),
        signOut: async () => {
          if (navigator.onLine) await appeler('deconnexion')
          definirSession(null)
          return { error: null }
        },
      },
    }
  : null

/** Nom de la table en ligne qui contient tous les enregistrements. */
export const TABLE_EN_LIGNE = 'enregistrements'

/** Une ligne de la table en ligne. */
export interface LigneEnLigne {
  tbl: string
  cle: string
  donnees: unknown
  supprime: boolean
  seq: number
}

/** Réglages publics du serveur (identifiant client Google, installation en cours), lus une fois. */
/** Réglages publics du serveur (« email » / « whatsapp » : envois automatiques actifs). */
type Reglages = { google: string; installation: boolean; email: boolean; whatsapp: boolean }
let reglages: Promise<Reglages> | null = null
export function reglagesServeur(): Promise<Reglages> {
  reglages ??= appeler('etat').then((r) => {
    if (r.error) {
      reglages = null // on réessaiera
      return { google: '', installation: false, email: false, whatsapp: false }
    }
    const d = r.data as { google?: string; installation?: boolean; email?: boolean; whatsapp?: boolean } | null
    return {
      google: String(d?.google ?? ''),
      installation: Boolean(d?.installation),
      email: Boolean(d?.email),
      whatsapp: Boolean(d?.whatsapp),
    }
  })
  return reglages
}
