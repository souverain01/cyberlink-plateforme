import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { TransitionOnglet } from '../components/TransitionOnglet'
import { CartePosition } from '../components/Localisation'
import { lienItineraire } from '../lib/localisation'
import { FondDefilant } from '../components/FondPhotos'
import { PHOTOS_TERRAIN } from '../lib/terrain'
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  Hourglass,
  ListChecks,
  LogOut,
  MapPin,
  PenLine,
  Phone,
  Play,
  UserRound,
  Wrench,
  type LucideIcon,
  KeyRound,
} from 'lucide-react'
import { ETATS_FINAUX, POSTES_MEMBRE, db, type Position, type StatutTache, type Tache } from '../lib/db'
import { dateFr, decaler, jour, nomDuJour, numeroCompteRendu, texte } from '../lib/format'
import { inputCls } from '../lib/styles'
import { tonTache } from '../lib/statuts'
import { supabase, type Session } from '../lib/enLigne'
import { MDP_MIN, creerMotDePasse, seConnecter, seDeconnecter } from '../lib/compte'
import { FormulaireCode, MonCompte, MotDePasseOublie } from '../components/AccesCompte'
import { ChampOtp } from '../components/Otp'
import { envoyerOtp } from '../lib/otp'
import { BoutonGoogle } from '../components/BoutonGoogle'
import { useGoogle } from '../lib/google'
import {
  chargerMonEspace,
  demanderInscription,
  espaceLocal,
  majTache,
  oublierEspaceMembre,
  alertesMembre,
  majIntervention,
  enregistrerConstat,
  envoyerCompteRendu,
  type DonneesMembre,
  type InterventionMembre,
  type EtatMembre,
} from '../lib/espaceMembre'
import { Badge, Bouton, Champ, Vide } from '../components/ui'
import { Cloche } from '../components/Cloche'
import { Etoiles } from '../components/Etoiles'
import { ZoneSignature } from '../components/Signature'
import { CompteRenduImprimable } from '../components/CompteRenduImprimable'
import { tonIntervention } from '../lib/statuts'
import type { StatutIntervention } from '../lib/db'

const CONTENU = 'mx-auto max-w-[1100px] px-[max(4vw,16px)]'

/** Session en ligne, sans lancer la synchronisation complète (réservée à l'espace de gestion). */
function useSessionMembre(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null)
  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  return session
}

/**
 * Espace membre : les techniciens, commerciaux et stagiaires s'inscrivent,
 * puis, une fois validés par l'administrateur, consultent leurs tâches et leur planning.
 */
export default function EspaceMembre() {
  const session = useSessionMembre()
  const [etat, setEtat] = useState<EtatMembre | 'chargement' | 'erreur'>('chargement')
  const email = session?.user.email ?? ''

  const recharger = useCallback(() => {
    if (!supabase || !email) return
    chargerMonEspace()
      .then(setEtat)
      .catch(() => setEtat('erreur'))
  }, [email])

  useEffect(() => {
    document.title = 'Espace membre'
    recharger()
  }, [recharger])

  const donnees = typeof etat === 'object' && 'espace' in etat ? etat.espace : null
  const [onglet, setOnglet] = useState<Onglet>('taches')
  const alertes = useMemo(() => (donnees ? alertesMembre(donnees) : undefined), [donnees])

  // Les nouveaux travaux arrivent sans recharger la page : relecture toutes les 30 secondes
  // et dès que la personne revient sur l'application.
  const actif = Boolean(donnees)
  useEffect(() => {
    if (!actif) return
    const intervalle = setInterval(recharger, 30_000)
    const retour = () => document.visibilityState === 'visible' && recharger()
    document.addEventListener('visibilitychange', retour)
    return () => {
      clearInterval(intervalle)
      document.removeEventListener('visibilitychange', retour)
    }
  }, [actif, recharger])
  const titre = donnees ? `Bonjour ${donnees.membre.nom.split(' ')[0]}` : 'Espace membre'

  let contenu: ReactNode
  if (!supabase) contenu = <ModeLocal />
  else if (session === undefined) contenu = <Chargement />
  else if (!session) contenu = <Acces />
  else if (etat === 'chargement') contenu = <Chargement />
  else if (etat === 'erreur')
    contenu = (
      <Panneau titre="Connexion impossible" icone={Hourglass}>
        <p className="text-muet">Impossible de joindre le serveur. Vérifiez votre connexion Internet.</p>
        <Bouton className="mt-4" onClick={recharger}>
          Réessayer
        </Bouton>
      </Panneau>
    )
  else if ('espace' in etat)
    contenu = <Espace donnees={etat.espace} email={email} recharger={recharger} onglet={onglet} setOnglet={setOnglet} />
  else if (!etat.inscription || etat.inscription.statut === 'Refusée')
    contenu = <FormulaireInscription email={email} refusee={Boolean(etat.inscription)} fini={recharger} />
  else contenu = <EnAttente nom={etat.inscription.nom} recharger={recharger} />

  return (
    <div className="min-h-dvh bg-carte pb-16">
      <header className="relative isolate overflow-hidden bg-nuit pb-24 text-white">
        <FondDefilant photos={PHOTOS_TERRAIN} />
        <motion.div
          aria-hidden
          className="absolute -top-32 -left-32 -z-10 size-[420px] rounded-full bg-violet-500/40 blur-[110px]"
          animate={{ x: [0, 50, 0], y: [0, 30, 0] }}
          transition={{ duration: 14, repeat: Infinity }}
        />
        <motion.div
          aria-hidden
          className="absolute -right-24 bottom-0 -z-10 size-[340px] rounded-full bg-emerald-400/25 blur-[100px]"
          animate={{ x: [0, -40, 0] }}
          transition={{ duration: 11, repeat: Infinity }}
        />
        <div className={`${CONTENU} flex items-center justify-between gap-4 py-4`}>
          <a href="#/" className="rounded-xl bg-white px-2 py-1 shadow-lg shadow-black/10">
            <img src="logo.png" alt="Cyberlink Afrique" className="h-10 w-auto" />
          </a>
          <div className="flex items-center gap-2">
            {donnees && (
              <Cloche
                alertes={alertes}
                cle={`membre:${email}`}
                sombre
                quandChoisi={(a) => {
                  setOnglet(a.genre === 'rdv' ? 'planning' : 'taches')
                  document.querySelector('main')?.scrollIntoView({ behavior: 'smooth' })
                }}
              />
            )}
            {session && (
              <button
                onClick={() => {
                  oublierEspaceMembre()
                  void seDeconnecter()
                }}
                className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white"
              >
                <LogOut className="size-4" /> <span className="max-sm:sr-only">Se déconnecter</span>
              </button>
            )}
            <a
              href="#/"
              className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="size-4" /> <span className="max-sm:sr-only">Le site</span>
            </a>
          </div>
        </div>
        <div className={`${CONTENU} pt-8`}>
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-2 inline-flex items-center gap-2 text-sm font-bold tracking-widest text-emerald-300 uppercase"
          >
            <span className="h-0.5 w-8 rounded bg-emerald-300" /> Espace membre
          </motion.p>
          <motion.h1
            key={titre}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="font-titre text-[clamp(2rem,5vw,3.2rem)] leading-tight font-extrabold"
          >
            {titre}
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="mt-2 max-w-2xl text-lg text-white/70"
          >
            {donnees
              ? `${donnees.membre.poste} · vos tâches et votre planning, mis à jour par l’administrateur.`
              : 'Techniciens, commerciaux, stagiaires : inscrivez-vous pour recevoir vos tâches et votre planning.'}
          </motion.p>
        </div>
      </header>
      <main className={`${CONTENU} relative z-10 -mt-14`}>{contenu}</main>
    </div>
  )
}

