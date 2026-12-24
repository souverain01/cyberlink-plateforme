import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { FondDefilant } from '../components/FondPhotos'
import { PHOTOS_TERRAIN } from '../lib/terrain'
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Copy,
  FileText,
  FolderKanban,
  KeyRound,
  ListChecks,
  LogOut,
  MessageCircle,
  PenLine,
  Phone,
  Play,
  Send,
  UserPlus,
  UserRound,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import {
  STATUTS_DEMANDE,
  TYPES_DEMANDE,
  totalDevis,
  type ContratMaintenance,
  type StatutDemande,
  type TypeDemandeClient,
} from '../lib/db'
import { dateFr, fcfa, jour, lienWhatsapp, nomDuJour, texte } from '../lib/format'
import { inputCls } from '../lib/styles'
import { useDonneesVitrine } from '../lib/vitrineDonnees'
import {
  chargerEspace,
  codeLisible,
  demanderCodeVerification,
  inscrireClient,
  connecterClient,
  envoyerPosition,
  motDePasseClient,
  type NouveauClient,
  repondreDevis,
  validerFinTravaux,
  alertesClient,
  suiviAFaire,
  demandeASuivre,
  demandeAEvaluer,
  suiviDemande,
  evaluerDemande,
  demanderContrat,
  signerContrat,
  type DemandeContrat,
  finAValider,
  evaluationAFaire,
  suiviTravaux,
  evaluerTechnicien,
  verifierCodeVerification,
  normaliserCode,
  type DemandeEspace,
  type DonneesEspaceClient,
  type Intervenant,
} from '../lib/espaceClient'
import { tonDemande, tonDevis, tonIntervention, tonProjet, tonRdv } from '../lib/statuts'
import { Badge, Bouton, Champ, Vide } from '../components/ui'
import { Cloche } from '../components/Cloche'
import { PartagePosition } from '../components/Localisation'
import { ChampOtp } from '../components/Otp'
import { envoyerOtp, otpNecessaire } from '../lib/otp'
import { MDP_MIN } from '../lib/compte'
import { TransitionOnglet } from '../components/TransitionOnglet'
import { marquerVues, useVues } from '../lib/vues'
import { ChoixEtoiles, Etoiles } from '../components/Etoiles'
import { ContratImprimable } from '../components/ContratImprimable'
import { ZoneSignature } from '../components/Signature'
import { FormulaireDemandeService } from '../components/DemandeService'
import { Apparition } from '../components/anime'
import { Avancement } from './Projets'

const CONTENU = 'mx-auto max-w-[1100px] px-[max(4vw,16px)]'
const MEMOIRE = 'espace-client-code'

type Etat =
  | { etape: 'accueil'; erreur?: string }
  | { etape: 'chargement' }
  | { etape: 'espace'; code: string; donnees: DonneesEspaceClient }

/** Code indiqué dans l'adresse (« #/espace/ABCDE12345 ») ou retenu sur cet appareil. */
function codeDeDepart(): string {
  const dansAdresse = location.hash.split('/')[2] ?? ''
  try {
    return normaliserCode(dansAdresse || localStorage.getItem(MEMOIRE) || '')
  } catch {
    return normaliserCode(dansAdresse)
  }
}

/** Charge l'espace correspondant au code et dit quoi afficher. */
async function etatPourCode(code: string): Promise<Etat> {
  try {
    const donnees = await chargerEspace(code)
    if (!donnees) {
      localStorage.removeItem(MEMOIRE)
      return { etape: 'accueil', erreur: 'Code inconnu. Vérifiez-le ou contactez-nous.' }
    }
    localStorage.setItem(MEMOIRE, normaliserCode(code))
    // Le code ne reste pas dans l'adresse (historique, captures d'écran…).
    history.replaceState(null, '', '#/espace')
    return { etape: 'espace', code: normaliserCode(code), donnees }
  } catch {
    return { etape: 'accueil', erreur: 'Impossible de joindre le serveur. Vérifiez votre connexion Internet.' }
  }
}

/** Espace clients du site : suivi des projets, rendez-vous, devis et maintenances, et demandes. */
export default function EspaceClient() {
  const vitrine = useDonneesVitrine()
  const [depart] = useState(codeDeDepart)
  const [etat, setEtat] = useState<Etat>(() => (depart ? { etape: 'chargement' } : { etape: 'accueil' }))

  function ouvrir(code: string) {
    setEtat({ etape: 'chargement' })
    void etatPourCode(code).then(setEtat)
  }

  useEffect(() => {
    document.title = 'Espace clients'
    if (depart) void etatPourCode(depart).then(setEtat)
  }, [depart])

  function quitter() {
    localStorage.removeItem(MEMOIRE)
    setEtat({ etape: 'accueil' })
  }

  // Nouveautés (technicien affecté, fin des travaux à valider…) sans recharger la page :
  // relecture toutes les 30 secondes et au retour sur l'application.
  const codeEspace = etat.etape === 'espace' ? etat.code : null
  useEffect(() => {
    if (!codeEspace) return
    const relire = () =>
      void chargerEspace(codeEspace)
        .then((donnees) => donnees && setEtat({ etape: 'espace', code: codeEspace, donnees }))
        .catch(() => undefined)
    const intervalle = setInterval(relire, 30_000)
    const retour = () => document.visibilityState === 'visible' && relire()
    document.addEventListener('visibilitychange', retour)
    return () => {
      clearInterval(intervalle)
      document.removeEventListener('visibilitychange', retour)
    }
  }, [codeEspace])
  const alertes = useMemo(() => (etat.etape === 'espace' ? alertesClient(etat.donnees) : undefined), [etat])

  /** Relit l'espace sans écran de chargement (après l'envoi d'une demande). */
  function recharger() {
    if (etat.etape !== 'espace') return
    const code = etat.code
    void chargerEspace(code)
      .then((donnees) => donnees && setEtat({ etape: 'espace', code, donnees }))
      .catch(() => undefined)
  }

  return (
    <div className="min-h-dvh bg-carte pb-16">
      <header className="relative isolate overflow-hidden bg-nuit pb-24 text-white">
        <FondDefilant photos={PHOTOS_TERRAIN} />
        <motion.div
          aria-hidden
          className="absolute -top-32 -left-32 -z-10 size-[420px] rounded-full bg-marque/60 blur-[110px]"
          animate={{ x: [0, 50, 0], y: [0, 30, 0] }}
          transition={{ duration: 14, repeat: Infinity }}
        />
        <motion.div
          aria-hidden
          className="absolute -right-24 bottom-0 -z-10 size-[340px] rounded-full bg-accent/25 blur-[100px]"
          animate={{ x: [0, -40, 0] }}
          transition={{ duration: 11, repeat: Infinity }}
        />
        <div className={`${CONTENU} flex items-center justify-between gap-4 py-4`}>
          <a href="#/" className="rounded-xl bg-white px-2 py-1 shadow-lg shadow-black/10">
            <img src="logo.png" alt={vitrine?.infos.nom ?? 'Accueil'} className="h-10 w-auto" />
          </a>
          <div className="flex items-center gap-2">
            {etat.etape === 'espace' && (
              <Cloche
                alertes={alertes}
                cle={`client:${etat.code}`}
                sombre
                quandChoisi={(a) =>
                  dispatchEvent(
                    new CustomEvent('espace-rubrique', {
                      detail: a.id.startsWith('fin-')
                        ? 'fin'
                        : a.id.startsWith('arrivee-')
                          ? 'arrivee'
                          : a.id.startsWith('evaluer-')
                            ? 'evaluer'
                            : ((
                                {
                                  devis: 'devis',
                                  rdv: 'rendezvous',
                                  travail: 'rendezvous',
                                  maintenance: 'maintenance',
                                } as Record<string, string>
                              )[a.genre] ?? 'suivi'),
                    }),
                  )
                }
              />
            )}
            {etat.etape === 'espace' && (
              <button
                onClick={quitter}
                className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white"
              >
                <LogOut className="size-4" /> <span className="max-sm:sr-only">Se déconnecter</span>
              </button>
            )}
            <a
              href="#/"
              className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold whitespace-nowrap text-white/80 hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="size-4" /> Le site
            </a>
          </div>
        </div>
        <div className={`${CONTENU} pt-8`}>
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-2 inline-flex items-center gap-2 text-sm font-bold tracking-widest text-accent uppercase"
          >
            <span className="h-0.5 w-8 rounded bg-accent" /> Espace clients
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="font-titre text-[clamp(2rem,5vw,3.2rem)] leading-tight font-extrabold"
          >
            {etat.etape === 'espace' ? (
              <span className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <span>Bonjour {etat.donnees.client.nom}</span>
                {etat.donnees.interventions.some((i) => suiviAFaire(i) || finAValider(i)) && (
                  <button
                    type="button"
                    onClick={() => dispatchEvent(new CustomEvent('espace-signaler-fin'))}
                    className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-emerald-500 px-5 font-sans text-base leading-normal font-bold tracking-normal text-white shadow-lg shadow-emerald-900/30 transition hover:bg-emerald-400"
                  >
                    <CheckCircle2 className="size-5" /> Signaler la fin des travaux
                  </button>
                )}
              </span>
            ) : (
              'Bienvenue dans votre espace'
            )}
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.16 }}
            className="mt-2 max-w-2xl text-lg text-white/70"
          >
            {etat.etape === 'espace'
              ? 'Suivez vos demandes, vos projets, vos rendez-vous et vos devis, et voyez qui s’occupe de vous.'
              : 'Créez votre espace en une minute pour suivre vos demandes et savoir quel technicien s’en occupe.'}
          </motion.p>
        </div>
      </header>

      <main className={`${CONTENU} relative z-10 -mt-14`}>
        <AnimatePresence mode="wait">
          {etat.etape === 'chargement' && (
            <motion.div
              key="chargement"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="grid place-items-center rounded-3xl bg-fond py-20 shadow-xl"
            >
              <motion.div
                className="size-10 rounded-full border-4 border-marque/20 border-t-marque"
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }}
              />
            </motion.div>
          )}
          {etat.etape === 'accueil' && (
            <motion.div
              key="accueil"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid items-start gap-5 lg:grid-cols-[1fr_1.4fr]"
            >
              <Connexion erreur={etat.erreur} ouvrir={ouvrir} whatsapp={vitrine?.infos.whatsapp} />
              <Panneau titre="Faire une demande" icone={Send}>
                <FormulaireDemandeService whatsapp={vitrine?.infos.whatsapp} />
              </Panneau>
            </motion.div>
          )}
          {etat.etape === 'espace' && (
            <motion.div key="espace" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
              <Espace code={etat.code} donnees={etat.donnees} recharger={recharger} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  )
}

