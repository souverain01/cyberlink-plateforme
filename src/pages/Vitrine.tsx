import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from 'motion/react'
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Building2,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Images,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Music2,
  Phone,
  Play,
  Quote,
  ShoppingBag,
  Sparkles,
  Star,
  UserRound,
  X,
} from 'lucide-react'
import type { Realisation, Retour } from '../lib/db'
import { useDonneesVitrine, type DonneesVitrine } from '../lib/vitrineDonnees'
import { lienWhatsapp } from '../lib/format'
import { ENTREPRISE } from '../lib/entreprise'
import { FormulaireDemandeService } from '../components/DemandeService'
import { FormulaireDemande } from '../components/FormulaireDemande'
import { Apparition, Compteur } from '../components/anime'
import { Etoiles } from '../components/ui'
import { TitreAnime } from '../components/TitreAnime'
import { MotsBascule, TitreBascule } from '../components/TexteBascule'
import { FondTerrain3D } from '../components/FondTerrain3D'
import { BouclierAnime } from '../components/BouclierAnime'
import { defilerVers, useDefilementFluide } from '../lib/defilement'
import { BandePhotos } from '../components/FondPhotos'
import { Services } from '../components/Services'
import { BoutiqueEnLigne } from '../components/BoutiqueEnLigne'
import { PHOTOS_TERRAIN } from '../lib/terrain'
import { SANS_REDUCTION, gsap, useGSAP } from '../lib/gsap'
import { useEffetsDefilement } from '../lib/effetsDefilement'

const dateLisible = (d: string) =>
  d ? new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : ''

const ANNEE = new Date().getFullYear()
const CONTENU = 'mx-auto max-w-[1240px] px-[max(4vw,16px)]'
const EASE = [0.22, 1, 0.36, 1] as const
const COULEURS_ONGLETS: Record<string, string> = {
  accueil: '#22d3ee',
  boutique: '#29abe2',
  services: '#34d399',
  realisations: '#fbbf24',
  temoignages: '#fb7185',
  'a-propos': '#a78bfa',
  contact: '#38bdf8',
  espace: '#818cf8',
  membre: '#2dd4bf',
  devis: '#29abe2',
}
const COULEURS_ONGLETS_CLAIRES: Record<string, string> = {
  accueil: '#0e7490',
  boutique: '#0875a5',
  services: '#047857',
  realisations: '#a16207',
  temoignages: '#be123c',
  'a-propos': '#6d28d9',
  contact: '#0369a1',
  espace: '#4338ca',
  membre: '#0f766e',
  devis: '#0875a5',
}

/** Fait défiler jusqu'à une section sans changer de page. */
function allerA(id: string, apres?: () => void) {
  return (e: MouseEvent) => {
    e.preventDefault()
    history.replaceState(null, '', `#/${id}`)
    if (!apres) return defilerVers(document.getElementById(id))
    // Menu du téléphone : il se replie d'abord (0,3 s), sinon le navigateur annule le défilement.
    apres()
    setTimeout(() => defilerVers(document.getElementById(id)), 350)
  }
}

/** Site public : présente l'entreprise, ses réalisations et ses projets. */
export default function Vitrine() {
  useDefilementFluide()
  const donnees = useDonneesVitrine()
  const [ouverte, setOuverte] = useState<Realisation | null>(null)
  const [sujet, setSujet] = useState('')
  const [onglet, setOnglet] = useState<'devis' | 'avis'>(() => (location.hash === '#/avis' ? 'avis' : 'devis'))

  useEffect(() => {
    if (!donnees) return
    document.title = donnees.infos.nom
    // Lien « #/avis » envoyé aux clients après une intervention, « #/devis » pour une demande de devis.
    const section = location.hash.slice(2)
    if (['accueil', 'boutique', 'avis', 'devis', 'realisations', 'contact', 'services'].includes(section))
      setTimeout(() => document.getElementById(section === 'avis' ? 'devis' : section)?.scrollIntoView(), 80)
  }, [donnees])

  if (!donnees)
    return (
      <div className="grid min-h-dvh place-items-center bg-nuit">
        <motion.div
          className="size-10 rounded-full border-4 border-white/20 border-t-accent"
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }}
        />
      </div>
    )

  const { infos } = donnees
  /** Pré-remplit le formulaire de devis et y descend. */
  const demanderDevis = (sujetDevis: string) => {
    setSujet(`${sujetDevis}\n`)
    setOnglet('devis')
    defilerVers(document.getElementById('devis'))
  }
  return (
    <div className="min-h-dvh overflow-x-clip pb-10">
      <BarreProgression />
      <EnTete donnees={donnees} />
      <Hero donnees={donnees} demander={demanderDevis} />
      <Services demander={demanderDevis} />
      <BoutiqueEnLigne
        nom={infos.nom}
        whatsapp={infos.whatsapp}
        adresse={infos.adresse}
        alerteActive={Boolean(infos.alerteWhatsapp || infos.alerteWhatsappCle)}
      />
      <Chiffres donnees={donnees} />
      <Realisations donnees={donnees} ouvrir={setOuverte} />
      <Temoignages donnees={donnees} />
      <APropos donnees={donnees} />
      <SectionDevis whatsapp={infos.whatsapp} sujet={sujet} onglet={onglet} setOnglet={setOnglet} />
      <Contact donnees={donnees} />
      <PiedDePage nom={infos.nom} />
      {infos.whatsapp && <BoutonWhatsapp numero={infos.whatsapp} nom={infos.nom} />}

      <AnimatePresence>
        {ouverte && (
          <Detail
            key={ouverte.id}
            r={ouverte}
            fermer={() => setOuverte(null)}
            demanderDevis={() => {
              setSujet(`Je suis intéressé(e) par une réalisation comme « ${ouverte.titre} ».\n`)
              setOnglet('devis')
              setOuverte(null)
              setTimeout(() => document.getElementById('devis')?.scrollIntoView({ behavior: 'smooth' }), 300)
            }}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

/** Fine barre colorée en haut de l'écran qui avance avec le défilement. */
function BarreProgression() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 30 })
  return <motion.div className="fixed inset-x-0 top-0 z-50 h-1 origin-left bg-accent" style={{ scaleX }} />
}