function Chargement() {
  return (
    <div className="grid place-items-center rounded-3xl bg-fond py-20 shadow-xl">
      <motion.div
        className="size-10 rounded-full border-4 border-marque/20 border-t-marque"
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }}
      />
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
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-3xl bg-fond p-6 shadow-xl shadow-nuit/5 sm:p-7 ${className}`}
    >
      <h2 className="mb-4 flex items-center gap-2.5 font-titre text-xl">
        <span className="grid size-10 place-items-center rounded-xl bg-marque-doux text-marque">
          <Icone className="size-5" />
        </span>
        {titre}
      </h2>
      {children}
    </motion.section>
  )
}

/** Connexion, ou création du compte puis demande d'inscription. */
function Acces() {
  const [mode, setMode] = useState<'connexion' | 'inscription'>('connexion')
  const [erreur, setErreur] = useState('')
  const [info, setInfo] = useState('')
  const [attente, setAttente] = useState(false)
  const google = useGoogle()
  const [motDePasse, setMotDePasse] = useState(false)
  // Mot de passe oublié, ou code de connexion donné par l'administrateur.
  const [secours, setSecours] = useState<{ ecran: 'oubli' | 'code'; email: string } | null>(null)
  // Inscription : le code de vérification a été envoyé à cette adresse.
  const [otp, setOtp] = useState<{ email: string; mdp: string; masque: string } | null>(null)

  async function demanderCode(email: string, mdp: string) {
    const r = await envoyerOtp(email, 'membre')
    if ('erreur' in r) setErreur(r.erreur)
    else setOtp({ email, mdp, masque: r.masque })
  }

  async function valider(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const email = texte(f.get('email')).toLowerCase()
    const mdp = String(f.get('motDePasse') ?? '')
    setAttente(true)
    setErreur('')
    setInfo('')
    if (mode === 'connexion') setErreur((await seConnecter(email, mdp)) ?? '')
    else if (otp) setErreur((await creerMotDePasse(otp.email, otp.mdp, undefined, texte(f.get('otp')))) ?? '')
    else if (mdp !== String(f.get('confirmation') ?? '')) setErreur('Les deux mots de passe sont différents.')
    else if (mdp.length < MDP_MIN) setErreur(`Le mot de passe doit faire au moins ${MDP_MIN} caractères.`)
    else {
      // Les informations sont gardées le temps de confirmer l'e-mail, puis envoyées à la connexion.
      sessionStorage.setItem(
        'inscription-membre',
        JSON.stringify({
          nom: texte(f.get('nom')),
          telephone: texte(f.get('telephone')),
          poste: texte(f.get('poste')),
        }),
      )
      // Le compte est créé une fois le code reçu par e-mail saisi.
      await demanderCode(email, mdp)
    }
    setAttente(false)
  }

  if (google === undefined) return <Chargement />
  if (secours)
    return (
      <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Panneau
          titre={secours.ecran === 'oubli' ? 'Mot de passe oublié' : 'J’ai un code de connexion'}
          icone={KeyRound}
        >
          <div className="max-w-md">
            {secours.ecran === 'oubli' ? (
              <MotDePasseOublie
                retour={() => setSecours(null)}
                versCode={(email) => setSecours({ ecran: 'code', email })}
              />
            ) : (
              <FormulaireCode email={secours.email} retour={() => setSecours(null)} />
            )}
          </div>
        </Panneau>
        <Explication />
      </div>
    )
  if (google && !motDePasse)
    return (
      <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Panneau titre="Me connecter ou m’inscrire" icone={UserRound}>
          <p className="mb-5 text-muet">
            Utilisez votre compte Google. À la première connexion, vous indiquez votre nom, votre téléphone et votre
            poste, puis l’administrateur valide votre accès.
          </p>
          <div className="max-w-sm">
            <BoutonGoogle clientId={google} texte="continue_with" quandErreur={setErreur} />
          </div>
          {erreur && (
            <p role="alert" className="mt-3 text-sm text-danger">
              {erreur}
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              setMotDePasse(true)
              setErreur('')
            }}
            className="mt-5 min-h-11 cursor-pointer text-sm font-semibold text-muet hover:text-marque"
          >
            J’ai un compte avec mot de passe
          </button>
        </Panneau>
        <Explication />
      </div>
    )

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.3fr_1fr]">
      <Panneau titre={mode === 'connexion' ? 'Me connecter' : 'Créer mon compte'} icone={UserRound}>
        <div role="tablist" className="relative mb-5 grid grid-cols-2 rounded-full bg-carte p-1">
          {(['connexion', 'inscription'] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m)
                setErreur('')
              }}
              className={`relative min-h-10 cursor-pointer rounded-full text-sm font-bold ${mode === m ? 'text-white' : 'text-muet'}`}
            >
              {mode === m && (
                <motion.span layoutId="onglet-membre" className="absolute inset-0 rounded-full bg-marque" />
              )}
              <span className="relative">{m === 'connexion' ? 'Connexion' : 'Inscription'}</span>
            </button>
          ))}
        </div>
        <form onSubmit={valider}>
          {mode === 'inscription' && otp ? (
            <ChampOtp
              masque={otp.masque}
              renvoyer={() => demanderCode(otp.email, otp.mdp)}
              modifier={() => {
                setOtp(null)
                setErreur('')
              }}
            />
          ) : (
            <>
              <AnimatePresence initial={false}>
                {mode === 'inscription' && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <ChampsIdentite />
                  </motion.div>
                )}
              </AnimatePresence>
              <Champ label="E-mail">
                <input name="email" type="email" autoComplete="username" required className={inputCls} />
              </Champ>
              <Champ label="Mot de passe">
                <input
                  name="motDePasse"
                  type="password"
                  autoComplete={mode === 'inscription' ? 'new-password' : 'current-password'}
                  minLength={mode === 'inscription' ? MDP_MIN : undefined}
                  required
                  className={inputCls}
                />
              </Champ>
              {mode === 'inscription' && (
                <Champ label="Retapez le mot de passe">
                  <input
                    name="confirmation"
                    type="password"
                    autoComplete="new-password"
                    required
                    className={inputCls}
                  />
                </Champ>
              )}
            </>
          )}
          {info && (
            <p role="status" className="mb-3 rounded-xl bg-marque-doux p-3 text-sm text-marque">
              {info}
            </p>
          )}
          {erreur && (
            <p role="alert" className="mb-3 text-sm text-danger">
              {erreur}
            </p>
          )}
          <Bouton className="w-full rounded-full py-3" disabled={attente}>
            {attente
              ? 'Patientez…'
              : mode === 'connexion'
                ? 'Ouvrir mon espace'
                : otp
                  ? 'Valider et envoyer mon inscription'
                  : 'Recevoir mon code par e-mail'}
          </Bouton>
        </form>
        {mode === 'connexion' && (
          <div className="mt-3 flex flex-wrap justify-center gap-x-5">
            <button
              type="button"
              onClick={() => setSecours({ ecran: 'oubli', email: '' })}
              className="min-h-11 cursor-pointer text-sm font-semibold text-muet hover:text-marque"
            >
              Mot de passe oublié ?
            </button>
            <button
              type="button"
              onClick={() => setSecours({ ecran: 'code', email: '' })}
              className="min-h-11 cursor-pointer text-sm font-semibold text-marque"
            >
              J’ai un code de connexion
            </button>
          </div>
        )}
        {google && (
          <button
            type="button"
            onClick={() => setMotDePasse(false)}
            className="mt-4 min-h-11 w-full cursor-pointer text-sm font-semibold text-marque"
          >
            Revenir à la connexion avec Google
          </button>
        )}
      </Panneau>
      <Explication />
    </div>
  )
}

function ChampsIdentite({ email }: { email?: string }) {
  return (
    <>
      <Champ label="Nom complet">
        <input name="nom" required maxLength={120} autoComplete="name" className={inputCls} />
      </Champ>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Champ label="Téléphone">
          <input name="telephone" type="tel" required maxLength={40} autoComplete="tel" className={inputCls} />
        </Champ>
        <Champ label="Poste">
          <select name="poste" className={inputCls} defaultValue="Technicien">
            {POSTES_MEMBRE.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Champ>
      </div>
      {email !== undefined && (
        <Champ label="E-mail">
          <input name="email" type="email" required defaultValue={email} className={inputCls} />
        </Champ>
      )}
    </>
  )
}

function Explication() {
  const etapes: [LucideIcon, string, string][] = [
    [UserRound, 'Inscrivez-vous', 'Nom, téléphone et poste : technicien, commercial ou stagiaire.'],
    [Hourglass, 'Validation', 'L’administrateur vérifie et valide votre inscription.'],
    [ListChecks, 'Vos tâches', 'Recevez vos missions, indiquez l’avancement et votre compte rendu.'],
    [CalendarDays, 'Votre planning', 'Tâches, interventions et rendez-vous des 14 prochains jours.'],
  ]
  return (
    <Panneau titre="Comment ça marche ?" icone={ListChecks}>
      <ol className="space-y-4">
        {etapes.map(([Icone, t, d], i) => (
          <motion.li
            key={t}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.15 + i * 0.1 }}
            className="flex gap-3"
          >
            <span className="grid size-10 flex-none place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-emerald-400 text-white shadow-md">
              <Icone className="size-5" />
            </span>
            <span>
              <span className="block font-bold">{t}</span>
              <span className="text-sm text-muet">{d}</span>
            </span>
          </motion.li>
        ))}
      </ol>
    </Panneau>
  )
}

/** Compte créé mais pas encore d'inscription (ou inscription refusée) : on (re)demande. */
function FormulaireInscription({ email, refusee, fini }: { email: string; refusee: boolean; fini: () => void }) {
  const [erreur, setErreur] = useState('')
  const memo = (() => {
    try {
      return JSON.parse(sessionStorage.getItem('inscription-membre') ?? 'null') as {
        nom: string
        telephone: string
        poste: string
      } | null
    } catch {
      return null
    }
  })()

  // Inscription commencée avant la confirmation de l'e-mail : envoyée automatiquement.
  useEffect(() => {
    if (!memo || refusee) return
    sessionStorage.removeItem('inscription-membre')
    void demanderInscription({ ...memo, email }).then((r) => (r === true ? fini() : setErreur(r.erreur)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function valider(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const r = await demanderInscription({
      nom: texte(f.get('nom')).slice(0, 120),
      telephone: texte(f.get('telephone')).slice(0, 40),
      poste: texte(f.get('poste')),
      email,
    })
    if (r === true) fini()
    else setErreur(r.erreur)
  }

  if (memo && !refusee) return <Chargement />
  return (
    <Panneau titre={refusee ? 'Inscription refusée' : 'Finaliser mon inscription'} icone={UserRound}>
      <p className="mb-4 text-muet">
        {refusee
          ? 'Votre demande précédente n’a pas été acceptée. Vous pouvez en envoyer une nouvelle ou contacter l’administrateur.'
          : `Compte ${email} : indiquez vos informations pour que l’administrateur valide votre accès.`}
      </p>
      <form onSubmit={valider}>
        <ChampsIdentite />
        {erreur && (
          <p role="alert" className="mb-3 text-sm text-danger">
            {erreur}
          </p>
        )}
        <Bouton className="w-full rounded-full py-3">Envoyer ma demande</Bouton>
      </form>
    </Panneau>
  )
}

function EnAttente({ nom, recharger }: { nom: string; recharger?: () => void }) {
  return (
    <Panneau titre="Inscription en attente de validation" icone={Hourglass} className="text-center">
      <motion.div
        className="mx-auto mb-4 grid size-20 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-emerald-400 text-white"
        animate={{ rotate: [0, 180, 180, 360] }}
        transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
      >
        <Hourglass className="size-9" />
      </motion.div>
      <p className="text-muet">
        Merci {nom} ! Votre demande a bien été envoyée. Dès que l’administrateur l’aura validée, vos tâches et votre
        planning apparaîtront ici.
      </p>
      {recharger && (
        <Bouton variante="doux" className="mt-5" onClick={recharger}>
          Vérifier à nouveau
        </Bouton>
      )}
    </Panneau>
  )
}

/** Sans base en ligne (essai sur un seul appareil) : inscription locale et aperçu d'un espace. */
function ModeLocal() {
  const employes = useLiveQuery(() => db.employes.orderBy('nom').toArray(), []) ?? []
  const [choix, setChoix] = useState<number | null>(null)
  const [donnees, setDonnees] = useState<DonneesMembre | null>(null)
  const [envoye, setEnvoye] = useState('')
  const [erreurLocale, setErreurLocale] = useState('')
  const [onglet, setOnglet] = useState<Onglet>('taches')
  const charger = useCallback(() => {
    if (choix !== null) void espaceLocal(choix).then(setDonnees)
  }, [choix])
  useEffect(charger, [charger])

  if (donnees && choix !== null)
    return (
      <>
        <button
          onClick={() => {
            setChoix(null)
            setDonnees(null)
          }}
          className="mb-3 flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-fond px-4 text-sm font-semibold shadow"
        >
          <ArrowLeft className="size-4" /> Changer de membre
        </button>
        <Espace donnees={donnees} email="" recharger={charger} onglet={onglet} setOnglet={setOnglet} />
      </>
    )

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      {envoye ? (
        <EnAttente nom={envoye} />
      ) : (
        <Panneau titre="M’inscrire" icone={UserRound}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              const nom = texte(f.get('nom'))
              void demanderInscription({
                nom,
                telephone: texte(f.get('telephone')),
                poste: texte(f.get('poste')),
                email: texte(f.get('email')),
              }).then((r) => (r === true ? setEnvoye(nom) : setErreurLocale(r.erreur)))
            }}
          >
            <ChampsIdentite email="" />
            {erreurLocale && (
              <p role="alert" className="mb-3 text-sm text-danger">
                {erreurLocale}
              </p>
            )}
            <Bouton className="w-full rounded-full py-3">Envoyer mon inscription</Bouton>
          </form>
        </Panneau>
      )}
      <Panneau titre="Ouvrir un espace (cet appareil)" icone={ListChecks}>
        <p className="mb-4 text-sm text-muet">
          La base en ligne n’est pas configurée : choisissez un membre pour voir son espace avec les données de cet
          appareil.
        </p>
        {employes.length ? (
          <div className="grid gap-2">
            {employes.map((e) => (
              <button
                key={e.id}
                onClick={() => setChoix(e.id)}
                className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-ligne px-3 text-left hover:border-marque hover:bg-marque-doux/50"
              >
                <span className="grid size-9 place-items-center rounded-full bg-marque font-bold text-white">
                  {e.nom.charAt(0).toUpperCase()}
                </span>
                <span>
                  <span className="block font-semibold">{e.nom}</span>
                  <span className="text-sm text-muet">{e.poste}</span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <Vide>Aucun membre pour l’instant.</Vide>
        )}
      </Panneau>
    </div>
  )
}

const ONGLETS = [
  { id: 'taches', label: 'Mes travaux', icone: ListChecks },
  { id: 'planning', label: 'Mon planning', icone: CalendarDays },
  { id: 'profil', label: 'Profil', icone: UserRound },
] as const

type Onglet = (typeof ONGLETS)[number]['id']

/** L'espace d'un membre validé. */
function Espace({
  donnees,
  email,
  recharger,
  onglet,
  setOnglet,
}: {
  donnees: DonneesMembre
  /** Adresse du compte connecté (fenêtre « Mon compte »). */
  email: string
  recharger: () => void
  onglet: Onglet
  setOnglet: (o: Onglet) => void
}) {
  const aujourdhui = jour()
  const [monCompte, setMonCompte] = useState(false)
  const ouvertes = donnees.taches.filter((t) => t.statut === 'À faire' || t.statut === 'En cours')
  const inters = donnees.interventions.filter((x) => x.statut !== 'Annulée')
  const interFinie = (x: { statut: string }) => x.statut === 'Terminée'
  const aFaire =
    donnees.taches.filter((t) => t.statut === 'À faire').length +
    inters.filter((x) => x.statut === 'À planifier' || x.statut === 'Planifiée').length
  const enCours =
    donnees.taches.filter((t) => t.statut === 'En cours').length + inters.filter((x) => x.statut === 'En cours').length
  // Rouge : le travail confié qui attend encore le technicien.
  const indicateurs: [string, number, string][] = [
    ['À faire', aFaire, 'from-rose-500 to-red-600'],
    ['En cours', enCours, 'from-amber-400 to-orange-500'],
    [
      'En retard',
      ouvertes.filter((t) => t.date && t.date < aujourdhui).length +
        inters.filter((x) => !interFinie(x) && x.date && x.date < aujourdhui).length,
      'from-fuchsia-500 to-pink-600',
    ],
    [
      'Terminés',
      donnees.taches.filter((t) => t.statut === 'Terminée').length + inters.filter(interFinie).length,
      'from-emerald-400 to-teal-600',
    ],
  ]
  const notes = inters.flatMap((x) => (x.evaluation ? [x.evaluation.note] : []))
  const moyenne = notes.length ? notes.reduce((s, n) => s + n, 0) / notes.length : 0
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {indicateurs.map(([l, n, c], i) => (
          <motion.div
            key={l}
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: i * 0.07 }}
            className={`rounded-3xl bg-gradient-to-br ${c} p-4 text-white shadow-xl`}
          >
            <div className="text-sm font-semibold text-white/85">{l}</div>
            <div className="font-titre text-4xl font-bold tabular-nums">{n}</div>
          </motion.div>
        ))}
      </div>
      {notes.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 rounded-2xl bg-fond px-4 py-3 shadow-lg">
          <span className="font-semibold">Note des clients :</span>
          <Etoiles note={moyenne} taille="size-5" />
          <b className="tabular-nums">{moyenne.toFixed(1).replace('.', ',')}/5</b>
          <span className="text-sm text-muet">({notes.length} avis)</span>
        </p>
      )}

      <nav className="flex gap-1.5 overflow-x-auto rounded-full bg-fond p-1.5 shadow-lg">
        {ONGLETS.map((o) => (
          <button
            key={o.id}
            onClick={() => setOnglet(o.id)}
            className={`relative flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-bold whitespace-nowrap ${onglet === o.id ? 'text-white' : 'text-muet hover:text-encre'}`}
          >
            {onglet === o.id && (
              <motion.span
                layoutId="onglet-espace-membre"
                className="absolute inset-0 rounded-full bg-gradient-to-r from-marque to-violet-600"
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              />
            )}
            <o.icone className="relative size-4" />
            <span className="relative">{o.label}</span>
            {o.id === 'taches' && aFaire + enCours > 0 && (
              <span className="relative grid h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white tabular-nums">
                {aFaire + enCours}
              </span>
            )}
          </button>
        ))}
      </nav>

      <TransitionOnglet key={onglet} cle={onglet}>
        {onglet === 'taches' && (
          <>
            <MesInterventions interventions={donnees.interventions} recharger={recharger} />
            <MesTaches taches={donnees.taches} recharger={recharger} />
          </>
        )}
        {onglet === 'planning' && <Planning donnees={donnees} />}
        {onglet === 'profil' && (
          <Panneau titre="Mon profil" icone={UserRound}>
            <dl className="grid gap-3 sm:grid-cols-3">
              {[
                ['Nom', donnees.membre.nom],
                ['Poste', donnees.membre.poste],
                ['Téléphone', donnees.membre.telephone || '—'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-carte p-4">
                  <dt className="text-sm text-muet">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm text-muet">
              Une information à corriger ? Demandez à l’administrateur de mettre à jour votre fiche.
            </p>
            {email && (
              <Bouton variante="doux" className="mt-4" onClick={() => setMonCompte(true)}>
                <KeyRound className="size-4" /> Mot de passe et appareils connectés
              </Bouton>
            )}
            {monCompte && <MonCompte email={email} fermer={() => setMonCompte(false)} />}
          </Panneau>
        )}
      </TransitionOnglet>
    </div>
  )
}

const ORDRE_INTER: Record<string, number> = { 'En cours': 0, Planifiée: 1, 'À planifier': 2, Terminée: 3 }

/** Interventions confiées au membre : en cours, à faire, puis la partie « Terminés ». */
function MesInterventions({
  interventions,
  recharger,
}: {
  interventions: DonneesMembre['interventions']
  recharger: () => void
}) {
  const [voirFinies, setVoirFinies] = useState(false)
  const tri = (a: InterventionMembre, b: InterventionMembre) =>
    (ORDRE_INTER[a.statut] ?? 9) - (ORDRE_INTER[b.statut] ?? 9) || (a.date || '9').localeCompare(b.date || '9')
  const actives = interventions.filter((i) => !['Terminée', 'Annulée'].includes(i.statut)).sort(tri)
  const finies = interventions
    .filter((i) => i.statut === 'Terminée')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  if (!actives.length && !finies.length) return null
  return (
    <section className="mb-8 space-y-3">
      <h2 className="font-titre text-xl">Interventions qui me sont confiées ({actives.length})</h2>
      {!actives.length && <p className="text-muet">Aucune intervention en attente.</p>}
      <AnimatePresence initial={false}>
        {actives.map((i) => (
          <CarteIntervention key={i.id} i={i} recharger={recharger} />
        ))}
      </AnimatePresence>
      {finies.length > 0 && (
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setVoirFinies(!voirFinies)}
            aria-expanded={voirFinies}
            className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300"
          >
            <CheckCircle2 className="size-5" /> Terminés ({finies.length}) {voirFinies ? '▴' : '▾'}
          </button>
          {voirFinies && (
            <div className="mt-2 space-y-3">
              {finies.map((i) => (
                <CarteIntervention key={i.id} i={i} recharger={recharger} />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function CarteIntervention({ i, recharger }: { i: InterventionMembre; recharger: () => void }) {
  const [attente, setAttente] = useState(false)
  const [finir, setFinir] = useState(false)
  const [voirCr, setVoirCr] = useState(false)
  const [erreur, setErreur] = useState('')
  const finie = i.statut === 'Terminée'
  // Fin signalée : grisée jusqu'à la validation du client.
  const enAttente = !finie && Boolean(i.finSignaleeLe)
  const couleur = finie
    ? 'bg-emerald-500'
    : enAttente
      ? 'bg-slate-400'
      : i.statut === 'En cours'
        ? 'bg-amber-400'
        : 'bg-rose-500'

  async function changer(statut: 'En cours' | 'Terminée') {
    setAttente(true)
    setErreur('')
    const ok = await majIntervention(i.id, statut, i.rapport ?? '').catch(() => false)
    setAttente(false)
    if (ok) recharger()
    else setErreur(navigator.onLine ? 'Modification refusée.' : 'Pas de connexion Internet.')
  }

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      className={`relative overflow-hidden rounded-3xl p-5 pl-7 shadow-lg ${enAttente ? 'bg-carte opacity-70 grayscale' : 'bg-fond'} ${finie ? 'opacity-80' : ''}`}
    >
      <span className={`absolute inset-y-0 left-0 w-2 ${couleur}`} />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 font-titre text-lg">
            <Wrench className="size-4 text-violet-500" /> {i.titre}
          </h3>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muet">
            <span className="flex items-center gap-1">
              <Clock className="size-4" />
              {i.date ? `${nomDuJour(i.date)} ${dateFr(i.date)}${i.heure ? ` à ${i.heure}` : ''}` : 'Date à fixer'}
            </span>
            {i.adresse && (
              <span className="flex items-center gap-1">
                <MapPin className="size-4" /> {i.adresse}
              </span>
            )}
          </p>
        </div>
        {enAttente ? (
          <Badge>En attente de validation du client</Badge>
        ) : (
          <Badge ton={tonIntervention(i.statut as StatutIntervention)}>
            {finie ? 'Terminée et validée' : i.statut}
          </Badge>
        )}
      </div>
      {i.retourClient && !enAttente && !finie && (
        <div role="alert" className="mt-3 rounded-2xl bg-rose-500/10 p-3 text-sm text-rose-800 dark:text-rose-200">
          <b className="block">Le client signale un problème ({dateFr(i.retourClient.le.slice(0, 10))}) :</b>
          <p className="whitespace-pre-line">{i.retourClient.message}</p>
        </div>
      )}
      {i.arriveeLe && !finie && (
        <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-emerald-600">
          <CheckCircle2 className="size-4" /> Le client a confirmé votre arrivée le {dateFr(i.arriveeLe.slice(0, 10))} à{' '}
          {i.arriveeLe.slice(11, 16)}
        </p>
      )}
      {i.client && (
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            Client : <b>{i.client}</b>
          </span>
          {i.telephoneClient && (
            <a
              href={`tel:${i.telephoneClient.replace(/\s/g, '')}`}
              className="flex min-h-11 items-center gap-1.5 font-semibold text-marque"
            >
              <Phone className="size-4" /> {i.telephoneClient}
            </a>
          )}
        </p>
      )}
      {i.adresseClient && i.adresseClient !== i.adresse && (
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muet">
          <MapPin className="size-4" /> Adresse du client : {i.adresseClient}
        </p>
      )}
      {i.position && !finie && (
        <div className="mt-3">
          <CartePosition position={i.position} nom={i.client} compacte />
        </div>
      )}
      {enAttente ? (
        <p className="mt-3 text-sm text-muet">
          Fin signalée le {dateFr(i.finSignaleeLe!.slice(0, 10))} à {i.finSignaleeLe!.slice(11, 16)}. Le client doit
          valider la fin des travaux depuis son espace : elle comptera alors dans vos travaux terminés.
        </p>
      ) : finie ? (
        <>
          {i.evaluation && (
            <div className="mt-3 rounded-2xl bg-amber-400/10 p-3 text-sm">
              <b className="flex items-center gap-2">
                Note du client : <Etoiles note={i.evaluation.note} /> {i.evaluation.note}/5
              </b>
              {i.evaluation.commentaire && <p className="mt-1 whitespace-pre-line">« {i.evaluation.commentaire} »</p>}
            </div>
          )}
          {i.compteRendu ? (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl bg-carte p-3 text-sm">
              <img src={i.compteRendu.signature} alt="Signature du client" className="h-12 rounded bg-white px-1" />
              <span className="min-w-0 flex-1">
                <b className="block">Compte rendu signé par {i.compteRendu.signataire}</b>
                <span className="text-muet">
                  le {dateFr(i.compteRendu.le.slice(0, 10))} à {i.compteRendu.le.slice(11, 16)} · transmis à
                  l’administration
                </span>
              </span>
              <Bouton variante="doux" onClick={() => setVoirCr(true)}>
                Voir le compte rendu
              </Bouton>
            </div>
          ) : (
            i.rapport && (
              <div className="mt-3 rounded-2xl bg-carte p-3 text-sm">
                <b className="block text-muet">Mon compte rendu</b>
                <p className="whitespace-pre-line">{i.rapport}</p>
              </div>
            )
          )}
        </>
      ) : !i.constat ? (
        <FormulaireConstat i={i} recharger={recharger} />
      ) : (
        <div className="mt-4">
          <div className="rounded-2xl bg-emerald-500/10 p-3 text-sm">
            <b className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-4" /> Constat enregistré le {dateFr(i.constat.le.slice(0, 10))} à{' '}
              {i.constat.le.slice(11, 16)}
            </b>
            <p className="mt-1 whitespace-pre-line">{i.constat.etat}</p>
            {i.constat.anomalies && <p className="mt-1 text-muet">Anomalies : {i.constat.anomalies}</p>}
          </div>
          {finir ? (
            <FormulaireCompteRendu i={i} fermer={() => setFinir(false)} recharger={recharger} />
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Bouton className="inline-flex items-center gap-2" onClick={() => setFinir(true)}>
                <PenLine className="size-4" /> Compte rendu et signature du client
              </Bouton>
              <button
                type="button"
                disabled={attente}
                onClick={() => void changer('Terminée')}
                className="min-h-11 cursor-pointer px-2 text-sm font-semibold text-muet underline hover:text-encre"
              >
                Client absent : signaler la fin sans signature
              </button>
            </div>
          )}
          {erreur && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {erreur}
            </p>
          )}
        </div>
      )}
      {voirCr && i.compteRendu && i.constat && (
        <CompteRenduImprimable
          fermer={() => setVoirCr(false)}
          r={{
            numero: numeroCompteRendu(i.id, i.compteRendu.le),
            client: { nom: i.client ?? 'Client', telephone: i.telephoneClient, adresse: i.adresse },
            objet: i.titre,
            nature: i.type,
            lieu: i.adresse,
            techniciens: [{ nom: i.compteRendu.technicien }],
            constat: i.constat,
            compteRendu: i.compteRendu,
          }}
        />
      )}
    </motion.article>
  )
}

/** À l'arrivée : le technicien décrit ce qu'il trouve avant de toucher à quoi que ce soit. */
function FormulaireConstat({ i, recharger }: { i: InterventionMembre; recharger: () => void }) {
  const [etat, setEtat] = useState('')
  const [anomalies, setAnomalies] = useState('')
  const [attente, setAttente] = useState(false)
  const [erreur, setErreur] = useState('')

  async function enregistrer(e: FormEvent) {
    e.preventDefault()
    setAttente(true)
    setErreur('')
    const r = await enregistrerConstat(i.id, etat.trim(), anomalies.trim()).catch(() => ({
      erreur: 'Pas de connexion Internet.',
    }))
    setAttente(false)
    if (r !== true) return setErreur(r.erreur)
    recharger()
  }

  return (
    <form onSubmit={(e) => void enregistrer(e)} className="mt-4 rounded-2xl border-2 border-amber-400/60 p-4">
      <p className="font-bold text-amber-700 dark:text-amber-300">1. Constat à l’arrivée (avant de commencer)</p>
      <p className="mb-2 text-sm text-muet">Décrivez ce que vous trouvez sur place, avant toute intervention.</p>
      <label className="mb-1 block text-sm font-semibold" htmlFor={`etat-${i.id}`}>
        État constaté des équipements
      </label>
      <textarea
        id={`etat-${i.id}`}
        required
        minLength={3}
        rows={3}
        maxLength={4000}
        value={etat}
        onChange={(e) => setEtat(e.target.value)}
        placeholder="ex. Enregistreur éteint, 2 caméras sur 8 sans image, câble coupé près du portail…"
        className={inputCls}
      />
      <label className="mt-2 mb-1 block text-sm font-semibold" htmlFor={`anomalies-${i.id}`}>
        Anomalies, dégâts ou risques constatés (facultatif)
      </label>
      <textarea
        id={`anomalies-${i.id}`}
        rows={2}
        maxLength={4000}
        value={anomalies}
        onChange={(e) => setAnomalies(e.target.value)}
        className={inputCls}
      />
      {erreur && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {erreur}
        </p>
      )}
      <Bouton className="mt-3 inline-flex items-center gap-2" disabled={attente}>
        <Play className="size-4" /> {attente ? 'Enregistrement…' : 'Enregistrer le constat et commencer'}
      </Bouton>
    </form>
  )
}

/** Fin : compte rendu rempli par le technicien, puis signé par le client sur l'écran. */
function FormulaireCompteRendu({
  i,
  fermer,
  recharger,
}: {
  i: InterventionMembre
  fermer: () => void
  recharger: () => void
}) {
  const [travaux, setTravaux] = useState(i.rapport ?? '')
  const [pieces, setPieces] = useState('')
  const [recommandations, setRecommandations] = useState('')
  const [etatFinal, setEtatFinal] = useState<(typeof ETATS_FINAUX)[number]>('Fonctionnel')
  const [signataire, setSignataire] = useState(i.client ?? '')
  const [signature, setSignature] = useState('')
  const [atteste, setAtteste] = useState(false)
  const [attente, setAttente] = useState(false)
  const [erreur, setErreur] = useState('')

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (!signature) return setErreur('Faites signer le client dans le cadre blanc.')
    if (!atteste) return setErreur('Le client doit cocher la case d’attestation.')
    setAttente(true)
    setErreur('')
    const r = await envoyerCompteRendu(i.id, {
      travaux: travaux.trim(),
      pieces: pieces.trim(),
      recommandations: recommandations.trim(),
      etatFinal,
      signataire: signataire.trim(),
      signature,
    }).catch(() => ({ erreur: 'Pas de connexion Internet.' }))
    setAttente(false)
    if (r !== true) return setErreur(r.erreur)
    recharger()
  }

  return (
    <form onSubmit={(e) => void envoyer(e)} className="mt-3 space-y-3 rounded-2xl border-2 border-marque/40 p-4">
      <p className="font-bold text-marque">2. Compte rendu de fin d’intervention</p>
      <div>
        <label className="mb-1 block text-sm font-semibold" htmlFor={`travaux-${i.id}`}>
          Travaux réalisés
        </label>
        <textarea
          id={`travaux-${i.id}`}
          required
          minLength={3}
          rows={3}
          maxLength={8000}
          value={travaux}
          onChange={(e) => setTravaux(e.target.value)}
          className={inputCls}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-semibold" htmlFor={`pieces-${i.id}`}>
            Pièces et matériel utilisés
          </label>
          <textarea
            id={`pieces-${i.id}`}
            rows={2}
            maxLength={2000}
            value={pieces}
            onChange={(e) => setPieces(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-semibold" htmlFor={`reco-${i.id}`}>
            Recommandations au client
          </label>
          <textarea
            id={`reco-${i.id}`}
            rows={2}
            maxLength={2000}
            value={recommandations}
            onChange={(e) => setRecommandations(e.target.value)}
            className={inputCls}
          />
        </div>
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">État de l’installation à la fin</legend>
        <div className="flex flex-wrap gap-2">
          {ETATS_FINAUX.map((x) => (
            <label
              key={x}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold ${etatFinal === x ? 'border-marque bg-marque-doux text-marque' : 'border-ligne'}`}
            >
              <input
                type="radio"
                name={`etat-final-${i.id}`}
                className="sr-only"
                checked={etatFinal === x}
                onChange={() => setEtatFinal(x)}
              />
              {x}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="rounded-2xl bg-carte p-3">
        <p className="font-bold">3. Signature du client</p>
        <p className="mb-2 text-sm text-muet">Passez le téléphone au client : il relit, signe et valide les travaux.</p>
        <label className="mb-1 block text-sm font-semibold" htmlFor={`signataire-${i.id}`}>
          Nom de la personne qui signe
        </label>
        <input
          id={`signataire-${i.id}`}
          required
          minLength={2}
          maxLength={120}
          value={signataire}
          onChange={(e) => setSignataire(e.target.value)}
          className={`${inputCls} mb-2`}
        />
        <ZoneSignature
          changer={(png) => {
            setSignature(png)
            setErreur('')
          }}
        />
        <label className="mt-1 flex cursor-pointer items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-5 flex-none"
            checked={atteste}
            onChange={(e) => setAtteste(e.target.checked)}
          />
          J’atteste que le technicien est intervenu, que le constat et les travaux décrits sont exacts, et je valide les
          travaux réalisés.
        </label>
      </div>

      {erreur && (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Bouton className="inline-flex items-center gap-2" disabled={attente}>
          <CheckCircle2 className="size-4" /> {attente ? 'Envoi…' : 'Valider et transmettre le compte rendu'}
        </Bouton>
        <Bouton type="button" variante="doux" onClick={fermer}>
          Annuler
        </Bouton>
      </div>
    </form>
  )
}

