import { Suspense, lazy, useEffect, useRef, useState, type ComponentType } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { TransitionOnglet } from './components/TransitionOnglet'
import { FileText, Globe, LogOut, ShieldAlert, Store, UserCog, Users, House, type LucideIcon } from 'lucide-react'
import Vitrine from './pages/Vitrine'
import { adresseVerifiee, modificationsEnAttente, seDeconnecter, useProfil, useSession } from './lib/compte'
import { FormulaireCode, MonCompte } from './components/AccesCompte'
import { ProfilContexte, aLeDroit, type Droit, type Profil } from './lib/droits'
import { Bouton } from './components/ui'
import { BandeauSlogan } from './components/BandeauSlogan'
import { Cloche } from './components/Cloche'
import { useAlertes, type Alerte } from './lib/alertes'
import { aTraiter, dejaComptee, marquerVues, useVues } from './lib/vues'
import { useConfirmation } from './components/hooks'
import { serveurAbsent, supabase } from './lib/enLigne'
import { synchroniser, useEtatSync } from './lib/sync'
import { db } from './lib/db'
import { echeance } from './lib/statuts'
import { jour, lienWhatsapp } from './lib/format'
import { ENTREPRISE } from './lib/entreprise'

// Gestion et espaces : chargés seulement quand on les ouvre (l'accueil du site s'affiche bien plus vite).
const Accueil = lazy(() => import('./pages/Accueil'))
const Caisse = lazy(() => import('./pages/Caisse'))
const Stock = lazy(() => import('./pages/Stock'))
const Depenses = lazy(() => import('./pages/Depenses'))
const Personnel = lazy(() => import('./pages/Personnel'))
const Presences = lazy(() => import('./pages/Presences'))
const Salaires = lazy(() => import('./pages/Salaires'))
const VitrineGestion = lazy(() => import('./pages/VitrineGestion'))
const Sauvegarde = lazy(() => import('./pages/Sauvegarde'))
const Demandes = lazy(() => import('./pages/Demandes'))
const Clients = lazy(() => import('./pages/Clients'))
const Devis = lazy(() => import('./pages/Devis'))
const Factures = lazy(() => import('./pages/Factures'))
const Emettre = lazy(() => import('./pages/Emettre'))
const Interventions = lazy(() => import('./pages/Interventions'))
const Maintenance = lazy(() => import('./pages/Maintenance'))
const Retours = lazy(() => import('./pages/Retours'))
const Projets = lazy(() => import('./pages/Projets'))
const RendezVous = lazy(() => import('./pages/RendezVous'))
const EspaceClient = lazy(() => import('./pages/EspaceClient'))
const EspaceMembre = lazy(() => import('./pages/EspaceMembre'))
const Taches = lazy(() => import('./pages/Taches'))
const Inscriptions = lazy(() => import('./pages/Inscriptions'))
const Connexion = lazy(() => import('./pages/Connexion'))
const Comptes = lazy(() => import('./pages/Comptes'))

/** Chaque onglet demande un droit : sans lui, l'onglet n'apparaît pas. */
/** `droit` : un seul droit, ou une liste (l'un d'eux suffit). */
type Vue = { id: string; label: string; Page: ComponentType; droit: Droit | Droit[] }