function EnTete({ donnees: { infos, temoignages } }: { donnees: DonneesVitrine }) {
  const { scrollY } = useScroll()
  const mouvementReduit = useReducedMotion()
  const [compact, setCompact] = useState(false)
  const [menu, setMenu] = useState(false)
  useMotionValueEvent(scrollY, 'change', (y) => setCompact(y > 40))
  const clair = compact || menu
  const [survol, setSurvol] = useState<string | null>(null)
  const liens = [
    ['accueil', 'Accueil'],
    ['boutique', 'Boutique'],
    ['services', 'Services'],
    ['realisations', 'Réalisations'],
    ...(temoignages.length ? [['temoignages', 'Avis']] : []),
    ...(infos.aPropos ? [['a-propos', 'À propos']] : []),
    ['contact', 'Contact'],
  ]

  return (
    <motion.header
      initial={{ y: -80 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.6, ease: EASE }}
      className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${clair ? 'border-b border-ligne bg-fond/85 shadow-sm backdrop-blur-xl' : 'bg-transparent'}`}
    >
      <div className={`${CONTENU} flex items-center justify-between gap-4 py-3`}>
        <a href="#/" className={`flex min-w-0 items-center gap-2.5 ${clair ? 'text-encre' : 'text-white'}`}>
          <span className="flex-none rounded-xl bg-white px-2 py-1 shadow-lg shadow-black/10">
            <img src="logo.png" alt={infos.nom} className="h-10 w-auto" />
          </span>
        </a>
        <nav className="hidden items-center gap-1 text-sm font-semibold lg:flex">
          <div className="flex" onPointerLeave={() => setSurvol(null)}>
            {liens.map(([id, label], i) => {
              const couleur = COULEURS_ONGLETS[id] ?? '#29abe2'
              const couleurTexte = COULEURS_ONGLETS_CLAIRES[id] ?? '#334155'
              return (
                <motion.a
                  key={id}
                  href={`#/${id}`}
                  onClick={allerA(id)}
                  onPointerEnter={() => setSurvol(id)}
                  initial={{ opacity: 0, y: -14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 + i * 0.07 }}
                  whileHover={{ y: -2, scale: 1.04, color: clair ? couleurTexte : couleur }}
                  whileTap={{ scale: 0.96 }}
                  style={{ color: clair ? couleurTexte : undefined }}
                  className={`relative isolate flex items-center gap-1.5 rounded-full px-3.5 py-2 transition-colors ${id === 'boutique' ? 'font-bold text-accent' : clair ? 'text-muet hover:text-encre' : 'text-white/80 hover:text-white'}`}
                >
                  {id === 'boutique' && (
                    <>
                      <motion.span
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-1 -z-10 rounded-full border border-accent/70"
                        animate={mouvementReduit ? { opacity: 0 } : { scale: [1, 1.18, 1], opacity: [0.55, 0, 0.55] }}
                        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                      />
                      <ShoppingBag aria-hidden="true" className="relative z-10 size-4" />
                    </>
                  )}
                  {survol === id && (
                    <>
                      <motion.span
                        layoutId="bulle-menu"
                        className="absolute inset-0 -z-10 rounded-full"
                        style={{ backgroundColor: `${couleur}18` }}
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      />
                      {id !== 'boutique' && (
                        <motion.span
                          aria-hidden="true"
                          className="pointer-events-none absolute -inset-1 z-0 rounded-full border"
                          style={{ borderColor: couleur, boxShadow: `0 0 14px ${couleur}55` }}
                          initial={{ opacity: 0, scale: 0.88 }}
                          animate={{ opacity: 0.85, scale: 1.04 }}
                          exit={{ opacity: 0, scale: 1.16 }}
                          transition={{ duration: 0.22, ease: EASE }}
                        />
                      )}
                    </>
                  )}
                  <span className="relative z-10">{label}</span>
                </motion.a>
              )
            })}
          </div>
          <a
            href="#/espace"
            className={`ml-1 flex items-center gap-1.5 rounded-full border px-3.5 py-2 transition ${clair ? 'border-marque/30 text-marque hover:bg-marque-doux' : 'border-white/25 text-white hover:bg-white/10'}`}
          >
            <UserRound className="size-4" /> Espace clients
          </a>
          <a
            href="#/devis"
            onClick={allerA('devis')}
            className="ml-2 flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-nuit shadow-lg shadow-accent/25 transition hover:-translate-y-0.5 hover:shadow-accent/40"
          >
            Devis gratuit <ArrowRight className="size-4" />
          </a>
        </nav>
        <button
          className={`grid size-11 place-items-center rounded-xl lg:hidden ${clair ? 'text-encre' : 'text-white'}`}
          aria-label={menu ? 'Fermer le menu' : 'Ouvrir le menu'}
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </div>
      <AnimatePresence>
        {menu && (
          <motion.nav
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="overflow-hidden lg:hidden"
          >
            <div className={`${CONTENU} flex flex-col gap-1 pb-4`}>
              {[
                ...liens,
                ['espace', 'Espace clients'],
                ['membre', 'Espace membre'],
                ['devis', 'Demander un devis'],
              ].map(([id, label], i) => {
                const couleur = COULEURS_ONGLETS[id] ?? '#29abe2'
                const couleurTexte = COULEURS_ONGLETS_CLAIRES[id] ?? '#334155'
                return (
                  <motion.a
                    key={id}
                    href={`#/${id}`}
                    onClick={id === 'espace' || id === 'membre' ? undefined : allerA(id, () => setMenu(false))}
                    initial={{ x: -16, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    transition={{ delay: 0.05 * i }}
                    whileHover={{ x: 4, ...(id === 'devis' ? {} : { color: couleur }) }}
                    whileTap={{ scale: 0.98 }}
                    style={
                      id === 'devis'
                        ? undefined
                        : {
                            color: couleurTexte,
                            backgroundColor: `${couleur}0c`,
                            border: `1px solid ${couleur}25`,
                          }
                    }
                    className={`relative isolate flex min-h-12 items-center gap-2 overflow-visible rounded-xl px-3 font-semibold ${id === 'boutique' ? 'text-accent' : id === 'devis' ? 'bg-accent text-nuit' : ''}`}
                  >
                    {id === 'boutique' && (
                      <>
                        <motion.span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 z-0 rounded-xl border border-accent/50"
                          animate={
                            mouvementReduit ? { opacity: 0 } : { scale: [1, 1.035, 1], opacity: [0.6, 0.15, 0.6] }
                          }
                          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                        />
                        <ShoppingBag aria-hidden="true" className="relative z-10 size-4" />
                      </>
                    )}
                    <span className="relative z-10">{label}</span>
                  </motion.a>
                )
              })}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </motion.header>
  )
}

function Hero({ donnees: { infos }, demander }: { donnees: DonneesVitrine; demander: (sujet: string) => void }) {
  const section = useRef<HTMLElement>(null)

  // En descendant, le contenu du haut s'éloigne doucement (effet de profondeur, GSAP ScrollTrigger).
  useGSAP(
    () => {
      gsap.matchMedia().add(SANS_REDUCTION, () => {
        gsap.to('[data-profondeur]', {
          yPercent: (i: number) => -12 - i * 10,
          opacity: 0.35,
          ease: 'none',
          scrollTrigger: { trigger: section.current, start: 'top top', end: 'bottom top', scrub: true },
        })
      })
    },
    { scope: section },
  )

  return (
    <section
      ref={section}
      id="accueil"
      className="relative isolate scroll-mt-24 overflow-hidden bg-nuit pt-28 pb-36 text-white md:pt-36 md:pb-44"
    >
      <FondTerrain3D photos={PHOTOS_TERRAIN} section={section} />

      <div className={`${CONTENU} grid items-center gap-14 lg:grid-cols-[1.15fr_1fr]`}>
        <div data-profondeur>
          {infos.slogan && (
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-sm font-medium text-white/90 backdrop-blur"
            >
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-halo rounded-full bg-accent" />
                <span className="relative inline-flex size-2 rounded-full bg-accent" />
              </span>
              {infos.slogan}
            </motion.p>
          )}
          <TitreBascule
            texte={infos.nom}
            className="font-titre text-[clamp(2.6rem,7vw,5rem)] leading-[1.05] font-bold"
          />
          <MotsBascule
            debut="La technologie qui protège votre"
            mots={['monde', 'entreprise', 'maison', 'boutique', 'réseau', 'famille']}
            className="mt-4 font-titre text-[clamp(1.25rem,2.6vw,1.9rem)] font-semibold text-white/90"
          />
          {infos.presentation && (
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6, duration: 0.7 }}
              className="mt-6 max-w-xl text-lg text-white/75 md:text-xl"
            >
              {infos.presentation}
            </motion.p>
          )}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.75, duration: 0.7 }}
            className="mt-9 flex flex-wrap gap-3"
          >
            <a
              href="#/devis"
              onClick={allerA('devis')}
              className="group flex min-h-13 items-center gap-2 rounded-full bg-accent px-7 font-bold text-nuit shadow-xl shadow-accent/30 transition hover:-translate-y-0.5"
            >
              Demander un devis
              <ArrowRight className="size-5 transition group-hover:translate-x-1" />
            </a>
            <a
              href="#/realisations"
              onClick={allerA('realisations')}
              className="flex min-h-13 items-center gap-2 rounded-full border border-white/20 bg-white/5 px-7 font-semibold backdrop-blur transition hover:bg-white/10"
            >
              <Images className="size-5" /> Nos réalisations
            </a>
          </motion.div>
        </div>

        <div data-profondeur>
          <BouclierAnime demander={demander} />
        </div>
      </div>
    </section>
  )
}