const ORDRE_STATUT: Record<StatutTache, number> = { 'En cours': 0, 'À faire': 1, Terminée: 2, Annulée: 3 }
const PRIORITE = { Normale: 'bg-sky-400', Haute: 'bg-amber-400', Urgente: 'bg-rose-500' }

function MesTaches({ taches, recharger }: { taches: Tache[]; recharger: () => void }) {
  const [voirFinies, setVoirFinies] = useState(false)
  const liste = taches
    .filter((t) => voirFinies || t.statut === 'À faire' || t.statut === 'En cours')
    .sort((a, b) => ORDRE_STATUT[a.statut] - ORDRE_STATUT[b.statut] || (a.date || '9').localeCompare(b.date || '9'))
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-titre text-xl">{voirFinies ? 'Toutes mes tâches' : 'Tâches à faire'}</h2>
        <button className="cursor-pointer text-sm font-semibold text-marque" onClick={() => setVoirFinies(!voirFinies)}>
          {voirFinies ? 'Masquer les terminées' : 'Voir aussi les terminées'}
        </button>
      </div>
      {!liste.length && (
        <div className="rounded-3xl bg-fond p-8 text-center shadow-xl">
          <CheckCircle2 className="mx-auto size-12 text-emerald-500" />
          <p className="mt-2 font-semibold">Rien à faire pour le moment.</p>
          <p className="text-sm text-muet">Les nouvelles tâches de l’administrateur apparaîtront ici.</p>
        </div>
      )}
      <AnimatePresence initial={false}>
        {liste.map((t) => (
          <CarteTache key={t.id} t={t} recharger={recharger} />
        ))}
      </AnimatePresence>
    </div>
  )
}