const GROUPES: { label: string; icone: LucideIcon; vues: Vue[] }[] = [
  {
    label: 'Ma boutique',
    icone: Store,
    vues: [
      { id: 'caisse', label: 'Vendre', Page: Caisse, droit: 'vendre' },
      { id: 'accueil', label: 'Tableau de bord', Page: Accueil, droit: 'rapports' },
      { id: 'stock', label: 'Produits et stock', Page: Stock, droit: 'produits' },
      { id: 'depenses', label: 'Dépenses', Page: Depenses, droit: 'depenses' },
    ],
  },
  {
    label: 'Facturation',
    icone: FileText,
    vues: [
      { id: 'emettre', label: 'Émettre un document', Page: Emettre, droit: ['clients', 'factures', 'vendre'] },
      { id: 'factures', label: 'Factures définitives', Page: Factures, droit: 'factures' },
      { id: 'devis', label: 'Proformas, devis et bons', Page: Devis, droit: ['clients', 'factures'] },
    ],
  },
  {
    label: 'Espace clients',
    icone: Users,
    vues: [
      { id: 'demandes', label: 'Demandes', Page: Demandes, droit: 'clients' },
      { id: 'clients', label: 'Clients', Page: Clients, droit: 'clients' },
      { id: 'projets', label: 'Projets', Page: Projets, droit: 'clients' },
      { id: 'rendezvous', label: 'Rendez-vous', Page: RendezVous, droit: 'clients' },
      { id: 'interventions', label: 'Interventions', Page: Interventions, droit: 'clients' },
      { id: 'maintenance', label: 'Maintenance', Page: Maintenance, droit: 'clients' },
      { id: 'retours', label: 'Avis clients', Page: Retours, droit: 'clients' },
    ],
  },
  {
    label: 'Personnel',
    icone: UserCog,
    vues: [
      { id: 'personnel', label: 'Employés et techniciens', Page: Personnel, droit: 'personnel' },
      { id: 'taches', label: 'Tâches et planning', Page: Taches, droit: 'personnel' },
      { id: 'inscriptions', label: 'Inscriptions membres', Page: Inscriptions, droit: 'admin' },
      { id: 'presences', label: 'Présences', Page: Presences, droit: 'personnel' },
      { id: 'salaires', label: 'Salaires', Page: Salaires, droit: 'personnel' },
    ],
  },
  {
    label: 'Administration',
    icone: Globe,
    vues: [
      { id: 'vitrine', label: 'Vitrine', Page: VitrineGestion, droit: 'vitrine' },
      { id: 'comptes', label: 'Comptes et droits', Page: Comptes, droit: 'admin' },
      { id: 'sauvegarde', label: 'Sauvegarde', Page: Sauvegarde, droit: 'admin' },
    ],
  },
]