function Panneau({
  titre,
  icone: Icone,
  children,
  className = '',
}: {
  titre: string
  icone: LucideIcon
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-3xl bg-fond p-6 shadow-xl shadow-nuit/5 sm:p-7 ${className}`}>
      <h2 className="mb-4 flex items-center gap-2.5 font-titre text-xl">
        <span className="grid size-10 place-items-center rounded-xl bg-marque-doux text-marque">
          <Icone className="size-5" />
        </span>
        {titre}
      </h2>
      {children}
    </section>
  )
}

function Connexion({
  erreur,
  ouvrir,
  whatsapp,
}: {
  erreur?: string
  ouvrir: (code: string) => void
  whatsapp?: string
}) {
  // « connexion » : e-mail + mot de passe ; « code » : code personnel ; « mdp » : mot de passe oublié.
  const [mode, setMode] = useState<'connexion' | 'code' | 'inscription' | 'perdu' | 'mdp'>(() =>
    sessionStorage.getItem('espace-creer') ? 'inscription' : 'connexion',
  )
  // « Créer mon espace » depuis un formulaire de demande : on bascule sur l'inscription.
  useEffect(() => {
    sessionStorage.removeItem('espace-creer')
    const creer = () => {
      sessionStorage.removeItem('espace-creer')
      setMode('inscription')
    }
    window.addEventListener('espace-creer', creer)
    return () => window.removeEventListener('espace-creer', creer)
  }, [])
  const enConnexion = mode !== 'inscription'
  return (
    <section className="rounded-3xl bg-fond p-6 shadow-xl shadow-nuit/5 sm:p-7">
      <div role="tablist" aria-label="Accès" className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-carte p-1">
        {(
          [
            ['connexion', 'Me connecter', KeyRound],
            ['inscription', 'Créer mon espace', UserPlus],
          ] as const
        ).map(([id, label, Icone]) => (
          <button
            key={id}
            role="tab"
            aria-selected={id === 'inscription' ? !enConnexion : enConnexion}
            onClick={() => setMode(id)}
            className={`relative flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors ${(id === 'inscription' ? !enConnexion : enConnexion) ? 'text-white' : 'text-muet hover:text-encre'}`}
          >
            {(id === 'inscription' ? !enConnexion : enConnexion) && (
              <motion.span
                layoutId="acces-espace"
                className="absolute inset-0 rounded-xl bg-marque"
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              />
            )}
            <Icone className="relative size-4" />
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>
      {mode === 'connexion' && (
        <ConnexionClient
          ouvrir={ouvrir}
          inscrire={() => setMode('inscription')}
          oubli={() => setMode('mdp')}
          avecCode={() => setMode('code')}
        />
      )}
      {mode === 'code' && (
        <SaisieCode
          erreur={erreur}
          ouvrir={ouvrir}
          inscrire={() => setMode('inscription')}
          perdu={() => setMode('perdu')}
        />
      )}
      {mode === 'mdp' && <MotDePasseClient ouvrir={ouvrir} retour={() => setMode('connexion')} />}
      {mode === 'inscription' && <Inscription ouvrir={ouvrir} />}
      {mode === 'perdu' && <CodePerdu ouvrir={ouvrir} retour={() => setMode('code')} whatsapp={whatsapp} />}
    </section>
  )
}

/** Connexion du client avec son e-mail et son mot de passe. */
function ConnexionClient({
  ouvrir,
  inscrire,
  oubli,
  avecCode,
}: {
  ouvrir: (code: string) => void
  inscrire: () => void
  oubli: () => void
  avecCode: () => void
}) {
  const [erreur, setErreur] = useState('')
  const [attente, setAttente] = useState(false)

  async function valider(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setAttente(true)
    setErreur('')
    const r = await connecterClient(texte(f.get('email')).toLowerCase(), String(f.get('motDePasse') ?? ''))
    setAttente(false)
    if ('code' in r) ouvrir(r.code)
    else setErreur(r.erreur)
  }

  return (
    <>
      <form onSubmit={(e) => void valider(e)}>
        <p className="mb-4 text-sm text-muet">Connectez-vous avec l’e-mail et le mot de passe de votre inscription.</p>
        <Champ label="E-mail">
          <input name="email" type="email" required autoComplete="username" className={inputCls} />
        </Champ>
        <Champ label="Mot de passe">
          <input name="motDePasse" type="password" required autoComplete="current-password" className={inputCls} />
        </Champ>
        {erreur && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {erreur}
          </p>
        )}
        <Bouton className="w-full rounded-full py-3" disabled={attente}>
          {attente ? 'Connexion…' : 'Ouvrir mon espace'}
        </Bouton>
        <div className="mt-2 flex flex-wrap justify-between gap-x-4">
          <button
            type="button"
            onClick={oubli}
            className="min-h-11 cursor-pointer text-sm font-semibold text-marque hover:underline"
          >
            Mot de passe oublié ?
          </button>
          <button
            type="button"
            onClick={avecCode}
            className="min-h-11 cursor-pointer text-sm font-semibold text-muet hover:text-marque"
          >
            J’ai un code personnel
          </button>
        </div>
      </form>
      <p className="mt-3 text-sm text-muet">
        Pas encore de compte ?{' '}
        <button onClick={inscrire} className="cursor-pointer font-semibold text-marque underline underline-offset-2">
          Créez votre espace
        </button>
        , c’est gratuit.
      </p>
    </>
  )
}

/**
 * Mot de passe oublié, ou premier mot de passe d'un client inscrit avant les identifiants :
 * code OTP envoyé à l'e-mail de sa fiche, puis nouveau mot de passe.
 */
function MotDePasseClient({ ouvrir, retour }: { ouvrir: (code: string) => void; retour: () => void }) {
  const [email, setEmail] = useState('')
  const [masque, setMasque] = useState('')
  const [erreur, setErreur] = useState('')
  const [attente, setAttente] = useState(false)

  async function demanderCode(adresse: string) {
    const r = await envoyerOtp(adresse, 'mdp')
    if ('erreur' in r) setErreur(r.erreur)
    else setMasque(r.masque)
  }

  async function valider(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setAttente(true)
    setErreur('')
    if (!masque) {
      const adresse = texte(f.get('email')).toLowerCase()
      setEmail(adresse)
      await demanderCode(adresse)
    } else {
      const mdp = String(f.get('nouveau') ?? '')
      if (mdp !== String(f.get('confirmation') ?? '')) setErreur('Les deux mots de passe sont différents.')
      else {
        const r = await motDePasseClient(email, texte(f.get('otp')), mdp)
        if ('code' in r) ouvrir(r.code)
        else setErreur(r.erreur)
      }
    }
    setAttente(false)
  }

  return (
    <form onSubmit={(e) => void valider(e)}>
      <p className="mb-4 font-titre text-lg">Mot de passe oublié</p>
      {!masque ? (
        <>
          <p className="mb-4 text-sm text-muet">
            Indiquez l’e-mail de votre espace : vous recevez un code pour choisir un nouveau mot de passe. Inscrit avant
            les mots de passe ? C’est aussi ici que vous choisissez le vôtre.
          </p>
          <Champ label="E-mail">
            <input
              name="email"
              type="email"
              required
              autoComplete="username"
              defaultValue={email}
              className={inputCls}
            />
          </Champ>
        </>
      ) : (
        <>
          <ChampOtp
            masque={masque}
            renvoyer={() => demanderCode(email)}
            modifier={() => {
              setMasque('')
              setErreur('')
            }}
            libelleModifier="Changer d’adresse"
          />
          <Champ label={`Nouveau mot de passe (${MDP_MIN} caractères au moins)`}>
            <input
              name="nouveau"
              type="password"
              required
              minLength={MDP_MIN}
              autoComplete="new-password"
              className={inputCls}
            />
          </Champ>
          <Champ label="Retapez le mot de passe">
            <input name="confirmation" type="password" required autoComplete="new-password" className={inputCls} />
          </Champ>
        </>
      )}
      {erreur && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {erreur}
        </p>
      )}
      <Bouton className="w-full rounded-full py-3" disabled={attente}>
        {attente ? 'Patientez…' : masque ? 'Valider et ouvrir mon espace' : 'Recevoir un code par e-mail'}
      </Bouton>
      <button
        type="button"
        onClick={retour}
        className="mt-2 min-h-11 w-full cursor-pointer text-sm font-semibold text-muet hover:text-marque"
      >
        Retour à la connexion
      </button>
    </form>
  )
}

function SaisieCode({
  erreur,
  ouvrir,
  inscrire,
  perdu,
}: {
  erreur?: string
  ouvrir: (code: string) => void
  inscrire: () => void
  perdu: () => void
}) {
  const [code, setCode] = useState('')
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          ouvrir(code)
        }}
      >
        <p className="mb-4 text-sm text-muet">
          Entrez le code personnel que nous vous avons envoyé (par WhatsApp ou SMS).
        </p>
        <Champ label="Votre code personnel">
          <input
            required
            className={`${inputCls} font-mono text-lg tracking-widest uppercase`}
            placeholder="ABCDE-12345"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </Champ>
        {erreur && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {erreur}
          </p>
        )}
        <Bouton className="w-full rounded-full py-3" disabled={normaliserCode(code).length < 10}>
          Ouvrir mon espace
        </Bouton>
        <button
          type="button"
          onClick={perdu}
          className="mt-3 min-h-11 w-full cursor-pointer text-sm font-semibold text-marque hover:underline"
        >
          Code perdu ? Le recevoir par SMS ou e-mail
        </button>
      </form>
      <p className="mt-4 text-sm text-muet">
        Pas encore de code ?{' '}
        <button onClick={inscrire} className="cursor-pointer font-semibold text-marque underline underline-offset-2">
          Créez votre espace
        </button>
        , c’est gratuit.
      </p>
    </>
  )
}

/**
 * Code perdu : le client reçoit un code à 6 chiffres par SMS ou e-mail (celui de sa fiche),
 * puis un nouveau code d'accès s'affiche.
 */
function CodePerdu({
  ouvrir,
  retour,
  whatsapp,
}: {
  ouvrir: (code: string) => void
  retour: () => void
  whatsapp?: string
}) {
  const [contact, setContact] = useState('')
  const [etape, setEtape] = useState<
    | { nom: 'contact' }
    | { nom: 'verification'; masque: string; canal: 'sms' | 'email' }
    | { nom: 'fait'; espaces: { nom: string; code: string }[] }
  >({ nom: 'contact' })
  const [erreur, setErreur] = useState('')
  const [attente, setAttente] = useState(false)

  async function envoyer(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault()
    setAttente(true)
    setErreur('')
    const r = await demanderCodeVerification(contact.trim())
    setAttente(false)
    if ('erreur' in r) setErreur(r.erreur)
    else setEtape({ nom: 'verification', ...r })
  }

  async function verifier(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setAttente(true)
    setErreur('')
    const r = await verifierCodeVerification(contact.trim(), texte(new FormData(e.currentTarget).get('code')))
    setAttente(false)
    if ('erreur' in r) setErreur(r.erreur)
    else setEtape({ nom: 'fait', espaces: r.espaces })
  }

  const alerte = erreur && (
    <p role="alert" className="mb-3 text-sm text-danger">
      {erreur}
      {whatsapp && (
        <>
          {' '}
          <a
            href={lienWhatsapp(whatsapp, 'Bonjour, j’ai perdu le code de mon espace client.')}
            target="_blank"
            rel="noreferrer"
            className="font-semibold underline"
          >
            Écrire sur WhatsApp
          </a>
        </>
      )}
    </p>
  )

  if (etape.nom === 'fait')
    return (
      <motion.div role="status" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
        {etape.espaces.length ? (
          <>
            <p className="font-titre text-xl">Voici votre nouveau code.</p>
            <p className="mt-1 text-sm text-muet">L’ancien code ne fonctionne plus. Notez celui-ci.</p>
            <ul className="mt-4 space-y-3">
              {etape.espaces.map((x) => (
                <li key={x.code} className="rounded-2xl border-2 border-dashed border-marque/40 bg-marque-doux p-4">
                  {etape.espaces.length > 1 && <b className="block text-sm">{x.nom}</b>}
                  <span className="block text-center font-mono text-2xl font-bold tracking-[0.2em] text-marque">
                    {codeLisible(x.code)}
                  </span>
                  <Bouton type="button" className="mt-3 w-full" onClick={() => ouvrir(x.code)}>
                    Ouvrir {etape.espaces.length > 1 ? 'cet espace' : 'mon espace'}
                  </Bouton>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>Aucun espace n’est relié à ce contact. Créez votre espace ou contactez-nous.</p>
        )}
      </motion.div>
    )

  if (etape.nom === 'verification')
    return (
      <form key="verification" onSubmit={(e) => void verifier(e)}>
        <p className="mb-4 text-sm text-muet">
          Si ce contact correspond à un espace client, un code à 6 chiffres vient d’être envoyé{' '}
          {etape.canal === 'sms' ? 'par SMS au' : 'à'} <b className="whitespace-nowrap text-encre">{etape.masque}</b>.
          Il est valable 10 minutes.
        </p>
        <Champ label="Code reçu">
          <input
            name="code"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            placeholder="123456"
            className={`${inputCls} text-center font-mono text-2xl tracking-[0.4em]`}
          />
        </Champ>
        {alerte}
        <Bouton disabled={attente} className="w-full rounded-full py-3">
          {attente ? 'Vérification…' : 'Valider'}
        </Bouton>
        <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm">
          <button
            type="button"
            onClick={() => setEtape({ nom: 'contact' })}
            className="min-h-11 cursor-pointer font-semibold text-muet hover:text-encre"
          >
            Changer de contact
          </button>
          <button
            type="button"
            disabled={attente}
            onClick={() => void envoyer()}
            className="min-h-11 cursor-pointer font-semibold text-marque hover:underline"
          >
            Renvoyer un code
          </button>
        </div>
      </form>
    )

  return (
    <form key="contact" onSubmit={(e) => void envoyer(e)}>
      <p className="mb-4 text-sm text-muet">
        Indiquez le téléphone ou l’e-mail donné à l’inscription. Vous recevrez un code pour obtenir un nouveau code
        d’accès.
      </p>
      <Champ label="Téléphone ou e-mail">
        <input
          required
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          autoComplete="tel"
          placeholder="ex. 70 12 34 56 ou nom@exemple.com"
          className={inputCls}
        />
      </Champ>
      {alerte}
      <Bouton disabled={attente || contact.trim().length < 6} className="w-full rounded-full py-3">
        {attente ? 'Envoi…' : 'Recevoir un code'}
      </Bouton>
      <button
        type="button"
        onClick={retour}
        className="mt-3 min-h-11 w-full cursor-pointer text-sm font-semibold text-muet hover:text-encre"
      >
        Retour : j’ai mon code
      </button>
    </form>
  )
}

/** Le client crée son espace : il reçoit tout de suite son code personnel. */
function Inscription({ ouvrir }: { ouvrir: (code: string) => void }) {
  const [etat, setEtat] = useState<
    | { etape: 'saisie' | 'envoi'; erreur?: string }
    | { etape: 'code'; masque: string; erreur?: string; envoi?: boolean }
    | { etape: 'fait'; code: string; existant?: boolean }
  >({ etape: 'saisie' })
  // Informations saisies, gardées pendant l'étape du code (et pour « Modifier mes informations »).
  const [infos, setInfos] = useState<NouveauClient | null>(null)
  const [copie, setCopie] = useState(false)

  async function demanderCode(i: NouveauClient) {
    const r = await envoyerOtp(i.email, 'client')
    setEtat('erreur' in r ? { etape: 'saisie', erreur: r.erreur } : { etape: 'code', masque: r.masque })
  }

  async function valider(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    if (etat.etape === 'code' && infos) {
      setEtat({ ...etat, envoi: true, erreur: undefined })
      const r = await inscrireClient({ ...infos, otp: texte(f.get('otp')) })
      setEtat(
        'code' in r
          ? { etape: 'fait', code: r.code, existant: r.existant }
          : { etape: 'code', masque: etat.masque, erreur: r.erreur },
      )
      return
    }
    const i: NouveauClient = {
      prenom: texte(f.get('prenom')).slice(0, 60),
      nom: texte(f.get('nom')).slice(0, 60),
      telephone: texte(f.get('telephone')).slice(0, 30),
      email: texte(f.get('email')).slice(0, 120).toLowerCase(),
      adresse: texte(f.get('adresse')).slice(0, 200),
      motDePasse: String(f.get('motDePasse') ?? ''),
    }
    if (otpNecessaire && i.motDePasse !== String(f.get('confirmation') ?? ''))
      return setEtat({ etape: 'saisie', erreur: 'Les deux mots de passe sont différents.' })
    setInfos(i)
    setEtat({ etape: 'envoi' })
    if (otpNecessaire) await demanderCode(i)
    else {
      const r = await inscrireClient(i)
      setEtat('code' in r ? { etape: 'fait', code: r.code } : { etape: 'saisie', erreur: r.erreur })
    }
  }

  if (etat.etape === 'fait') {
    const lisible = codeLisible(etat.code)
    return (
      <motion.div role="status" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
        <p className="font-titre text-xl">
          {etat.existant ? 'Nous avons retrouvé votre espace.' : 'Votre espace est créé.'}
        </p>
        <p className="mt-1 text-sm text-muet">
          Vous pourrez revenir sur votre espace avec votre e-mail et votre mot de passe, ou avec ce code personnel. Nous
          vous avons envoyé un e-mail de bienvenue avec vos identifiants.
        </p>
        <p className="my-4 rounded-2xl border-2 border-dashed border-marque/40 bg-marque-doux py-4 text-center font-mono text-3xl font-bold tracking-[0.2em] text-marque">
          {lisible}
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Bouton
            type="button"
            variante="doux"
            className="flex items-center justify-center gap-2"
            onClick={() => {
              void navigator.clipboard?.writeText(lisible).then(() => setCopie(true))
            }}
          >
            <Copy className="size-4" /> {copie ? 'Code copié' : 'Copier le code'}
          </Bouton>
          <Bouton type="button" className="flex items-center justify-center gap-2" onClick={() => ouvrir(etat.code)}>
            Ouvrir mon espace
          </Bouton>
        </div>
      </motion.div>
    )
  }

  return (
    <form onSubmit={(e) => void valider(e)}>
      {etat.etape === 'code' ? (
        <>
          <p className="mb-3 text-sm text-muet">
            {infos?.prenom} {infos?.nom} · {infos?.telephone}
          </p>
          <ChampOtp
            masque={etat.masque}
            renvoyer={async () => {
              if (infos) await demanderCode(infos)
            }}
            modifier={() => setEtat({ etape: 'saisie' })}
          />
        </>
      ) : (
        <>
          <p className="mb-4 text-sm text-muet">
            Créez votre espace pour suivre vos demandes et savoir quel technicien vient chez vous. Un code de
            vérification vous sera envoyé par e-mail pour confirmer votre adresse.
          </p>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Champ label="Prénom">
              <input
                name="prenom"
                required
                minLength={2}
                autoComplete="given-name"
                defaultValue={infos?.prenom}
                className={inputCls}
              />
            </Champ>
            <Champ label="Nom">
              <input
                name="nom"
                required
                minLength={2}
                autoComplete="family-name"
                defaultValue={infos?.nom}
                className={inputCls}
              />
            </Champ>
          </div>
          <Champ label="E-mail">
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              defaultValue={infos?.email}
              className={inputCls}
            />
          </Champ>
          <Champ label="Téléphone / WhatsApp">
            <input
              name="telephone"
              type="tel"
              required
              autoComplete="tel"
              placeholder="ex. 70 12 34 56"
              defaultValue={infos?.telephone}
              className={inputCls}
            />
          </Champ>
          <Champ label="Quartier ou adresse (facultatif)">
            <input
              name="adresse"
              autoComplete="street-address"
              placeholder="ex. Sarfalao, Bobo-Dioulasso"
              defaultValue={infos?.adresse}
              className={inputCls}
            />
          </Champ>
          {otpNecessaire && (
            <div className="grid gap-x-3 sm:grid-cols-2">
              <Champ label={`Mot de passe (${MDP_MIN} caractères au moins)`}>
                <input
                  name="motDePasse"
                  type="password"
                  required
                  minLength={MDP_MIN}
                  autoComplete="new-password"
                  className={inputCls}
                />
              </Champ>
              <Champ label="Retapez le mot de passe">
                <input name="confirmation" type="password" required autoComplete="new-password" className={inputCls} />
              </Champ>
            </div>
          )}
        </>
      )}
      {etat.erreur && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {etat.erreur}
        </p>
      )}
      <Bouton
        disabled={etat.etape === 'envoi' || (etat.etape === 'code' && etat.envoi)}
        className="w-full rounded-full py-3"
      >
        {etat.etape === 'envoi'
          ? 'Envoi du code…'
          : etat.etape === 'code'
            ? etat.envoi
              ? 'Création…'
              : 'Valider et créer mon espace'
            : otpNecessaire
              ? 'Recevoir mon code par e-mail'
              : 'Créer mon espace'}
      </Bouton>
    </form>
  )
}

type Rubrique = 'suivi' | 'demande' | 'projets' | 'rendezvous' | 'devis' | 'maintenance'

const FINIES: StatutDemande[] = ['Terminée', 'Annulée']

/** Rubrique concernée par une alerte de la cloche. */
function rubriqueDe(id: string): Rubrique {
  if (id.startsWith('devis-')) return 'devis'
  if (id.startsWith('rdv-')) return 'rendezvous'
  if (id.startsWith('contrat-')) return 'maintenance'
  return 'suivi' // technicien, arrivée, fin, évaluation, message de l'équipe
}
/** Alertes qui attendent un geste du client : comptées tant qu'il ne l'a pas fait, même vues. */
const aFaireClient = (id: string) => /^(fin|evaluer|arrivee|devis)-|^contrat-\d/.test(id)

/** Contenu de l'espace d'un client identifié. */
function Espace({ code, donnees, recharger }: { code: string; donnees: DonneesEspaceClient; recharger: () => void }) {
  const { demandes, projets, rendezvous, devis, contrats, interventions } = donnees
  const demandesActives = demandes.filter((d) => !FINIES.includes(d.statut))
  const aVenir = rendezvous
    .filter((r) => r.date >= jour() && !['Annulé', 'Effectué'].includes(r.statut))
    .sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure))
  const projetsActifs = projets.filter((p) => !['Terminé', 'Annulé'].includes(p.statut))
  const devisEnAttente = devis.filter((d) => d.statut === 'Envoyé')
  const [typeDemande, setTypeDemande] = useState<TypeDemandeClient>('devis')
  const [rubrique, setRubrique] = useState<Rubrique>(
    demandesActives.length
      ? 'suivi'
      : aVenir.length
        ? 'rendezvous'
        : projetsActifs.length
          ? 'projets'
          : demandes.length
            ? 'suivi'
            : 'demande',
  )

  // Toucher une alerte de la cloche ouvre la bonne rubrique.
  useEffect(() => {
    const aller = (e: Event) => {
      const cible = (e as CustomEvent<string>).detail
      const ancre = { fin: 'fin-travaux', arrivee: 'suivi-travaux', evaluer: 'evaluation' }[cible]
      if (ancre) document.getElementById(ancre)?.scrollIntoView({ behavior: 'smooth' })
      else setRubrique(cible as Rubrique)
    }
    addEventListener('espace-rubrique', aller)
    return () => removeEventListener('espace-rubrique', aller)
  }, [])

  // Bouton « Signaler la fin des travaux » à côté du nom : fin déjà signalée par le technicien
  // → on montre la validation ; sinon on ouvre la confirmation de fin du premier travail suivi.
  useEffect(() => {
    const signaler = () => {
      const premiere = interventions.find(finAValider) ?? interventions.find((i) => suiviAFaire(i))
      if (!premiere) return
      const cible = document.getElementById(finAValider(premiere) ? 'fin-travaux' : `suivi-${premiere.id}`)
      cible?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      if (!finAValider(premiere)) dispatchEvent(new CustomEvent('suivi-confirmer-fin', { detail: premiere.id }))
    }
    addEventListener('espace-signaler-fin', signaler)
    return () => removeEventListener('espace-signaler-fin', signaler)
  }, [interventions])
  const aValider = interventions.filter(finAValider)
  const enSuivi = interventions.filter((i) => suiviAFaire(i))
  const aEvaluer = interventions.filter(evaluationAFaire)

  // Chiffre rouge : nouveautés pas encore vues et gestes attendus du client, par rubrique.
  const alertes = useMemo(() => alertesClient(donnees), [donnees])
  const cleVues = `client:${code}`
  const vues = useVues(cleVues)
  const aVoir = (r: Rubrique) =>
    alertes.filter((a) => rubriqueDe(a.id) === r && (aFaireClient(a.id) || !vues.has(a.id))).length
  useEffect(() => {
    const ids = alertes.filter((a) => rubriqueDe(a.id) === rubrique && !aFaireClient(a.id)).map((a) => a.id)
    if (ids.length) marquerVues(cleVues, ids)
  }, [alertes, rubrique, cleVues])

  const rubriques: [Rubrique, string, LucideIcon, number][] = [
    ['suivi', 'Mes demandes', ListChecks, aVoir('suivi')],
    ['demande', 'Nouvelle demande', Send, 0],
    ['projets', 'Mes projets', FolderKanban, 0],
    ['rendezvous', 'Mes rendez-vous', CalendarClock, aVoir('rendezvous')],
    ['devis', 'Mes devis', FileText, aVoir('devis')],
    ['maintenance', 'Maintenance', Wrench, aVoir('maintenance')],
  ]

  return (
    <div className="space-y-5">
      {aValider.length > 0 && (
        <section id="fin-travaux" className="scroll-mt-4 space-y-3">
          {aValider.map((i) => (
            <ValidationFin key={i.id} code={code} i={i} recharger={recharger} />
          ))}
        </section>
      )}
      {enSuivi.length > 0 && (
        <section id="suivi-travaux" className="scroll-mt-4 space-y-3">
          {enSuivi.map((i) => (
            <SuiviTravaux key={i.id} code={code} i={i} recharger={recharger} />
          ))}
        </section>
      )}
      {aEvaluer.length > 0 && (
        <section id="evaluation" className="scroll-mt-4 space-y-3">
          {aEvaluer.map((i) => (
            <EvaluationTechnicien key={i.id} code={code} i={i} recharger={recharger} />
          ))}
        </section>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(
          [
            ['Demandes en cours', demandesActives.length, ListChecks],
            ['Projets en cours', projetsActifs.length, FolderKanban],
            ['Rendez-vous à venir', aVenir.length, CalendarClock],
            ['Devis à étudier', devisEnAttente.length, FileText],
          ] as const
        ).map(([label, n, Icone], i) => (
          <Apparition key={label} delai={i * 0.06}>
            <div className="flex h-full flex-col gap-2 rounded-2xl bg-fond p-3.5 shadow-lg shadow-nuit/5 lg:flex-row lg:items-center lg:gap-3 lg:p-4">
              <span className="grid size-10 flex-none place-items-center rounded-xl bg-gradient-to-br from-marque to-accent text-white lg:size-11">
                <Icone className="size-5" />
              </span>
              <span className="min-w-0">
                <b className="block font-titre text-2xl leading-none">{n}</b>
                <small className="block leading-snug text-muet">{label}</small>
              </span>
            </div>
          </Apparition>
        ))}
      </div>

      <PartagePosition
        position={donnees.client.position}
        envoyer={async (p) => {
          const erreur = await envoyerPosition(code, p)
          if (!erreur) recharger()
          return erreur
        }}
      />

      <nav
        aria-label="Rubriques"
        className="flex gap-1.5 overflow-x-auto rounded-2xl bg-fond p-1.5 shadow-lg shadow-nuit/5"
      >
        {rubriques.map(([id, label, Icone, n]) => (
          <button
            key={id}
            onClick={() => {
              setTypeDemande('devis')
              setRubrique(id)
            }}
            className={`relative flex min-h-11 flex-none cursor-pointer items-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${rubrique === id ? 'text-white' : 'text-muet hover:text-encre'}`}
          >
            {rubrique === id && (
              <motion.span
                layoutId="rubrique-espace"
                className="absolute inset-0 rounded-xl bg-marque"
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              />
            )}
            <Icone className="relative size-4" />
            <span className="relative">{label}</span>
            {n > 0 && (
              <span
                aria-label={`${n} à voir`}
                className="relative grid h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-xs font-bold text-white tabular-nums"
              >
                {n > 99 ? '99+' : n}
              </span>
            )}
          </button>
        ))}
      </nav>

      <TransitionOnglet key={rubrique} cle={rubrique}>
        {rubrique === 'demande' && (
          <Panneau titre="Nouvelle demande" icone={Send} className="max-w-2xl">
            <p className="mb-4 text-sm text-muet">
              Votre demande arrive directement à notre équipe, avec vos coordonnées ({codeLisible(code).slice(0, 5)}
              …).
            </p>
            <FormulaireDemandeService
              key={typeDemande}
              code={code}
              typeInitial={typeDemande}
              quandEnvoye={recharger}
              position={donnees.client.position}
            />
          </Panneau>
        )}

        {rubrique === 'suivi' && (
          <Panneau titre="Mes demandes" icone={ListChecks}>
            {demandes.length ? (
              <ul className="space-y-3">
                {[...demandes]
                  .sort(
                    (a, b) =>
                      Number(FINIES.includes(a.statut)) - Number(FINIES.includes(b.statut)) ||
                      b.date.localeCompare(a.date),
                  )
                  .map((d) => (
                    <SuiviDemande key={d.id} d={d} code={code} recharger={recharger} />
                  ))}
              </ul>
            ) : (
              <Vide>Vous n’avez pas encore fait de demande.</Vide>
            )}
            <Bouton variante="doux" className="mt-4" onClick={() => setRubrique('demande')}>
              Faire une nouvelle demande
            </Bouton>
          </Panneau>
        )}

        {rubrique === 'projets' && (
          <Panneau titre="Mes projets" icone={FolderKanban}>
            {projets.length ? (
              <ul className="grid gap-3 md:grid-cols-2">
                {[...projets]
                  .sort((a, b) => Number(a.statut === 'Terminé') - Number(b.statut === 'Terminé'))
                  .map((p) => (
                    <li key={p.id} className="rounded-2xl border border-ligne p-4">
                      <div className="flex items-start justify-between gap-2">
                        <b className="font-titre text-lg">{p.titre}</b>
                        <Badge ton={tonProjet(p.statut)}>{p.statut}</Badge>
                      </div>
                      {p.description && <p className="mt-1 text-sm whitespace-pre-line text-muet">{p.description}</p>}
                      <div className="my-3">
                        <Avancement valeur={p.statut === 'Terminé' ? 100 : p.avancement} />
                      </div>
                      <small className="text-muet">
                        {p.dateDebut && `Début : ${dateFr(p.dateDebut)}`}
                        {p.dateFin && ` · Fin prévue : ${dateFr(p.dateFin)}`}
                      </small>
                    </li>
                  ))}
              </ul>
            ) : (
              <Vide>Aucun projet pour le moment.</Vide>
            )}
          </Panneau>
        )}

        {rubrique === 'rendezvous' && (
          <Panneau titre="Mes rendez-vous" icone={CalendarClock}>
            {aVenir.length ? (
              <ul className="space-y-2">
                {aVenir.map((r) => (
                  <li key={r.id} className="flex items-center gap-4 rounded-2xl border border-ligne p-4">
                    <span className="grid w-16 flex-none place-items-center rounded-xl bg-marque-doux py-2 text-marque">
                      <b className="font-titre text-2xl leading-none">{r.date.slice(8, 10)}</b>
                      <small className="font-semibold uppercase">
                        {new Date(`${r.date}T12:00`).toLocaleDateString('fr-FR', { month: 'short' })}
                      </small>
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block">{r.objet}</b>
                      <small className="block text-muet first-letter:uppercase">
                        {nomDuJour(r.date)}
                        {r.heure && ` à ${r.heure}`}
                        {r.lieu && ` · ${r.lieu}`}
                      </small>
                    </span>
                    <Badge ton={tonRdv(r.statut)}>{r.statut}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <Vide>Aucun rendez-vous prévu. Besoin de nous voir ? Faites une demande.</Vide>
            )}
            {interventions.length > 0 && (
              <>
                <h3 className="mt-6 mb-2 font-titre text-lg">Nos interventions chez vous</h3>
                <ul className="divide-y divide-ligne">
                  {[...interventions]
                    .sort((a, b) => (b.date || '9').localeCompare(a.date || '9'))
                    .map((i) => (
                      <li key={i.id} className="flex items-start justify-between gap-3 py-2">
                        <span>
                          <b>{i.titre}</b>
                          <small className="block text-muet">
                            {i.type} · {i.date ? dateFr(i.date) : 'Date à fixer'}
                          </small>
                          {i.intervenants?.length > 0 && (
                            <small className="block text-muet">
                              Avec {i.intervenants.map((p) => [p.prenom, p.nom].filter(Boolean).join(' ')).join(', ')}
                            </small>
                          )}
                          {i.arriveeLe && (
                            <small className="block font-semibold text-emerald-600">
                              Venue du technicien confirmée le {dateFr(i.arriveeLe.slice(0, 10))} à{' '}
                              {i.arriveeLe.slice(11, 16)}
                            </small>
                          )}
                          {i.evaluation && (
                            <small className="flex items-center gap-1.5 text-muet">
                              Votre note : <Etoiles note={i.evaluation.note} />
                            </small>
                          )}
                          {i.statut === 'Terminée' && i.rapport && (
                            <small className="block whitespace-pre-line">{i.rapport}</small>
                          )}
                        </span>
                        {i.finSignaleeLe && i.statut !== 'Terminée' ? (
                          <Badge ton="alerte">Fin à valider</Badge>
                        ) : (
                          <Badge ton={tonIntervention(i.statut)}>{i.statut}</Badge>
                        )}
                      </li>
                    ))}
                </ul>
              </>
            )}
          </Panneau>
        )}

        {rubrique === 'devis' && (
          <Panneau titre="Mes devis" icone={FileText}>
            {devis.length ? (
              <ul className="space-y-2">
                {[...devis]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((d) => (
                    <li key={d.id}>
                      <details className="group rounded-2xl border border-ligne p-4 open:bg-carte">
                        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                          <span>
                            <b>{d.numero}</b> · {d.objet || 'Devis'}
                            <small className="block text-muet">
                              Du {dateFr(d.date)}
                              {d.statut === 'Envoyé' && d.validite && ` · valable jusqu'au ${dateFr(d.validite)}`}
                            </small>
                          </span>
                          <span className="flex items-center gap-2">
                            <b className="tabular-nums">{fcfa(totalDevis(d))}</b>
                            <Badge ton={tonDevis(d.statut)}>{d.statut}</Badge>
                          </span>
                        </summary>
                        <table className="mt-3 w-full text-sm">
                          <tbody>
                            {d.lignes
                              .filter((l) => l.designation)
                              .map((l, i) => (
                                <tr key={i} className="border-t border-ligne">
                                  <td className="py-1.5">{l.designation}</td>
                                  <td className="py-1.5 text-right text-muet tabular-nums">
                                    {l.quantite} × {fcfa(l.prixUnitaire)}
                                  </td>
                                  <td className="py-1.5 text-right tabular-nums">
                                    {fcfa(l.quantite * l.prixUnitaire)}
                                  </td>
                                </tr>
                              ))}
                            {d.remise > 0 && (
                              <tr className="border-t border-ligne">
                                <td colSpan={2} className="py-1.5">
                                  Remise
                                </td>
                                <td className="py-1.5 text-right tabular-nums">−{fcfa(d.remise)}</td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                        <SuiteDevis code={code} devis={d} recharger={recharger} />
                      </details>
                    </li>
                  ))}
              </ul>
            ) : (
              <Vide>Aucun devis pour le moment.</Vide>
            )}
          </Panneau>
        )}

        {rubrique === 'maintenance' && (
          <Panneau titre="Maintenance de vos équipements" icone={Wrench}>
            <MaintenanceClient
              contrats={contrats}
              client={donnees.client}
              code={code}
              recharger={recharger}
              demanderMaintenance={() => {
                setTypeDemande('maintenance')
                setRubrique('demande')
              }}
            />
          </Panneau>
        )}
      </TransitionOnglet>
    </div>
  )
}