function CarteTache({ t, recharger }: { t: Tache; recharger: () => void }) {
  const [rapport, setRapport] = useState(t.compteRendu ?? '')
  const [attente, setAttente] = useState(false)
  const [erreur, setErreur] = useState('')
  const finie = t.statut === 'Terminée' || t.statut === 'Annulée'

  async function changer(statut: StatutTache) {
    setAttente(true)
    setErreur('')
    const ok = await majTache(t.id, statut, rapport.trim()).catch(() => false)
    setAttente(false)
    if (ok) recharger()
    else setErreur(navigator.onLine ? 'Modification refusée.' : 'Pas de connexion Internet.')
  }

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      className={`relative overflow-hidden rounded-3xl bg-fond p-5 pl-7 shadow-lg ${finie ? 'opacity-70' : ''}`}
    >
      <span className={`absolute inset-y-0 left-0 w-2 ${PRIORITE[t.priorite] ?? 'bg-sky-400'}`} />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-titre text-lg">{t.titre}</h3>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muet">
            {t.date && (
              <span className="flex items-center gap-1">
                <Clock className="size-4" /> {nomDuJour(t.date)} {dateFr(t.date)}
                {t.heure && ` à ${t.heure}`}
              </span>
            )}
            {t.lieu && (
              <span className="flex items-center gap-1">
                <MapPin className="size-4" /> {t.lieu}
              </span>
            )}
          </p>
        </div>
        <div className="flex gap-1.5">
          {t.priorite !== 'Normale' && <Badge ton={t.priorite === 'Urgente' ? 'danger' : 'alerte'}>{t.priorite}</Badge>}
          <Badge ton={tonTache(t)}>{t.statut}</Badge>
        </div>
      </div>
      {t.description && <p className="mt-3 whitespace-pre-line">{t.description}</p>}
      {!finie ? (
        <div className="mt-4">
          <label className="mb-1 block text-sm font-semibold text-muet" htmlFor={`rapport-${t.id}`}>
            Compte rendu
          </label>
          <textarea
            id={`rapport-${t.id}`}
            rows={2}
            maxLength={4000}
            value={rapport}
            onChange={(e) => setRapport(e.target.value)}
            placeholder="Ce qui a été fait, matériel utilisé, problèmes rencontrés…"
            className={inputCls}
          />
          {erreur && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {erreur}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {t.statut === 'À faire' && (
              <Bouton
                variante="doux"
                className="flex items-center gap-1.5"
                disabled={attente}
                onClick={() => void changer('En cours')}
              >
                <Play className="size-4" /> Commencer
              </Bouton>
            )}
            <Bouton
              className="flex items-center gap-1.5 bg-emerald-600! shadow-emerald-600/20!"
              disabled={attente}
              onClick={() => void changer('Terminée')}
            >
              <CheckCircle2 className="size-4" /> Marquer terminée
            </Bouton>
            {t.statut === 'En cours' && rapport.trim() !== (t.compteRendu ?? '') && (
              <Bouton
                variante="doux"
                className="inline-flex items-center gap-2"
                disabled={attente}
                onClick={() => void changer('En cours')}
              >
                Enregistrer le compte rendu
              </Bouton>
            )}
          </div>
        </div>
      ) : (
        t.compteRendu && (
          <p className="mt-3 rounded-xl bg-carte p-3 text-sm">
            <span className="font-semibold">Compte rendu : </span>
            {t.compteRendu}
          </p>
        )
      )}
    </motion.article>
  )
}