/** Onglet de gestion visé par une alerte (« #gestion/interventions/12 » → « interventions »). */
const ongletDe = (a: Alerte) => a.lien?.replace(/^#gestion\//, '').split('/')[0] ?? ''

/**
 * Chiffres rouges à côté des onglets : ce qui reste à faire, plus les nouveautés pas encore vues
 * (réponse à un devis, compte rendu signé, contrat signé…). Ouvrir l'onglet marque ses nouveautés vues.
 */
function useCompteurs(alertes: Alerte[] | undefined, cle: string, groupes: typeof GROUPES): Record<string, number> {
  const aFaire = useAFaire()
  const vues = useVues(cle)
  const n: Record<string, number> = {}
  for (const g of groupes) {
    let total = 0
    for (const v of g.vues) {
      const nouveautes = (alertes ?? []).filter(
        (a) => ongletDe(a) === v.id && !dejaComptee(a.id) && (aTraiter(a.id) || !vues.has(a.id)),
      ).length
      const c = (aFaire[v.id] ?? 0) + nouveautes
      if (c) n[v.id] = c
      total += c
    }
    if (total) n[g.label] = total
  }
  return n
}

/** Ce qui demande une action, onglet par onglet. */
function useAFaire(): Record<string, number> {
  return (
    useLiveQuery(async () => {
      const demandes = await db.demandes.filter((d) => !d.traitee).count()
      const maintenance = await db.contrats.filter((c) => c.actif && echeance(c.prochaineDate).aFaire).count()
      const retours = await db.retours.filter((r) => !r.traite).count()
      // Rendez-vous du jour pas encore effectués.
      const rendezvous = await db.rendezvous
        .where('date')
        .equals(jour())
        .filter((r) => !['Effectué', 'Annulé'].includes(r.statut))
        .count()
      const inscriptions = await db.inscriptions.where('statut').equals('En attente').count()
      return { inscriptions, demandes, maintenance, retours, rendezvous }
    }, []) ?? {}
  )
}

/** Adresses : « #/ » = site vitrine public, « #/espace » = espace clients, « #/membre » = espace membre, « #gestion/caisse » = gestion. */
const lireHash = () => location.hash.slice(1)

export default function App() {
  const [hash, setHash] = useState(lireHash)
  useEffect(() => {
    const surChangement = () => setHash(lireHash())
    addEventListener('hashchange', surChangement)
    return () => removeEventListener('hashchange', surChangement)
  }, [])

  return (
    <Suspense fallback={<Chargement />}>
      {serveurAbsent && (hash.startsWith('gestion') || hash.startsWith('/espace') || hash.startsWith('/membre')) ? (
        <ServeurAbsent />
      ) : hash.startsWith('gestion') ? (
        <Gestion vue={hash.split('/')[1] || 'accueil'} />
      ) : hash.startsWith('/espace') ? (
        <EspaceClient />
      ) : hash.startsWith('/membre') ? (
        <EspaceMembre />
      ) : (
        <Vitrine />
      )}
      {/* Le slogan défile sur le site public ; la gestion et les espaces gardent tout l'écran. */}
      {!hash.startsWith('gestion') && !hash.startsWith('/espace') && !hash.startsWith('/membre') && <BandeauSlogan />}
    </Suspense>
  )
}

/** Pendant le chargement d'une page (quelques instants, la première fois seulement). */
function Chargement() {
  return (
    <div className="grid min-h-[50dvh] place-items-center text-muet" role="status">
      <span className="size-8 animate-spin rounded-full border-3 border-marque/25 border-t-marque" />
    </div>
  )
}

/** Site public sans serveur (ex. GitHub Pages) : la gestion et les espaces restent fermés. */
function ServeurAbsent() {
  return (
    <div className="grid min-h-dvh place-items-center bg-carte p-4">
      <div className="w-full max-w-md rounded-3xl bg-fond p-7 text-center shadow-xl">
        <ShieldAlert className="mx-auto size-12 text-accent" />
        <h1 className="mt-3 font-titre text-2xl">Espace momentanément fermé</h1>
        <p className="mt-2 text-muet">
          Cet espace sera disponible très bientôt. En attendant, écrivez-nous sur WhatsApp : nous vous répondons
          rapidement.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <a
            href={lienWhatsapp(ENTREPRISE.whatsapp, 'Bonjour Cyberlink Afrique, ')}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center rounded-full bg-[#25d366] px-5 font-semibold text-white"
          >
            WhatsApp
          </a>
          <a
            href="#/"
            className="inline-flex min-h-11 items-center rounded-full bg-marque px-5 font-semibold text-white"
          >
            Retour à l’accueil
          </a>
        </div>
      </div>
    </div>
  )
}

function Gestion({ vue }: { vue: string }) {
  const session = useSession()
  const profil = useProfil(session)
  if (session === undefined) return null
  if (supabase && !session) return <Connexion />
  if (profil === undefined) return <Attente />
  if (profil === null || !profil.actif)
    return <NonAutorise email={session?.user.email ?? ''} bloque={profil?.actif === false} />

  // Seuls les onglets permis par les droits du compte sont proposés.
  const groupes = GROUPES.map((g) => ({
    ...g,
    vues: g.vues.filter((v) => [v.droit].flat().some((d) => aLeDroit(profil, d))),
  })).filter((g) => g.vues.length)
  if (!groupes.length) return <NonAutorise email={profil.email} bloque={false} />
  const groupe = groupes.find((g) => g.vues.some((v) => v.id === vue)) ?? groupes[0]
  const active = groupe.vues.find((v) => v.id === vue) ?? groupe.vues[0]
  return (
    <ProfilContexte.Provider value={profil}>
      <GestionCadre groupes={groupes} groupe={groupe} active={active} profil={profil} connecte={Boolean(session)} />
    </ProfilContexte.Provider>
  )
}

function Attente() {
  return (
    <div className="grid min-h-dvh place-items-center p-4 text-center text-muet">
      {navigator.onLine
        ? 'Chargement de votre compte…'
        : 'Connectez-vous une première fois à Internet pour charger votre compte.'}
    </div>
  )
}

/** Compte connecté mais pas (ou plus) autorisé par l'administrateur. */
function NonAutorise({ email, bloque }: { email: string; bloque: boolean }) {
  // Adresse pas encore prouvée : le compte a été créé sans code de connexion.
  const [verifiee, setVerifiee] = useState<boolean>()
  useEffect(() => {
    if (!bloque) void adresseVerifiee().then(setVerifiee)
  }, [bloque])
  const aConfirmer = !bloque && verifiee === false
  return (
    <div className="grid min-h-dvh place-items-center bg-carte p-4">
      <div className="w-full max-w-md rounded-3xl bg-fond p-7 text-center shadow-xl">
        <ShieldAlert className="mx-auto size-12 text-accent" />
        <h1 className="mt-3 font-titre text-2xl">
          {bloque ? 'Compte bloqué' : aConfirmer ? 'Adresse à confirmer' : 'Compte pas encore autorisé'}
        </h1>
        <p className="mt-2 text-muet">
          {bloque
            ? `Le compte ${email} a été désactivé par l’administrateur.`
            : aConfirmer
              ? `Pour protéger la boutique, l’adresse ${email} doit être confirmée avec le code de connexion donné par l’administrateur (« Comptes et droits »).`
              : `Le compte ${email} n’a encore aucun droit. Demandez à l’administrateur de l’autoriser dans « Comptes et droits », puis rechargez la page.`}
        </p>
        {aConfirmer && (
          <div className="mt-5 text-left">
            <FormulaireCode email={email} retour={() => void seDeconnecter()} />
          </div>
        )}
        {!aConfirmer && (
          <div className="mt-5 flex justify-center gap-2">
            <Bouton variante="doux" onClick={() => location.reload()}>
              Recharger
            </Bouton>
            <Bouton onClick={() => void seDeconnecter()}>Se déconnecter</Bouton>
          </div>
        )}
        {!bloque && (
          <a href="#/membre" className="mt-5 block text-sm font-semibold text-marque underline">
            Technicien, commercial ou stagiaire ? Ouvrir l’espace membre
          </a>
        )}
      </div>
    </div>
  )
}

function Pastille({ n }: { n?: number }) {
  return n ? (
    <span className="ml-1.5 rounded-full bg-danger px-1.5 text-xs leading-5 font-bold text-white">{n}</span>
  ) : null
}

function GestionCadre({
  groupes,
  groupe,
  active,
  profil,
  connecte,
}: {
  groupes: typeof GROUPES
  groupe: (typeof GROUPES)[number]
  active: Vue
  profil: Profil
  connecte: boolean
}) {
  const alertes = useAlertes(profil)
  const compteurs = useCompteurs(alertes, profil.email, groupes)
  // L'onglet ouvert : ses nouveautés sont vues (celles « à traiter » restent comptées).
  useEffect(() => {
    const ids = (alertes ?? []).filter((a) => ongletDe(a) === active.id && !aTraiter(a.id)).map((a) => a.id)
    if (ids.length) marquerVues(profil.email, ids)
  }, [alertes, active.id, profil.email])
  const { demander, dialogue } = useConfirmation()
  const [monCompte, setMonCompte] = useState(false)

  async function deconnexion() {
    const n = await modificationsEnAttente()
    demander(
      n
        ? `Attention : ${n} modification(s) pas encore envoyée(s) en ligne seront perdues. Se déconnecter quand même ?`
        : 'Se déconnecter ? Les données seront effacées de cet appareil (elles restent en ligne).',
      () => void seDeconnecter(),
    )
  }
  // Sur téléphone, garde l'onglet actif visible dans la barre qui défile.
  const ongletActif = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    ongletActif.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [active.id])
  return (
    <>
      <header className="relative z-30 border-b border-ligne/70 bg-fond/80 px-[max(4vw,16px)] pt-3 backdrop-blur-xl md:sticky md:top-0 md:pt-5">
        <div className="flex items-center justify-between gap-3">
          <h1>
            <a href="#gestion" className="block rounded-xl bg-white px-2 py-1 shadow-sm">
              <img src="logo.png" alt="Cyberlink Afrique" className="h-8 w-auto md:h-11" />
            </a>
          </h1>
          <div className="flex items-center gap-1 text-sm sm:gap-3">
            <IndicateurSync />
            <Cloche alertes={alertes} cle={profil.email} />
            {/* Retour au site public, visible aussi sur téléphone (dans le même onglet). */}
            <a
              href="#/"
              title="Retour au site"
              className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 font-semibold text-marque"
            >
              <House className="size-5 sm:size-4" />
              <span className="hidden sm:inline">Voir le site</span>
            </a>
            {connecte && (
              <span className="flex items-center rounded-full bg-carte">
                <button
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full pr-2 pl-1 text-muet hover:text-encre"
                  onClick={() => setMonCompte(true)}
                  title="Mon compte : mot de passe, appareils connectés"
                >
                  <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-marque to-accent font-bold text-white">
                    {profil.nom.charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden font-semibold text-encre sm:inline">{profil.nom}</span>
                </button>
                <button
                  className="grid size-11 cursor-pointer place-items-center rounded-full text-muet hover:text-danger"
                  onClick={() => void deconnexion()}
                  title="Se déconnecter"
                  aria-label="Se déconnecter"
                >
                  <LogOut className="size-4" />
                </button>
              </span>
            )}
            {monCompte && <MonCompte email={profil.email} fermer={() => setMonCompte(false)} />}
          </div>
        </div>
        {/* Ordinateur et tablette : les rubriques en pastilles. Téléphone : barre en bas de l'écran. */}
        <nav aria-label="Rubriques" className="mt-3 hidden flex-wrap gap-1.5 md:flex">
          {groupes.map((g) => (
            <a
              key={g.label}
              href={`#gestion/${g.vues[0].id}`}
              className={`relative flex min-h-10 flex-none items-center rounded-full px-4 text-sm font-semibold transition-colors ${g === groupe ? 'text-white' : 'bg-carte text-muet hover:text-encre'}`}
            >
              {g === groupe && (
                <motion.span
                  layoutId="rubrique-active"
                  className="absolute inset-0 rounded-full bg-gradient-to-r from-marque to-accent-fonce shadow-lg shadow-marque/25"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <g.icone className="relative mr-1.5 size-4" />
              <span className="relative">{g.label}</span>
              {g !== groupe && <Pastille n={compteurs[g.label]} />}
            </a>
          ))}
        </nav>
        <p className="mt-2 font-titre text-lg font-bold md:hidden">{groupe.label}</p>
        <nav
          aria-label={groupe.label}
          className="-mx-1 mt-1 flex flex-wrap gap-1.5 pb-3 md:mx-0 md:flex-nowrap md:gap-1 md:overflow-x-auto md:pb-0"
        >
          {groupe.vues.map((v) => {
            const actif = v.id === active.id
            return (
              <a
                key={v.id}
                ref={actif ? ongletActif : undefined}
                href={`#gestion/${v.id}`}
                className={`relative flex min-h-10 flex-none items-center rounded-full px-3.5 text-sm font-semibold transition-colors md:min-h-11 md:rounded-none md:text-base ${actif ? 'bg-marque-doux text-marque md:bg-transparent' : 'bg-carte text-muet hover:text-encre md:bg-transparent'}`}
              >
                {v.label}
                <Pastille n={compteurs[v.id]} />
                {actif && (
                  <motion.span
                    layoutId="onglet-actif"
                    className="absolute inset-x-2 -bottom-px hidden h-[3px] rounded-full bg-gradient-to-r from-marque to-accent md:block"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                )}
              </a>
            )
          })}
        </nav>
      </header>
      <main className="mx-auto max-w-[1240px] px-[max(4vw,16px)] pt-5 pb-32 md:pt-6 md:pb-16">
        <TransitionOnglet key={active.id} cle={active.id}>
          <Suspense fallback={<Chargement />}>
            <active.Page />
          </Suspense>
        </TransitionOnglet>
      </main>
      <BarreMobile groupes={groupes} groupe={groupe} compteurs={compteurs} />
      {dialogue}
    </>
  )
}

/** Téléphone : les rubriques dans une barre flottante en bas de l'écran, comme une application. */
function BarreMobile({
  groupes,
  groupe,
  compteurs,
}: {
  groupes: typeof GROUPES
  groupe: (typeof GROUPES)[number]
  compteurs: Record<string, number>
}) {
  return (
    <nav
      aria-label="Rubriques"
      className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex rounded-3xl border border-white/10 bg-nuit/90 p-1.5 shadow-2xl shadow-nuit/40 backdrop-blur-xl md:hidden print:hidden"
    >
      {groupes.map((g) => {
        const actif = g === groupe
        const court =
          { 'Ma boutique': 'Boutique', Facturation: 'Factures', 'Espace clients': 'Clients', Administration: 'Admin' }[
            g.label
          ] ?? g.label
        return (
          <a
            key={g.label}
            href={`#gestion/${g.vues[0].id}`}
            aria-current={actif ? 'page' : undefined}
            className={`relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-semibold transition-colors ${actif ? 'text-white' : 'text-white/55'}`}
          >
            {actif && (
              <motion.span
                layoutId="barre-mobile"
                className="absolute inset-0 rounded-2xl bg-gradient-to-br from-marque to-accent-fonce shadow-lg shadow-accent/20"
                transition={{ type: 'spring', stiffness: 450, damping: 34 }}
              />
            )}
            <span className="relative">
              <g.icone className="size-5" />
              {!actif && compteurs[g.label] ? (
                <span className="absolute -top-1.5 -right-2.5 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] leading-4 font-bold text-white">
                  {compteurs[g.label]}
                </span>
              ) : null}
            </span>
            <span className="relative">{court}</span>
          </a>
        )
      })}
    </nav>
  )
}

/** Petit voyant : données à jour, en attente (hors ligne) ou erreur. */
function IndicateurSync() {
  const { etape, enAttente, derniere, message } = useEtatSync()
  const attente = enAttente ? ` · ${enAttente} modification(s) en attente` : ''
  const [couleur, texte] = {
    local: ['bg-muet', 'Données sur cet appareil uniquement'],
    inactif: ['bg-muet', 'Synchronisation…'],
    'en-cours': ['bg-amber-500', 'Synchronisation…'],
    'hors-ligne': ['bg-amber-500', `Hors connexion${attente}`],
    'a-jour': [
      'bg-emerald-600',
      `À jour${derniere ? ` (${derniere.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })})` : ''}${attente}`,
    ],
    erreur: ['bg-danger', `Erreur de synchronisation${attente}`],
  }[etape]
  return (
    <button
      className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 text-muet"
      title={`${texte}${message ? ` · ${message}` : ''} (toucher pour synchroniser)`}
      onClick={() => void synchroniser()}
    >
      <span className={`size-2.5 flex-none rounded-full ${couleur}`} />
      <span className="hidden sm:inline">{texte}</span>
    </button>
  )
}