/** Photos des réalisations en cartes flottantes (ou une carte décorative s'il n'y en a pas encore). */
function Chiffres({ donnees: { realisations, temoignages } }: { donnees: DonneesVitrine }) {
  const moyenne = temoignages.length ? temoignages.reduce((s, t) => s + t.note, 0) / temoignages.length : 0
  const stats = [
    { icone: Briefcase, valeur: realisations.length, label: 'réalisations présentées' },
    { icone: FileText, valeur: realisations.filter((r) => r.type === 'Projet').length, label: 'projets' },
    { icone: MessageCircle, valeur: temoignages.length, label: 'avis clients' },
    { icone: Star, valeur: moyenne, decimales: 1, suffixe: '/5', label: 'note moyenne' },
  ].filter((s) => s.valeur > 0)
  if (!stats.length) return <div className="h-0" />

  return (
    <div className={`${CONTENU} relative z-10 -mt-20`}>
      <Apparition>
        <div
          className="grid gap-px overflow-hidden rounded-3xl border border-ligne bg-ligne shadow-2xl shadow-black/10"
          style={{ gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, 200px), 1fr))` }}
        >
          {stats.map(({ icone: Icone, valeur, label, decimales, suffixe }) => (
            <div key={label} className="flex items-center gap-4 bg-fond p-6">
              <span className="grid size-12 flex-none place-items-center rounded-2xl bg-marque-doux text-marque">
                <Icone className="size-6" />
              </span>
              <div>
                <div className="font-titre text-3xl tabular-nums">
                  <Compteur valeur={valeur} decimales={decimales} suffixe={suffixe} />
                </div>
                <div className="text-sm text-muet">{label}</div>
              </div>
            </div>
          ))}
        </div>
      </Apparition>
    </div>
  )
}

function TitreSection({ surtitre, titre, children }: { surtitre: string; titre: string; children?: ReactNode }) {
  return (
    <Apparition className="mb-10 max-w-2xl">
      <p className="mb-3 inline-flex items-center gap-2 text-sm font-bold tracking-widest text-marque uppercase">
        <span className="h-0.5 w-8 rounded bg-accent" /> {surtitre}
      </p>
      <TitreAnime className="font-titre text-[clamp(2rem,4.5vw,3rem)] leading-tight">{titre}</TitreAnime>
      {children && <p className="mt-3 text-lg text-muet">{children}</p>}
    </Apparition>
  )
}

function Realisations({
  donnees: { realisations },
  ouvrir,
}: {
  donnees: DonneesVitrine
  ouvrir: (r: Realisation) => void
}) {
  const [filtre, setFiltre] = useState('Tout')
  const types = ['Tout', ...new Set(realisations.map((r) => r.type))]
  const visibles = filtre === 'Tout' ? realisations : realisations.filter((r) => r.type === filtre)
  const section = useRef<HTMLElement>(null)
  useEffetsDefilement(section, [filtre, visibles.length])

  return (
    <section ref={section} id="realisations" className={`${CONTENU} scroll-mt-20 py-24`}>
      <TitreSection surtitre="Portfolio" titre="Nos réalisations et projets">
        Un aperçu de notre travail, chantier après chantier.
      </TitreSection>

      {types.length > 2 && (
        <Apparition className="mb-8 flex flex-wrap gap-2">
          {types.map((t) => (
            <button
              key={t}
              onClick={() => setFiltre(t)}
              className={`relative min-h-11 cursor-pointer rounded-full px-5 font-semibold transition-colors ${t === filtre ? 'text-white' : 'text-muet hover:text-encre'}`}
            >
              {t === filtre && (
                <motion.span
                  layoutId="filtre-actif"
                  className="absolute inset-0 -z-0 rounded-full bg-marque"
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                />
              )}
              <span className="relative">{t}</span>
            </button>
          ))}
        </Apparition>
      )}

      {visibles.length ? (
        <motion.div layout className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {visibles.map((r, i) => (
              <motion.button
                layout
                key={r.id}
                onClick={() => ouvrir(r)}
                initial={{ opacity: 0, y: 40, scale: 0.96 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, margin: '-40px' }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.55, delay: (i % 3) * 0.08, ease: EASE }}
                whileHover={{ y: -8 }}
                className={`group relative cursor-pointer overflow-hidden rounded-3xl bg-carte text-left shadow-sm ring-1 ring-ligne transition-shadow hover:shadow-2xl ${r.enAvant && filtre === 'Tout' && i === 0 ? 'sm:col-span-2 lg:row-span-2' : ''}`}
              >
                <div
                  data-parallaxe
                  className={`overflow-hidden ${r.enAvant && filtre === 'Tout' && i === 0 ? 'aspect-[4/3] lg:aspect-auto lg:h-full' : 'aspect-[4/3]'}`}
                >
                  {r.images[0] ? (
                    <img
                      src={r.images[0]}
                      alt={r.titre}
                      loading="lazy"
                      className="size-full object-cover transition duration-700 group-hover:scale-110"
                    />
                  ) : (
                    <div className="grid size-full place-items-center bg-gradient-to-br from-marque to-nuit">
                      <Images className="size-12 text-white/40" />
                    </div>
                  )}
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                  <div className="mb-2 flex flex-wrap gap-1.5 text-xs font-bold uppercase">
                    <span className="rounded-full bg-white/15 px-2.5 py-1 backdrop-blur">{r.type}</span>
                    {r.enAvant && <span className="rounded-full bg-accent px-2.5 py-1 text-nuit">À la une</span>}
                  </div>
                  <h3 className="font-titre text-xl leading-snug">{r.titre}</h3>
                  {(r.client || r.date) && (
                    <p className="mt-1 text-sm text-white/70">
                      {[r.client, dateLisible(r.date)].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <span className="absolute top-4 right-4 grid size-11 translate-y-2 place-items-center rounded-full bg-white text-nuit opacity-0 shadow-lg transition duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                  <ArrowUpRight className="size-5" />
                </span>
              </motion.button>
            ))}
          </AnimatePresence>
        </motion.div>
      ) : (
        <Apparition>
          <div data-vitesse>
            <BandePhotos photos={PHOTOS_TERRAIN} />
          </div>
        </Apparition>
      )}
    </section>
  )
}

function Temoignages({ donnees: { temoignages } }: { donnees: DonneesVitrine }) {
  const section = useRef<HTMLElement>(null)
  useEffetsDefilement(section, [temoignages.length])
  if (!temoignages.length) return null
  const defilant = temoignages.length >= 3
  return (
    <section ref={section} id="temoignages" className="scroll-mt-20 bg-carte py-24">
      <div className={CONTENU}>
        <TitreSection surtitre="Témoignages" titre="Ils nous font confiance" />
      </div>
      {defilant ? (
        <div
          data-vitesse
          className="group overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]"
        >
          <div className="flex w-max animate-defile gap-5 px-2.5 group-hover:[animation-play-state:paused]">
            {[...temoignages, ...temoignages].map((t, i) => (
              <CarteTemoignage key={`${t.id}-${i}`} t={t} />
            ))}
          </div>
        </div>
      ) : (
        <div className={`${CONTENU} flex flex-wrap gap-5`}>
          {temoignages.map((t, i) => (
            <Apparition key={t.id} delai={i * 0.1}>
              <CarteTemoignage t={t} />
            </Apparition>
          ))}
        </div>
      )}
    </section>
  )
}

function CarteTemoignage({ t }: { t: Retour }) {
  return (
    <figure className="flex w-[min(85vw,360px)] flex-none flex-col rounded-3xl border border-ligne bg-fond p-7 shadow-sm">
      <Quote className="size-8 text-accent" />
      <blockquote className="mt-3 flex-1 text-lg leading-relaxed whitespace-pre-line">{t.commentaire}</blockquote>
      <figcaption className="mt-5 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-full bg-gradient-to-br from-marque to-nuit font-bold text-white">
          {(t.nom || 'C').charAt(0).toUpperCase()}
        </span>
        <span>
          <b className="block">{t.nom || 'Un client'}</b>
          <Etoiles note={t.note} />
        </span>
      </figcaption>
    </figure>
  )
}

function APropos({ donnees: { infos } }: { donnees: DonneesVitrine }) {
  const section = useRef<HTMLElement>(null)
  useEffetsDefilement(section)
  if (!infos.aPropos) return null
  return (
    <section
      ref={section}
      id="a-propos"
      className={`${CONTENU} grid scroll-mt-20 items-center gap-12 py-24 lg:grid-cols-2`}
    >
      <div>
        <TitreSection surtitre="Qui sommes-nous" titre="À propos de nous" />
        <Apparition delai={0.1}>
          <p className="text-lg leading-relaxed whitespace-pre-line text-muet">{infos.aPropos}</p>
        </Apparition>
      </div>
      <Apparition delai={0.2}>
        <div
          data-bascule
          className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-marque to-nuit p-10 text-white shadow-2xl"
        >
          <motion.div
            aria-hidden
            className="absolute -top-16 -right-16 size-56 rounded-full bg-accent/30 blur-3xl"
            animate={{ scale: [1, 1.25, 1] }}
            transition={{ duration: 8, repeat: Infinity }}
          />
          <Sparkles className="size-10 text-accent" />
          <p className="mt-5 font-titre text-3xl leading-snug">{infos.slogan || infos.nom}</p>
          <div className="mt-8 space-y-3 text-white/80">
            {infos.horaires && (
              <p className="flex items-center gap-3">
                <Clock className="size-5 text-accent" /> {infos.horaires}
              </p>
            )}
            {infos.adresse && (
              <p className="flex items-center gap-3">
                <MapPin className="size-5 text-accent" /> {infos.adresse}
              </p>
            )}
          </div>
        </div>
      </Apparition>
    </section>
  )
}

function SectionDevis({
  whatsapp,
  sujet,
  onglet,
  setOnglet,
}: {
  whatsapp: string
  sujet: string
  onglet: 'devis' | 'avis'
  setOnglet: (o: 'devis' | 'avis') => void
}) {
  const section = useRef<HTMLElement>(null)
  useEffetsDefilement(section)
  return (
    <section
      ref={section}
      data-rideau
      id="devis"
      className="relative isolate scroll-mt-16 overflow-hidden bg-nuit py-24 text-white"
    >
      <motion.div
        aria-hidden
        className="absolute top-1/2 -left-40 -z-10 size-[480px] rounded-full bg-marque/40 blur-[120px]"
        animate={{ y: ['-50%', '-30%', '-50%'] }}
        transition={{ duration: 12, repeat: Infinity }}
      />
      <div id="avis" className={`${CONTENU} grid scroll-mt-16 items-start gap-12 lg:grid-cols-[1fr_1.2fr]`}>
        <Apparition>
          <p className="mb-3 inline-flex items-center gap-2 text-sm font-bold tracking-widest text-accent uppercase">
            <span className="h-0.5 w-8 rounded bg-accent" /> Parlons de votre projet
          </p>
          <h2 className="font-titre text-[clamp(2rem,4.5vw,3rem)] leading-tight">
            {onglet === 'devis' ? 'Demandez votre devis gratuit' : 'Votre avis compte'}
          </h2>
          <p className="mt-4 text-lg text-white/70">
            {onglet === 'devis'
              ? 'Décrivez votre besoin en quelques mots : nous vous recontactons rapidement, sans engagement.'
              : 'Nous sommes intervenus chez vous ? Dites-nous ce que vous en avez pensé, cela nous aide à nous améliorer.'}
          </p>
          <ul className="mt-8 space-y-4">
            {['Réponse personnalisée', 'Gratuit et sans engagement', 'Échange possible sur WhatsApp'].map((t, i) => (
              <motion.li
                key={t}
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: 0.2 + i * 0.12 }}
                className="flex items-center gap-3"
              >
                <span className="grid size-8 place-items-center rounded-full bg-accent/15 text-accent">✓</span>
                {t}
              </motion.li>
            ))}
          </ul>
        </Apparition>

        <Apparition delai={0.15}>
          <div className="rounded-[2rem] bg-fond p-6 text-encre shadow-2xl sm:p-8">
            <div className="mb-6 grid grid-cols-2 gap-1 rounded-full bg-carte p-1">
              {(
                [
                  ['devis', 'Demander un devis'],
                  ['avis', 'Donner mon avis'],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  onClick={() => setOnglet(k)}
                  className={`relative min-h-11 cursor-pointer rounded-full text-sm font-bold transition-colors ${onglet === k ? 'text-white' : 'text-muet'}`}
                >
                  {onglet === k && (
                    <motion.span
                      layoutId="onglet-formulaire"
                      className="absolute inset-0 rounded-full bg-marque"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    />
                  )}
                  <span className="relative">{l}</span>
                </button>
              ))}
            </div>
            <AnimatePresence mode="wait">
              <motion.div
                key={onglet}
                initial={{ opacity: 0, x: onglet === 'devis' ? -20 : 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: onglet === 'devis' ? 20 : -20 }}
                transition={{ duration: 0.25 }}
              >
                {onglet === 'devis' ? (
                  <FormulaireDemandeService messageInitial={sujet} whatsapp={whatsapp} />
                ) : (
                  <FormulaireDemande type="avis" whatsapp={whatsapp} />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </Apparition>
      </div>
    </section>
  )
}

/** Réseaux sociaux renseignés dans « Site internet » (les vides ne s'affichent pas). */
function reseauxDe(infos: DonneesVitrine['infos']) {
  return [
    infos.facebook && {
      nom: 'Facebook',
      lien: infos.facebook,
      couleur: 'bg-[#1877f2]',
      icone: <b className="text-xl">f</b>,
    },
    infos.instagram && {
      nom: 'Instagram',
      lien: infos.instagram,
      couleur: 'bg-gradient-to-br from-[#f58529] via-[#dd2a7b] to-[#8134af]',
      icone: <Camera className="size-5" />,
    },
    infos.tiktok && { nom: 'TikTok', lien: infos.tiktok, couleur: 'bg-black', icone: <Music2 className="size-5" /> },
    infos.linkedin && { nom: 'LinkedIn', lien: infos.linkedin, couleur: 'bg-[#0a66c2]', icone: <b>in</b> },
    infos.youtube && {
      nom: 'YouTube',
      lien: infos.youtube,
      couleur: 'bg-[#ff0000]',
      icone: <Play className="size-5" />,
    },
  ].filter(Boolean) as { nom: string; lien: string; couleur: string; icone: ReactNode }[]
}

function Contact({ donnees: { infos } }: { donnees: DonneesVitrine }) {
  // Tous les numéros imprimés sur les factures, plus celui du site s'il est différent.
  const chiffres = (t: string) => t.replace(/\D/g, '').slice(-8)
  const telephones = [infos.telephone, ...ENTREPRISE.telephones].filter(
    (t, i, liste) => t && liste.findIndex((x) => chiffres(x) === chiffres(t)) === i,
  )
  const reseaux = reseauxDe(infos)
  const carte =
    'group block h-full rounded-3xl border border-ligne bg-carte p-6 break-words transition-shadow hover:shadow-xl'
  const pastille =
    'grid size-12 place-items-center rounded-2xl text-white transition group-hover:rotate-6 group-hover:text-nuit'

  return (
    <section id="contact" className={`${CONTENU} scroll-mt-20 py-24`}>
      <TitreSection surtitre="Contact" titre="Nous trouver, nous joindre" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Apparition>
          <div className={carte}>
            <span className={`${pastille} bg-marque group-hover:bg-accent`}>
              <Phone className="size-6" />
            </span>
            <span className="mt-5 block text-sm font-semibold text-muet">Téléphone</span>
            {telephones.map((t) => (
              <a
                key={t}
                href={`tel:${t.replace(/[^\d+]/g, '')}`}
                className="mt-1 flex min-h-9 items-center font-semibold hover:text-marque"
              >
                {t}
              </a>
            ))}
          </div>
        </Apparition>
        <Apparition delai={0.08}>
          <motion.a
            href={lienWhatsapp(infos.whatsapp)}
            target="_blank"
            rel="noreferrer"
            whileHover={{ y: -6 }}
            className={carte}
          >
            <span className={`${pastille} bg-[#25d366] group-hover:bg-accent`}>
              <MessageCircle className="size-6" />
            </span>
            <span className="mt-5 block text-sm font-semibold text-muet">WhatsApp</span>
            <span className="mt-1 block font-semibold">{infos.whatsapp}</span>
            <span className="mt-1 block text-sm text-muet">Écrivez-nous, réponse rapide</span>
          </motion.a>
        </Apparition>
        <Apparition delai={0.16}>
          <motion.a href={`mailto:${infos.email}`} whileHover={{ y: -6 }} className={carte}>
            <span className={`${pastille} bg-marque group-hover:bg-accent`}>
              <Mail className="size-6" />
            </span>
            <span className="mt-5 block text-sm font-semibold text-muet">E-mail</span>
            <span className="mt-1 block font-semibold lg:text-[15px] lg:tracking-tight">{infos.email}</span>
          </motion.a>
        </Apparition>
        <Apparition delai={0.24}>
          <motion.a
            href={`https://www.google.com/maps/search/${encodeURIComponent(infos.adresse)}`}
            target="_blank"
            rel="noreferrer"
            whileHover={{ y: -6 }}
            className={carte}
          >
            <span className={`${pastille} bg-marque group-hover:bg-accent`}>
              <MapPin className="size-6" />
            </span>
            <span className="mt-5 block text-sm font-semibold text-muet">Adresse</span>
            <span className="mt-1 block font-semibold">{infos.adresse}</span>
            {infos.horaires && (
              <span className="mt-1 flex items-center gap-1.5 text-sm text-muet">
                <Clock className="size-4 shrink-0" /> {infos.horaires}
              </span>
            )}
            <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-marque">
              Voir sur la carte <ArrowUpRight className="size-4" />
            </span>
          </motion.a>
        </Apparition>
      </div>

      <Apparition delai={0.1}>
        <div className="mt-8 grid gap-5 rounded-3xl border border-ligne bg-carte p-6 lg:grid-cols-[1fr_auto] lg:items-center">
          {/* Mentions reprises des factures : l'entreprise est identifiable et vérifiable. */}
          <div className="flex gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-nuit text-white">
              <Building2 className="size-6" />
            </span>
            <div className="text-sm">
              <b className="block text-base">{ENTREPRISE.raisonSociale}</b>
              <span className="block text-muet">{ENTREPRISE.activite}</span>
              <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muet">
                <span>
                  Siège : <b className="text-encre">{ENTREPRISE.siege}</b>
                </span>
                <span>
                  IFU : <b className="text-encre">{ENTREPRISE.ifu}</b>
                </span>
                <span>
                  RCCM : <b className="text-encre">{ENTREPRISE.rccm}</b>
                </span>
              </span>
            </div>
          </div>
          <div>
            <span className="mb-2 block text-sm font-semibold text-muet">Suivez-nous</span>
            <div className="flex flex-wrap gap-2">
              <a
                href={lienWhatsapp(infos.whatsapp)}
                target="_blank"
                rel="noreferrer"
                aria-label="WhatsApp"
                title="WhatsApp"
                className="grid size-11 place-items-center rounded-full bg-[#25d366] text-white transition hover:-translate-y-1"
              >
                <MessageCircle className="size-5" />
              </a>
              {reseaux.map((r) => (
                <a
                  key={r.nom}
                  href={r.lien}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={r.nom}
                  title={r.nom}
                  className={`grid size-11 place-items-center rounded-full text-white transition hover:-translate-y-1 ${r.couleur}`}
                >
                  {r.icone}
                </a>
              ))}
              <a
                href={`mailto:${infos.email}`}
                aria-label="E-mail"
                title="E-mail"
                className="grid size-11 place-items-center rounded-full bg-marque text-white transition hover:-translate-y-1"
              >
                <Mail className="size-5" />
              </a>
            </div>
          </div>
        </div>
      </Apparition>
    </section>
  )
}