type Evenement = {
  cle: string
  date: string
  heure: string
  titre: string
  detail: string
  genre: 'tache' | 'intervention' | 'rdv'
  telephone?: string
  position?: Position
  statut: string
}

const GENRES = {
  tache: { icone: ListChecks, couleur: 'from-sky-400 to-blue-600', label: 'Tâche' },
  intervention: { icone: Wrench, couleur: 'from-violet-500 to-fuchsia-500', label: 'Intervention' },
  rdv: { icone: CalendarDays, couleur: 'from-emerald-400 to-teal-600', label: 'Rendez-vous' },
}

/** Les 14 prochains jours (et ce qui est en retard), tout mélangé et trié par heure. */
function Planning({ donnees }: { donnees: DonneesMembre }) {
  const debut = jour()
  const fin = decaler(debut, { jours: 13 })
  const evenements: Evenement[] = [
    ...donnees.taches
      .filter((t) => t.statut !== 'Annulée' && t.date)
      .map((t) => ({
        cle: `t${t.id}`,
        date: t.statut !== 'Terminée' && t.date < debut ? debut : t.date,
        heure: t.heure,
        titre: t.titre,
        detail: [t.lieu, t.date < debut && t.statut !== 'Terminée' ? `en retard (prévue le ${dateFr(t.date)})` : '']
          .filter(Boolean)
          .join(' · '),
        genre: 'tache' as const,
        statut: t.statut,
      })),
    ...donnees.interventions.map((i) => ({
      cle: `i${i.id}`,
      date: i.date,
      heure: i.heure,
      titre: `${i.type ? `${i.type} : ` : ''}${i.titre}`,
      detail: [i.client, i.adresse].filter(Boolean).join(' · '),
      genre: 'intervention' as const,
      telephone: i.telephoneClient,
      position: i.position,
      statut: i.statut,
    })),
    ...donnees.rendezvous.map((r) => ({
      cle: `r${r.id}`,
      date: r.date,
      heure: r.heure,
      titre: r.objet,
      detail: [r.client, r.lieu].filter(Boolean).join(' · '),
      genre: 'rdv' as const,
      telephone: r.telephoneClient,
      position: r.position,
      statut: r.statut,
    })),
  ]
    .filter((e) => e.date >= debut && e.date <= fin)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.heure || '99').localeCompare(b.heure || '99'))

  const jours = [...new Set(evenements.map((e) => e.date))]
  if (!jours.length)
    return (
      <div className="rounded-3xl bg-fond p-8 text-center shadow-xl">
        <CalendarDays className="mx-auto size-12 text-marque" />
        <p className="mt-2 font-semibold">Planning vide sur les 14 prochains jours.</p>
      </div>
    )
  return (
    <div className="space-y-4">
      {jours.map((d, n) => (
        <motion.section
          key={d}
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: n * 0.05 }}
          className="rounded-3xl bg-fond p-5 shadow-lg"
        >
          <h3 className="mb-3 font-titre text-lg capitalize">
            {d === debut ? 'Aujourd’hui' : d === decaler(debut, { jours: 1 }) ? 'Demain' : nomDuJour(d)}{' '}
            <span className="text-base font-normal text-muet normal-case">{dateFr(d)}</span>
          </h3>
          <ul className="relative ml-3 space-y-3 border-l-2 border-ligne pl-5">
            {evenements
              .filter((e) => e.date === d)
              .map((e) => {
                const g = GENRES[e.genre]
                return (
                  <li key={e.cle} className="relative">
                    <span
                      className={`absolute top-1 -left-[34px] grid size-7 place-items-center rounded-full bg-gradient-to-br ${g.couleur} text-white shadow`}
                    >
                      <g.icone className="size-3.5" />
                    </span>
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-mono text-sm font-bold text-marque">{e.heure || '—'}</span>
                      <span className="font-semibold">{e.titre}</span>
                      <span className="text-xs text-muet">
                        {g.label} · {e.statut}
                      </span>
                    </div>
                    {e.detail && <p className="text-sm text-muet">{e.detail}</p>}
                    {e.telephone && (
                      <a
                        href={`tel:${e.telephone}`}
                        className="mt-1 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-marque-doux px-3 text-sm font-semibold text-marque"
                      >
                        <Phone className="size-4" /> Appeler le client
                      </a>
                    )}
                    {e.position && (
                      <a
                        href={lienItineraire(e.position)}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 ml-2 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 text-sm font-semibold text-emerald-700 dark:text-emerald-300"
                      >
                        <MapPin className="size-4" /> Itinéraire
                      </a>
                    )}
                  </li>
                )
              })}
          </ul>
        </motion.section>
      ))}
    </div>
  )
}