const FREQUENCES_CONTRAT = [1, 2, 3, 4, 6, 12]
const libelleFrequence = (m: number) => (m === 12 ? 'Une fois par an' : m === 1 ? 'Chaque mois' : `Tous les ${m} mois`)

/** Volet Maintenance : contrats du client, demande d'un nouveau contrat, téléchargement une fois validé. */
function MaintenanceClient({
  contrats,
  client,
  code,
  recharger,
  demanderMaintenance,
}: {
  contrats: DonneesEspaceClient['contrats']
  client: DonneesEspaceClient['client']
  code: string
  recharger: () => void
  demanderMaintenance: () => void
}) {
  const [formulaire, setFormulaire] = useState(false)
  const [ouvert, setOuvert] = useState<DonneesEspaceClient['contrats'][number] | null>(null)
  const tries = [...contrats].sort((a, b) => (b.demandeLe ?? '').localeCompare(a.demandeLe ?? ''))
  return (
    <>
      {tries.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {tries.map((c) => (
            <li key={c.id} className="flex flex-col rounded-2xl border border-ligne p-4">
              <div className="flex items-start justify-between gap-2">
                <b className="font-titre text-lg">{c.equipement}</b>
                {c.etat === 'Demandé' ? (
                  <Badge ton="alerte">En vérification</Badge>
                ) : c.etat === 'Refusé' ? (
                  <Badge ton="danger">Non retenue</Badge>
                ) : c.etat === 'Validé' ? (
                  <Badge ton="alerte">À signer</Badge>
                ) : c.etat === 'Signé' ? (
                  <Badge ton="ok">Signé</Badge>
                ) : null}
              </div>
              <small className="block text-muet">
                Entretien {c.frequenceMois === 12 ? 'tous les ans' : `tous les ${c.frequenceMois} mois`}
              </small>
              {c.etat === 'Demandé' ? (
                <p className="mt-2 text-sm text-muet">
                  Demande envoyée le {c.demandeLe ? dateFr(c.demandeLe.slice(0, 10)) : '—'}. Notre équipe vérifie vos
                  besoins et prépare votre contrat : vous serez prévenu ici dès qu’il sera prêt à télécharger.
                </p>
              ) : c.etat === 'Refusé' ? (
                <p className="mt-2 text-sm text-muet">
                  {c.motifRefus || 'Votre demande n’a pas pu être retenue.'} Contactez-nous pour en parler.
                </p>
              ) : (
                <>
                  <p className="mt-2">
                    {c.actif ? (
                      <>
                        Prochaine maintenance : <b>{dateFr(c.prochaineDate)}</b>
                      </>
                    ) : (
                      <Badge>Contrat arrêté</Badge>
                    )}
                  </p>
                  {(c.etat === 'Validé' || c.etat === 'Signé') && (
                    <div className="mt-3">
                      <p className="text-sm text-muet">
                        Contrat N° <b className="text-encre">{c.numero}</b>
                        {c.dateDebut && ` · à partir du ${dateFr(c.dateDebut)}`}
                      </p>
                      <button
                        type="button"
                        onClick={() => setOuvert(c)}
                        className={`mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-5 font-bold text-white hover:opacity-90 ${c.etat === 'Validé' ? 'bg-emerald-600' : 'bg-marque'}`}
                      >
                        {c.etat === 'Validé' ? (
                          <>
                            <PenLine className="size-4" /> Lire et signer le contrat
                          </>
                        ) : (
                          <>
                            <FileText className="size-4" /> Télécharger le contrat signé
                          </>
                        )}
                      </button>
                      <p className="mt-1 text-xs text-muet">
                        {c.etat === 'Validé'
                          ? 'Signé par Cyberlink Afrique. Lisez-le, puis signez en bas du contrat.'
                          : `Signé par les deux parties${c.signatureClient ? ` le ${dateFr(c.signatureClient.le.slice(0, 10))}` : ''}.`}
                      </p>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Vide>Aucun équipement sous contrat de maintenance.</Vide>
      )}

      {formulaire ? (
        <FormulaireContrat
          code={code}
          adresse={client.adresse}
          fermer={() => setFormulaire(false)}
          envoye={() => {
            setFormulaire(false)
            recharger()
          }}
        />
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <Bouton onClick={() => setFormulaire(true)}>Demander un contrat de maintenance</Bouton>
          <Bouton variante="doux" onClick={demanderMaintenance}>
            Demander une maintenance ponctuelle
          </Bouton>
        </div>
      )}

      {ouvert && (
        <ContratImprimable
          contrat={{ note: '', ...ouvert } as ContratMaintenance}
          client={client}
          fermer={() => setOuvert(null)}
          actions={
            ouvert.etat === 'Validé' && ouvert.signatureAdmin ? (
              <SignatureContratClient
                code={code}
                contrat={ouvert}
                signe={() => {
                  setOuvert(null)
                  recharger()
                }}
              />
            ) : undefined
          }
        />
      )}
    </>
  )
}

/** Espace réservé sous le contrat : le client signe sur l'écran après l'avoir lu. */
function SignatureContratClient({
  code,
  contrat,
  signe,
}: {
  code: string
  contrat: DonneesEspaceClient['contrats'][number]
  signe: () => void
}) {
  const [nom, setNom] = useState(contrat.representant ?? '')
  const [qualite, setQualite] = useState(contrat.qualiteRepresentant ?? '')
  const [image, setImage] = useState('')
  const [lu, setLu] = useState(false)
  const [attente, setAttente] = useState(false)
  const [erreur, setErreur] = useState('')
  const [fait, setFait] = useState(false)

  async function signer() {
    if (!image) return setErreur('Signez dans le cadre blanc.')
    if (!lu) return setErreur('Cochez la case « Lu et approuvé ».')
    setAttente(true)
    setErreur('')
    const r = await signerContrat(code, contrat.id, { nom: nom.trim(), qualite: qualite.trim(), image, lu })
    setAttente(false)
    if (r !== true) return setErreur(r.erreur)
    setFait(true)
    setTimeout(signe, 1800)
  }

  if (fait)
    return (
      <div className="flex items-center gap-3 rounded-3xl bg-emerald-600 p-5 text-white shadow-xl">
        <CheckCircle2 className="size-8 flex-none" />
        <p className="font-semibold">
          Merci : le contrat est signé et transmis à Cyberlink Afrique. Vous pouvez maintenant le télécharger.
        </p>
      </div>
    )

  return (
    <div className="rounded-3xl bg-fond p-5 text-encre shadow-2xl sm:p-6">
      <p className="font-titre text-lg font-bold">Signature du client</p>
      <p className="mb-3 text-sm text-muet">
        Lisez entièrement le contrat ci-dessus. En signant, vous acceptez toutes ses conditions : votre signature
        électronique a la même valeur qu’une signature manuscrite.
      </p>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Champ label="Nom et prénom du signataire">
          <input required maxLength={120} className={inputCls} value={nom} onChange={(e) => setNom(e.target.value)} />
        </Champ>
        <Champ label="Qualité (facultatif)">
          <input
            maxLength={80}
            className={inputCls}
            value={qualite}
            placeholder="ex. Directeur, Gérant"
            onChange={(e) => setQualite(e.target.value)}
          />
        </Champ>
      </div>
      <ZoneSignature
        changer={(png) => {
          setImage(png)
          setErreur('')
        }}
      />
      <label className="mt-1 flex cursor-pointer items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-5 flex-none"
          checked={lu}
          onChange={(e) => {
            setLu(e.target.checked)
            setErreur('')
          }}
        />
        <span>
          <b>Lu et approuvé.</b> J’ai lu le contrat de maintenance N° {contrat.numero} et j’en accepte toutes les
          conditions.
        </span>
      </label>
      {erreur && (
        <p role="alert" className="mt-2 text-sm font-semibold text-rose-600">
          {erreur}
        </p>
      )}
      <button
        type="button"
        disabled={attente || nom.trim().length < 2}
        onClick={() => void signer()}
        className="mt-3 inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-emerald-600 px-6 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        <PenLine className="size-4" /> {attente ? 'Envoi…' : 'Signer le contrat'}
      </button>
    </div>
  )
}

/** Formulaire de demande de contrat : ce dont l'équipe a besoin pour établir le contrat. */
function FormulaireContrat({
  code,
  adresse,
  fermer,
  envoye,
}: {
  code: string
  adresse: string
  fermer: () => void
  envoye: () => void
}) {
  const [f, setF] = useState<DemandeContrat>({
    equipement: '',
    equipements: '',
    frequenceMois: 6,
    adresseSite: adresse,
    representant: '',
    qualiteRepresentant: '',
    ifuClient: '',
    rccmClient: '',
    message: '',
  })
  const [attente, setAttente] = useState(false)
  const [erreur, setErreur] = useState('')
  const maj = (champs: Partial<DemandeContrat>) => setF({ ...f, ...champs })

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    setAttente(true)
    setErreur('')
    const r = await demanderContrat(code, { ...f, equipements: f.equipements.trim() || f.equipement })
    setAttente(false)
    if (r !== true) return setErreur(r.erreur)
    envoye()
  }

  return (
    <form onSubmit={(e) => void envoyer(e)} className="mt-5 rounded-2xl border-2 border-marque/30 bg-carte p-4 sm:p-5">
      <h3 className="font-titre text-lg">Demande de contrat de maintenance</h3>
      <p className="mb-3 text-sm text-muet">
        Notre équipe vérifie votre demande et fixe les conditions avec vous. Une fois validé, le contrat est disponible
        ici, prêt à imprimer et à signer.
      </p>
      <Champ label="Objet du contrat">
        <input
          required
          maxLength={120}
          className={inputCls}
          value={f.equipement}
          placeholder="ex. Vidéosurveillance et réseau du bureau"
          onChange={(e) => maj({ equipement: e.target.value })}
        />
      </Champ>
      <Champ label="Équipements à entretenir (un par ligne, avec la quantité)">
        <textarea
          rows={4}
          maxLength={2000}
          className={inputCls}
          value={f.equipements}
          placeholder={'ex.\n8 caméras IP + 1 enregistreur NVR\n1 routeur, 2 switchs, 3 points d’accès wifi'}
          onChange={(e) => maj({ equipements: e.target.value })}
        />
      </Champ>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Champ label="Entretien souhaité">
          <select
            className={inputCls}
            value={f.frequenceMois}
            onChange={(e) => maj({ frequenceMois: Number(e.target.value) })}
          >
            {FREQUENCES_CONTRAT.map((m) => (
              <option key={m} value={m}>
                {libelleFrequence(m)}
              </option>
            ))}
          </select>
        </Champ>
        <Champ label="Adresse du site">
          <input
            maxLength={200}
            className={inputCls}
            value={f.adresseSite}
            onChange={(e) => maj({ adresseSite: e.target.value })}
          />
        </Champ>
        <Champ label="Signataire (nom et prénom)">
          <input
            maxLength={120}
            className={inputCls}
            value={f.representant}
            onChange={(e) => maj({ representant: e.target.value })}
          />
        </Champ>
        <Champ label="Qualité du signataire">
          <input
            maxLength={80}
            className={inputCls}
            value={f.qualiteRepresentant}
            placeholder="ex. Directeur, Gérant, Particulier"
            onChange={(e) => maj({ qualiteRepresentant: e.target.value })}
          />
        </Champ>
        <Champ label="IFU (entreprise, facultatif)">
          <input
            maxLength={40}
            className={inputCls}
            value={f.ifuClient}
            onChange={(e) => maj({ ifuClient: e.target.value })}
          />
        </Champ>
        <Champ label="RCCM (entreprise, facultatif)">
          <input
            maxLength={60}
            className={inputCls}
            value={f.rccmClient}
            onChange={(e) => maj({ rccmClient: e.target.value })}
          />
        </Champ>
      </div>
      <Champ label="Précisions (facultatif)">
        <textarea
          rows={2}
          maxLength={1000}
          className={inputCls}
          value={f.message}
          onChange={(e) => maj({ message: e.target.value })}
        />
      </Champ>
      {erreur && (
        <p role="alert" className="mb-2 text-sm font-semibold text-rose-600">
          {erreur}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Bouton disabled={attente}>{attente ? 'Envoi…' : 'Envoyer ma demande'}</Bouton>
        <Bouton type="button" variante="doux" onClick={fermer}>
          Annuler
        </Bouton>
      </div>
    </form>
  )
}

const ETAPES: StatutDemande[] = STATUTS_DEMANDE.filter((s) => s !== 'Annulée')

const quandLe = (x: string) => `le ${dateFr(x.slice(0, 10))} à ${x.slice(11, 16)}`

/**
 * Fiche(s) de l'intervenant avec, juste à côté, les boutons du client : « Travaux en cours »
 * et « Valider la fin des travaux ». En dessous : dates confirmées et avis.
 */
function ActionsDemande({
  d,
  code,
  recharger,
  children,
}: {
  d: DemandeEspace
  code: string
  recharger: () => void
  children: ReactNode
}) {
  const [attente, setAttente] = useState(false)
  const [erreur, setErreur] = useState('')
  const [confirmerFin, setConfirmerFin] = useState(false)
  const [note, setNote] = useState(0)
  const [commentaire, setCommentaire] = useState('')
  const [merci, setMerci] = useState('')
  const enCours = d.statut === 'En cours'

  async function etape(e: 'en_cours' | 'termine') {
    setAttente(true)
    setErreur('')
    const r = await suiviDemande(code, d.id, e)
    setAttente(false)
    if (r !== true) return setErreur(r.erreur)
    setConfirmerFin(false)
    setMerci(e === 'en_cours' ? 'Début des travaux confirmé.' : 'Fin des travaux confirmée. Merci !')
    recharger()
  }

  async function evaluer() {
    if (!note) return setErreur('Choisissez une note en touchant les étoiles.')
    setAttente(true)
    setErreur('')
    const r = await evaluerDemande(code, d.id, note, commentaire.trim())
    setAttente(false)
    if (r !== true) return setErreur(r.erreur)
    setMerci('Merci pour votre avis !')
    recharger()
  }

  return (
    <>
      <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center">
        <div className={`grid flex-1 gap-2 ${d.intervenants.length > 1 ? 'sm:grid-cols-2' : ''}`}>{children}</div>

        {demandeASuivre(d) && (
          <div className="flex flex-col gap-2 md:w-72">
            {confirmerFin ? (
              <div className="rounded-2xl bg-emerald-500/10 p-3">
                <p className="font-semibold">Les travaux sont-ils entièrement terminés ?</p>
                <p className="text-sm text-muet">La demande sera close.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={attente}
                    onClick={() => void etape('termine')}
                    className="min-h-11 cursor-pointer rounded-full bg-emerald-600 px-4 font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {attente ? 'Envoi…' : 'Oui, c’est terminé'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmerFin(false)}
                    className="min-h-11 cursor-pointer rounded-full border border-ligne px-4 font-semibold text-muet hover:text-encre"
                  >
                    Pas encore
                  </button>
                </div>
              </div>
            ) : (
              <>
                {enCours ? (
                  <p className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-sky-500/10 px-5 font-bold text-sky-700 dark:text-sky-300">
                    <span className="size-2.5 animate-pulse rounded-full bg-sky-500" /> Travaux en cours
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={attente}
                    onClick={() => void etape('en_cours')}
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-sky-600 px-5 font-bold text-white hover:bg-sky-700 disabled:opacity-60"
                  >
                    <Play className="size-4" /> {attente ? 'Envoi…' : 'Travaux en cours'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={attente}
                  onClick={() => setConfirmerFin(true)}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-emerald-600 px-5 font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="size-4" /> Valider la fin des travaux
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {(d.debutLe || d.finLe || demandeAEvaluer(d) || d.evaluation || merci || erreur) && (
        <div className="mt-4 space-y-3 border-t border-ligne pt-4">
          {(d.debutLe || d.finLe) && (
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-emerald-600">
              {d.debutLe && <span>✓ Début des travaux {quandLe(d.debutLe)}</span>}
              {d.finLe && <span>✓ Fin des travaux {quandLe(d.finLe)}</span>}
            </p>
          )}

          {demandeAEvaluer(d) && (
            <div className="rounded-2xl bg-amber-400/10 p-4">
              <p className="font-semibold">Comment s’est passé le travail ?</p>
              <div className="mt-2">
                <ChoixEtoiles
                  valeur={note}
                  changer={(n) => {
                    setNote(n)
                    setErreur('')
                  }}
                />
              </div>
              <label className="mt-1 mb-1 block text-sm font-semibold" htmlFor={`avis-demande-${d.id}`}>
                Un mot sur le technicien (facultatif)
              </label>
              <textarea
                id={`avis-demande-${d.id}`}
                rows={2}
                maxLength={1000}
                value={commentaire}
                onChange={(e) => setCommentaire(e.target.value)}
                placeholder="Ponctualité, propreté, explications…"
                className={inputCls}
              />
              <button
                type="button"
                disabled={attente}
                onClick={() => void evaluer()}
                className="mt-3 min-h-11 cursor-pointer rounded-full bg-amber-500 px-5 font-bold text-white hover:bg-amber-600 disabled:opacity-60"
              >
                {attente ? 'Envoi…' : 'Envoyer mon avis'}
              </button>
            </div>
          )}

          {d.evaluation && (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">Votre avis :</span> <Etoiles note={d.evaluation.note} />
              {d.evaluation.commentaire && <span className="text-muet">« {d.evaluation.commentaire} »</span>}
            </p>
          )}

          {merci && !erreur && (
            <p role="status" className="mt-2 text-sm font-semibold text-emerald-600">
              {merci}
            </p>
          )}
          {erreur && (
            <p role="alert" className="mt-2 text-sm font-semibold text-rose-600">
              {erreur}
            </p>
          )}
        </div>
      )}
    </>
  )
}

/** Une demande du client : où elle en est, et qui s'en occupe. */
function SuiviDemande({ d, code, recharger }: { d: DemandeEspace; code: string; recharger: () => void }) {
  const rang = ETAPES.indexOf(d.statut)
  const titre =
    d.type === 'commande'
      ? 'Commande boutique'
      : `Demande de ${TYPES_DEMANDE[d.type as TypeDemandeClient]?.toLowerCase() ?? 'service'}`
  return (
    <li className="rounded-2xl border border-ligne p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span>
          <b className="font-titre text-lg">{titre}</b>
          <small className="block text-muet">
            Envoyée le {dateFr(d.date.slice(0, 10))}
            {d.datePrevue && !FINIES.includes(d.statut) && ` · prévue le ${dateFr(d.datePrevue)}`}
          </small>
        </span>
        <Badge ton={tonDemande(d.statut)}>{d.statut}</Badge>
      </div>
      {d.message && <p className="mt-2 line-clamp-3 text-sm whitespace-pre-line text-muet">{d.message}</p>}

      {d.statut !== 'Annulée' && (
        <ol aria-label="Avancement" className="mt-4 grid grid-cols-5 gap-1.5">
          {ETAPES.map((e, i) => (
            <li key={e} className="min-w-0">
              <span className="block h-1.5 overflow-hidden rounded-full bg-ligne">
                <motion.span
                  className="block h-full rounded-full bg-marque"
                  initial={{ width: 0 }}
                  animate={{ width: i <= rang ? '100%' : 0 }}
                  transition={{ duration: 0.5, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                />
              </span>
              <small
                className={`mt-1 block truncate text-[11px] sm:text-xs ${i === rang ? 'font-bold text-marque' : i < rang ? 'text-encre' : 'text-muet'}`}
              >
                {e}
              </small>
            </li>
          ))}
        </ol>
      )}

      {d.reponse && (
        <p className="mt-4 rounded-xl bg-marque-doux px-4 py-3 text-sm whitespace-pre-line text-encre">
          <b className="block text-marque">Message de notre équipe</b>
          {d.reponse}
        </p>
      )}

      {d.intervenants.length ? (
        <ActionsDemande d={d} code={code} recharger={recharger}>
          {d.intervenants.map((p, i) => (
            <CarteIntervenant key={i} p={p} />
          ))}
        </ActionsDemande>
      ) : (
        !FINIES.includes(d.statut) && (
          <p className="mt-4 flex items-center gap-2 text-sm text-muet">
            <UserRound className="size-4" /> Un membre de l’équipe va bientôt être désigné pour votre demande.
          </p>
        )
      )}
    </li>
  )
}

const nomsIntervenants = (i: DonneesEspaceClient['interventions'][number]) =>
  i.intervenants.map((p) => [p.prenom, p.nom].filter(Boolean).join(' ')).join(', ')

/**
 * Suivi du travail par le client : il indique que le technicien travaille (« En cours »)
 * puis que le travail est fini (« Terminé »).
 */
function SuiviTravaux({
  code,
  i,
  recharger,
}: {
  code: string
  i: DonneesEspaceClient['interventions'][number]
  recharger: () => void
}) {
  const [attente, setAttente] = useState(false)
  const [erreur, setErreur] = useState('')
  const [confirmerFin, setConfirmerFin] = useState(false)
  const [fait, setFait] = useState<'' | 'en_cours' | 'termine'>('')
  useEffect(() => {
    const ouvrir = (e: Event) => {
      if ((e as CustomEvent<number>).detail === i.id) setConfirmerFin(true)
    }
    addEventListener('suivi-confirmer-fin', ouvrir)
    return () => removeEventListener('suivi-confirmer-fin', ouvrir)
  }, [i.id])
  const enCours = Boolean(i.arriveeLe) || fait === 'en_cours'
  const plusieurs = i.intervenants.length > 1

  async function indiquer(etape: 'en_cours' | 'termine') {
    setAttente(true)
    setErreur('')
    const r = await suiviTravaux(code, i.id, etape)
    setAttente(false)
    if (r !== true) return setErreur(r.erreur)
    setFait(etape)
    setConfirmerFin(false)
    setTimeout(recharger, etape === 'termine' ? 1500 : 400)
  }

  if (fait === 'termine')
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex items-center gap-3 rounded-3xl bg-emerald-600 p-5 text-white shadow-xl"
      >
        <CheckCircle2 className="size-8 flex-none" />
        <p className="font-semibold">Merci : le travail est indiqué comme terminé. Vous pouvez maintenant l’évaluer.</p>
      </motion.div>
    )

  const etapes: [string, boolean][] = [
    ['Prévu', true],
    ['En cours', enCours],
    ['Terminé', false],
  ]

  return (
    <motion.article
      id={`suivi-${i.id}`}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="scroll-mt-4 rounded-3xl border-2 border-sky-400 bg-fond p-5 shadow-xl sm:p-6"
    >
      <p className="text-sm font-bold text-sky-600">Suivi du travail</p>
      <h2 className="mt-1 font-titre text-xl">{i.titre}</h2>
      <p className="mt-1 text-muet">
        {enCours
          ? `${nomsIntervenants(i)} ${plusieurs ? 'travaillent' : 'travaille'} chez vous depuis ${
              i.arriveeLe ? `le ${dateFr(i.arriveeLe.slice(0, 10))} à ${i.arriveeLe.slice(11, 16)}` : 'maintenant'
            }. Quand tout est fini, indiquez « Terminé ».`
          : `${nomsIntervenants(i)} ${plusieurs ? 'doivent venir' : 'doit venir'} chez vous${
              i.date ? ` le ${dateFr(i.date)}${i.heure ? ` à ${i.heure}` : ''}` : ''
            }. Indiquez « En cours » dès que le travail commence.`}
      </p>

      <ol className="mt-4 flex items-center gap-2" aria-label="Avancement">
        {etapes.map(([libelle, ok], k) => (
          <li key={libelle} className="flex flex-1 items-center gap-2">
            <span
              className={`grid size-7 flex-none place-items-center rounded-full text-xs font-bold ${
                ok ? 'bg-sky-600 text-white' : 'bg-carte text-muet ring-1 ring-ligne'
              }`}
            >
              {ok ? '✓' : k + 1}
            </span>
            <span className={`text-sm font-semibold whitespace-nowrap ${ok ? 'text-encre' : 'text-muet'}`}>
              {libelle}
            </span>
            {k < etapes.length - 1 && <span className={`h-0.5 flex-1 rounded ${ok ? 'bg-sky-600' : 'bg-ligne'}`} />}
          </li>
        ))}
      </ol>

      {confirmerFin ? (
        <div className="mt-4 rounded-2xl bg-emerald-500/10 p-4">
          <p className="font-semibold">Le travail est-il entièrement terminé ?</p>
          <p className="text-sm text-muet">Vérifiez que tout fonctionne : l’intervention sera close.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={attente}
              onClick={() => void indiquer('termine')}
              className="min-h-11 cursor-pointer rounded-full bg-emerald-600 px-5 font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {attente ? 'Envoi…' : 'Oui, c’est terminé'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmerFin(false)}
              className="min-h-11 cursor-pointer rounded-full border border-ligne px-5 font-semibold text-muet hover:text-encre"
            >
              Pas encore
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {!enCours && (
            <button
              type="button"
              disabled={attente}
              onClick={() => void indiquer('en_cours')}
              className="min-h-11 cursor-pointer rounded-full bg-sky-600 px-5 font-bold text-white hover:bg-sky-700 disabled:opacity-60"
            >
              {attente ? 'Envoi…' : 'En cours : le technicien est là'}
            </button>
          )}
          <button
            type="button"
            disabled={attente}
            onClick={() => setConfirmerFin(true)}
            className={`min-h-11 cursor-pointer rounded-full px-5 font-bold disabled:opacity-60 ${
              enCours
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-500/10'
            }`}
          >
            Terminé
          </button>
        </div>
      )}
      {erreur && (
        <p role="alert" className="mt-2 text-sm font-semibold text-rose-600">
          {erreur}
        </p>
      )}
    </motion.article>
  )
}

/** Une fois le travail terminé, le client note le technicien (1 à 5 étoiles) et peut laisser un mot. */
function EvaluationTechnicien({
  code,
  i,
  recharger,
}: {
  code: string
  i: DonneesEspaceClient['interventions'][number]
  recharger: () => void
}) {
  const [note, setNote] = useState(0)
  const [commentaire, setCommentaire] = useState('')
  const [attente, setAttente] = useState(false)
  const [erreur, setErreur] = useState('')
  const [fait, setFait] = useState(false)

  async function envoyer() {
    if (!note) return setErreur('Choisissez une note en touchant les étoiles.')
    setAttente(true)
    setErreur('')
    const r = await evaluerTechnicien(code, i.id, note, commentaire.trim())
    setAttente(false)
    if (r !== true) return setErreur(r.erreur)
    setFait(true)
    setTimeout(recharger, 1800)
  }

  if (fait)
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex items-center gap-3 rounded-3xl bg-amber-500 p-5 text-white shadow-xl"
      >
        <Etoiles note={note} taille="size-6" />
        <p className="font-semibold">Merci pour votre avis !</p>
      </motion.div>
    )

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-3xl border-2 border-amber-400 bg-fond p-5 shadow-xl sm:p-6"
    >
      <p className="text-sm font-bold text-amber-600">Évaluez votre technicien</p>
      <h2 className="mt-1 font-titre text-xl">{i.titre}</h2>
      <p className="mt-1 text-muet">
        Comment s’est passé le travail de <b className="text-encre">{nomsIntervenants(i)}</b> ?
      </p>
      <div className="mt-3">
        <ChoixEtoiles
          valeur={note}
          changer={(n) => {
            setNote(n)
            setErreur('')
          }}
        />
      </div>
      <label className="mt-2 mb-1 block text-sm font-semibold" htmlFor={`avis-${i.id}`}>
        Un mot sur le technicien (facultatif)
      </label>
      <textarea
        id={`avis-${i.id}`}
        rows={2}
        maxLength={1000}
        value={commentaire}
        onChange={(e) => setCommentaire(e.target.value)}
        placeholder="Ponctualité, propreté, explications…"
        className={inputCls}
      />
      <div className="mt-3">
        <button
          type="button"
          disabled={attente}
          onClick={() => void envoyer()}
          className="min-h-11 cursor-pointer rounded-full bg-amber-500 px-5 font-bold text-white hover:bg-amber-600 disabled:opacity-60"
        >
          {attente ? 'Envoi…' : 'Envoyer mon avis'}
        </button>
      </div>
      {erreur && (
        <p role="alert" className="mt-2 text-sm font-semibold text-rose-600">
          {erreur}
        </p>
      )}
    </motion.article>
  )
}

/** Fiche de la personne qui s'occupe du client : nom, prénom, contact et qualité. */
/** Fin des travaux signalée par le technicien : le client la valide ou signale un problème. */
function ValidationFin({
  code,
  i,
  recharger,
}: {
  code: string
  i: DonneesEspaceClient['interventions'][number]
  recharger: () => void
}) {
  const [probleme, setProbleme] = useState(false)
  const [message, setMessage] = useState('')
  const [attente, setAttente] = useState(false)
  const [erreur, setErreur] = useState('')
  const [fait, setFait] = useState<'' | 'valide' | 'probleme'>('')

  async function envoyer(decision: 'valider' | 'probleme') {
    setAttente(true)
    setErreur('')
    const r = await validerFinTravaux(code, i.id, decision, message.trim())
    setAttente(false)
    if (r !== true) return setErreur(r.erreur)
    setFait(decision === 'valider' ? 'valide' : 'probleme')
    setTimeout(recharger, 1800)
  }

  if (fait)
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex items-center gap-3 rounded-3xl bg-emerald-600 p-5 text-white shadow-xl"
      >
        <CheckCircle2 className="size-8 flex-none" />
        <p className="font-semibold">
          {fait === 'valide'
            ? 'Merci : la fin des travaux est validée.'
            : 'Message envoyé : le technicien revient vers vous.'}
        </p>
      </motion.div>
    )

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-3xl border-2 border-amber-400 bg-fond p-5 shadow-xl sm:p-6"
    >
      <p className="text-sm font-bold text-amber-600">Fin des travaux à valider</p>
      <h2 className="mt-1 font-titre text-xl">{i.titre}</h2>
      <p className="mt-1 text-muet">
        {i.intervenants.length
          ? `${i.intervenants.map((p) => [p.prenom, p.nom].filter(Boolean).join(' ')).join(', ')} a terminé le travail`
          : 'Le technicien a terminé le travail'}
        {i.finSignaleeLe && ` le ${dateFr(i.finSignaleeLe.slice(0, 10))} à ${i.finSignaleeLe.slice(11, 16)}`}. Vérifiez
        que tout fonctionne, puis confirmez.
      </p>
      {i.rapport && (
        <div className="mt-3 rounded-2xl bg-carte p-3 text-sm">
          <b className="block text-muet">Compte rendu du technicien</b>
          <p className="whitespace-pre-line">{i.rapport}</p>
        </div>
      )}
      {probleme && (
        <div className="mt-3">
          <label className="mb-1 block text-sm font-semibold" htmlFor={`probleme-${i.id}`}>
            Qu’est-ce qui ne va pas ?
          </label>
          <textarea
            id={`probleme-${i.id}`}
            rows={2}
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className={inputCls}
          />
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {!probleme ? (
          <>
            <button
              type="button"
              disabled={attente}
              onClick={() => void envoyer('valider')}
              className="min-h-11 cursor-pointer rounded-full bg-emerald-600 px-5 font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {attente ? 'Envoi…' : 'Je valide la fin des travaux'}
            </button>
            <button
              type="button"
              onClick={() => setProbleme(true)}
              className="min-h-11 cursor-pointer rounded-full border border-ligne px-5 font-semibold text-muet hover:text-encre"
            >
              Il reste un problème
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={attente || !message.trim()}
              onClick={() => void envoyer('probleme')}
              className="min-h-11 cursor-pointer rounded-full bg-rose-600 px-5 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {attente ? 'Envoi…' : 'Envoyer au technicien'}
            </button>
            <button
              type="button"
              onClick={() => setProbleme(false)}
              className="min-h-11 cursor-pointer rounded-full px-4 font-semibold text-muet"
            >
              Retour
            </button>
          </>
        )}
      </div>
      {erreur && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {erreur}
        </p>
      )}
    </motion.article>
  )
}

/** Sous un devis : l'accepter ou le refuser, puis voir le technicien qui viendra. */
function SuiteDevis({
  code,
  devis: d,
  recharger,
}: {
  code: string
  devis: DonneesEspaceClient['devis'][number]
  recharger: () => void
}) {
  const [etape, setEtape] = useState<'choix' | 'accepter' | 'refuser'>('choix')
  const [motif, setMotif] = useState('')
  const [attente, setAttente] = useState(false)
  const [erreur, setErreur] = useState('')
  const [equipe, setEquipe] = useState<Intervenant[] | null>(null)
  const expire = Boolean(d.validite && d.validite < jour())

  async function repondre(decision: 'Accepté' | 'Refusé') {
    setAttente(true)
    setErreur('')
    const r = await repondreDevis(code, d.id, decision, decision === 'Refusé' ? motif.trim() : '')
    setAttente(false)
    if ('erreur' in r) return setErreur(r.erreur)
    if (decision === 'Accepté') setEquipe(r.intervenants)
    // Rechargement discret : statut du devis, tuiles et « Mes demandes » à jour.
    recharger()
  }

  const intervenants = equipe ?? d.intervenants ?? []
  if (equipe !== null || d.statut === 'Accepté')
    return (
      <div className="mt-4 border-t border-ligne pt-4">
        <p className="mb-3 flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="size-5" /> Devis accepté
          {d.reponseClient && ` le ${dateFr(d.reponseClient.le.slice(0, 10))}`}
        </p>
        {(d.travail || equipe !== null) && (
          <p className="mb-3">
            Travail :{' '}
            {d.travail === 'À valider' ? (
              <Badge ton="alerte">Fin à valider (en haut de la page)</Badge>
            ) : (
              <Badge ton={tonIntervention(d.travail ?? 'En cours')}>
                {(d.travail ?? 'En cours') === 'Terminée' ? 'Terminé' : (d.travail ?? 'En cours')}
              </Badge>
            )}
          </p>
        )}
        {intervenants.length ? (
          <>
            <p className="mb-2 text-sm text-muet">
              {d.travail === 'Terminée'
                ? 'Travail réalisé par :'
                : `${intervenants.length > 1 ? 'Vos techniciens :' : 'Votre technicien :'} il vous appellera pour fixer la date.`}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {intervenants.map((p, i) => (
                <CarteIntervenant key={i} p={p} />
              ))}
            </div>
          </>
        ) : (
          <p className="text-sm text-muet">Nous vous confions un technicien très vite : il vous appellera.</p>
        )}
      </div>
    )
  if (d.statut === 'Refusé')
    return d.reponseClient ? (
      <p className="mt-4 border-t border-ligne pt-4 text-sm text-muet">
        Vous avez refusé ce devis le {dateFr(d.reponseClient.le.slice(0, 10))}.
        {d.reponseClient.message && ` Motif : « ${d.reponseClient.message} »`}
      </p>
    ) : null
  if (d.statut !== 'Envoyé') return null
  if (expire)
    return (
      <p className="mt-4 border-t border-ligne pt-4 text-sm text-muet">
        Ce devis n’est plus valable depuis le {dateFr(d.validite)}. Écrivez-nous pour le mettre à jour.
      </p>
    )

  return (
    <div className="mt-4 border-t border-ligne pt-4">
      {etape === 'choix' && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setEtape('accepter')}
            className="min-h-11 cursor-pointer rounded-full bg-emerald-600 px-5 font-bold text-white hover:bg-emerald-700"
          >
            J’accepte ce devis
          </button>
          <button
            type="button"
            onClick={() => setEtape('refuser')}
            className="min-h-11 cursor-pointer rounded-full border border-ligne px-5 font-semibold text-muet hover:text-encre"
          >
            Je refuse
          </button>
        </div>
      )}
      {etape === 'accepter' && (
        <div className="rounded-2xl bg-emerald-500/10 p-4">
          <p className="mb-3">
            Vous acceptez le devis <b>{d.numero}</b> pour <b className="tabular-nums">{fcfa(totalDevis(d))}</b>. Un
            technicien vous est confié tout de suite.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={attente}
              onClick={() => void repondre('Accepté')}
              className="min-h-11 cursor-pointer rounded-full bg-emerald-600 px-5 font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {attente ? 'Envoi…' : 'Confirmer'}
            </button>
            <button
              type="button"
              onClick={() => setEtape('choix')}
              className="min-h-11 cursor-pointer rounded-full px-4 font-semibold text-muet"
            >
              Retour
            </button>
          </div>
        </div>
      )}
      {etape === 'refuser' && (
        <div className="rounded-2xl bg-carte p-4">
          <label className="mb-1 block text-sm font-semibold" htmlFor={`motif-${d.id}`}>
            Pourquoi ? (facultatif, cela nous aide à vous refaire une offre)
          </label>
          <textarea
            id={`motif-${d.id}`}
            rows={2}
            maxLength={1000}
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
            className={inputCls}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={attente}
              onClick={() => void repondre('Refusé')}
              className="min-h-11 cursor-pointer rounded-full bg-rose-600 px-5 font-bold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {attente ? 'Envoi…' : 'Refuser le devis'}
            </button>
            <button
              type="button"
              onClick={() => setEtape('choix')}
              className="min-h-11 cursor-pointer rounded-full px-4 font-semibold text-muet"
            >
              Retour
            </button>
          </div>
        </div>
      )}
      {erreur && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {erreur}
        </p>
      )}
    </div>
  )
}

function CarteIntervenant({ p }: { p: Intervenant }) {
  const initiales = `${p.prenom[0] ?? ''}${p.nom[0] ?? ''}`.toUpperCase() || '?'
  return (
    <div className="flex gap-3 rounded-2xl bg-carte p-3">
      <span className="grid size-12 flex-none place-items-center rounded-full bg-gradient-to-br from-marque to-accent font-titre text-lg font-bold text-white">
        {initiales}
      </span>
      <dl className="grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
        <dt className="text-muet">Nom</dt>
        <dd className="truncate font-semibold">{p.nom || '—'}</dd>
        <dt className="text-muet">Prénom</dt>
        <dd className="truncate font-semibold">{p.prenom || '—'}</dd>
        <dt className="text-muet">Qualité</dt>
        <dd className="truncate">{p.poste || 'Membre de l’équipe'}</dd>
        <dt className="text-muet">Contact</dt>
        <dd className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {p.telephone ? (
            <>
              <a
                href={`tel:${p.telephone.replace(/\s/g, '')}`}
                className="flex items-center gap-1 font-semibold text-marque"
              >
                <Phone className="size-3.5" /> {p.telephone}
              </a>
              <a
                href={lienWhatsapp(p.telephone, `Bonjour ${p.prenom || p.nom}, je vous écris au sujet de ma demande.`)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400"
              >
                <MessageCircle className="size-3.5" /> WhatsApp
              </a>
            </>
          ) : (
            '—'
          )}
        </dd>
      </dl>
    </div>
  )
}