function PiedDePage({ nom }: { nom: string }) {
  return (
    <footer className="bg-nuit text-white/60">
      <div className={`${CONTENU} flex flex-wrap items-center justify-between gap-3 py-8 pr-24 text-sm`}>
        <span>
          © {ANNEE} {nom}. Tous droits réservés.
        </span>
        <div className="flex flex-wrap gap-2">
          <a
            href="#/membre"
            className="rounded-full border border-white/15 px-4 py-2 transition hover:bg-white/10 hover:text-white"
          >
            Espace membre (équipe)
          </a>
          <a
            href="#gestion"
            className="rounded-full border border-white/15 px-4 py-2 transition hover:bg-white/10 hover:text-white"
          >
            Espace gestion
          </a>
        </div>
      </div>
    </footer>
  )
}

/** Bouton WhatsApp flottant en bas à droite, avec un halo qui pulse. */
function BoutonWhatsapp({ numero, nom }: { numero: string; nom: string }) {
  return (
    <motion.a
      href={lienWhatsapp(numero, `Bonjour ${nom}, `)}
      target="_blank"
      rel="noreferrer"
      aria-label="Nous écrire sur WhatsApp"
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={{ delay: 1.5, type: 'spring', stiffness: 260, damping: 18 }}
      whileHover={{ scale: 1.1 }}
      className="fixed right-5 bottom-15 z-40 grid size-15 place-items-center rounded-full bg-[#25d366] text-white shadow-xl shadow-black/25"
    >
      <span className="absolute inset-0 animate-halo rounded-full bg-[#25d366]" />
      <MessageCircle className="relative size-7" />
    </motion.a>
  )
}

function Detail({ r, fermer, demanderDevis }: { r: Realisation; fermer: () => void; demanderDevis: () => void }) {
  const [[photo, sens], setPhoto] = useState([0, 0])
  const nb = r.images.length
  const changer = (d: number) => nb > 1 && setPhoto(([p]) => [(p + d + nb) % nb, d])

  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fermer()
      if (e.key === 'ArrowRight') changer(1)
      if (e.key === 'ArrowLeft') changer(-1)
    }
    addEventListener('keydown', surTouche)
    document.body.style.overflow = 'hidden'
    return () => {
      removeEventListener('keydown', surTouche)
      document.body.style.overflow = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <motion.div
      data-lenis-prevent
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={r.titre}
      onClick={fermer}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className="relative max-h-[94dvh] w-full max-w-4xl overflow-y-auto rounded-t-[2rem] bg-fond shadow-2xl sm:rounded-[2rem]"
        onClick={(e) => e.stopPropagation()}
        initial={{ y: 80, scale: 0.96, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: 60, scale: 0.96, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      >
        <button
          onClick={fermer}
          aria-label="Fermer"
          className="absolute top-4 right-4 z-10 grid size-11 cursor-pointer place-items-center rounded-full bg-black/50 text-white backdrop-blur transition hover:bg-black/70"
        >
          <X className="size-5" />
        </button>

        {nb > 0 && (
          <div className="relative aspect-[16/10] overflow-hidden bg-black">
            <AnimatePresence initial={false} custom={sens}>
              <motion.img
                key={photo}
                src={r.images[photo]}
                alt={r.titre}
                custom={sens}
                className="absolute inset-0 size-full object-contain"
                initial={{ x: sens >= 0 ? '100%' : '-100%', opacity: 0.5 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: sens >= 0 ? '-100%' : '100%', opacity: 0.5 }}
                transition={{ duration: 0.45, ease: EASE }}
                drag={nb > 1 ? 'x' : false}
                dragConstraints={{ left: 0, right: 0 }}
                onDragEnd={(_, info) => {
                  if (info.offset.x < -60) changer(1)
                  if (info.offset.x > 60) changer(-1)
                }}
              />
            </AnimatePresence>
            {nb > 1 && (
              <>
                {[
                  [-1, ChevronLeft, 'left-3', 'Photo précédente'],
                  [1, ChevronRight, 'right-3', 'Photo suivante'],
                ].map(([d, Icone, place, label]) => {
                  const I = Icone as typeof ChevronLeft
                  return (
                    <button
                      key={String(d)}
                      onClick={() => changer(d as number)}
                      aria-label={label as string}
                      className={`absolute top-1/2 ${place} grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-white/85 text-nuit shadow-lg transition hover:scale-110`}
                    >
                      <I className="size-6" />
                    </button>
                  )
                })}
                <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
                  {r.images.map((_, i) => (
                    <button
                      key={i}
                      aria-label={`Photo ${i + 1}`}
                      onClick={() => setPhoto([i, i > photo ? 1 : -1])}
                      className={`h-2 cursor-pointer rounded-full transition-all ${i === photo ? 'w-7 bg-accent' : 'w-2 bg-white/60'}`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        <div className="p-6 sm:p-8">
          <span className="rounded-full bg-marque-doux px-3 py-1 text-xs font-bold text-marque uppercase">
            {r.type}
          </span>
          <h3 className="mt-3 font-titre text-3xl">{r.titre}</h3>
          {(r.client || r.date) && (
            <p className="mt-1 text-muet">{[r.client, dateLisible(r.date)].filter(Boolean).join(' · ')}</p>
          )}
          {r.description && <p className="mt-4 text-lg leading-relaxed whitespace-pre-line">{r.description}</p>}
          <div className="mt-7 flex flex-wrap gap-3">
            <button
              onClick={demanderDevis}
              className="group flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-accent px-6 font-bold text-nuit shadow-lg shadow-accent/25 transition hover:-translate-y-0.5"
            >
              Un projet similaire ? Demander un devis
              <ArrowRight className="size-5 transition group-hover:translate-x-1" />
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}
