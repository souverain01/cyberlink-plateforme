import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import {
  Bell,
  BellRing,
  CalendarClock,
  FileCheck2,
  Inbox,
  PackageX,
  Star,
  UserPlus,
  Volume2,
  VolumeX,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import type { Alerte, GenreAlerte } from '../lib/alertes'
import { activerSon, sonActif, sonnerCloche } from '../lib/son'
import { demanderNotifications, etatNotifications, notifier } from '../lib/notifications'
import { dateFr } from '../lib/format'
import { marquerVues, useVues } from '../lib/vues'

const ICONES: Record<GenreAlerte, [LucideIcon, string]> = {
  demande: [Inbox, 'bg-sky-500/15 text-sky-600 dark:text-sky-300'],
  devis: [FileCheck2, 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'],
  travail: [Wrench, 'bg-violet-500/15 text-violet-600 dark:text-violet-300'],
  maintenance: [Wrench, 'bg-amber-500/15 text-amber-600 dark:text-amber-300'],
  rdv: [CalendarClock, 'bg-teal-500/15 text-teal-600 dark:text-teal-300'],
  stock: [PackageX, 'bg-rose-500/15 text-rose-600 dark:text-rose-300'],
  equipe: [UserPlus, 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300'],
  avis: [Star, 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-300'],
}

function lireIds(cle: string): Set<string> | null {
  try {
    const v = localStorage.getItem(cle)
    return v ? new Set(JSON.parse(v) as string[]) : null
  } catch {
    return null
  }
}
const ecrireIds = (cle: string, ids: Set<string>) => localStorage.setItem(cle, JSON.stringify([...ids]))

/**
 * Cloche de l'en-tête : les alertes non lues, un son et une notification du système
 * quand il en arrive une nouvelle. `cle` sépare les alertes vues de chaque compte.
 */
export function Cloche({
  alertes,
  cle,
  quandChoisi,
  sombre = false,
}: {
  alertes: Alerte[] | undefined
  cle: string
  /** Appelé au toucher d'une alerte (en plus du lien, s'il y en a un). */
  quandChoisi?: (a: Alerte) => void
  /** Sur un en-tête foncé (espace membre). */
  sombre?: boolean
}) {
  const cleSonnees = `alertes-sonnees:${cle}`
  const [notif, setNotif] = useState(etatNotifications)
  const vues = useVues(cle)
  const [ouvert, setOuvert] = useState(false)
  const [son, setSon] = useState(sonActif)
  const secousse = useAnimationControls()
  const boite = useRef<HTMLDivElement>(null)
  const panneau = useRef<HTMLDivElement>(null)
  // Le panneau est posé par-dessus toute la page (un en-tête peut couper ce qui dépasse).
  const [position, setPosition] = useState({ haut: 64, droite: 12 })

  // Nouvelle alerte (jamais sonnée sur cet appareil) : ding et la cloche s'agite.
  useEffect(() => {
    if (!alertes) return
    const ids = new Set(alertes.map((a) => a.id))
    const sonnees = lireIds(cleSonnees) ?? new Set<string>()
    const nouvelles = alertes.filter((a) => !sonnees.has(a.id) && !vues.has(a.id))
    // On ne garde que les alertes encore présentes : une situation qui revient sonne de nouveau.
    ecrireIds(cleSonnees, ids)
    if (!nouvelles.length) return
    sonnerCloche()
    void notifier(nouvelles)
    void secousse.start({
      rotate: [0, -18, 15, -11, 8, -4, 0],
      transition: { duration: 0.9, ease: 'easeInOut' },
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertes])

  // Fermeture : clic à côté ou touche Échap.
  useEffect(() => {
    if (!ouvert) return
    const clic = (e: PointerEvent) => {
      const cible = e.target as Node
      if (!boite.current?.contains(cible) && !panneau.current?.contains(cible)) setOuvert(false)
    }
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false)
    addEventListener('pointerdown', clic)
    addEventListener('keydown', touche)
    return () => {
      removeEventListener('pointerdown', clic)
      removeEventListener('keydown', touche)
    }
  }, [ouvert])

  const liste = alertes ?? []
  const nonLues = liste.filter((a) => !vues.has(a.id))

  function marquer(ids: string[]) {
    // Les alertes disparues sont oubliées pour que la liste ne grossisse pas.
    marquerVues(
      cle,
      ids,
      liste.map((a) => a.id),
    )
  }

  function basculerSon() {
    const oui = !son
    setSon(oui)
    activerSon(oui)
    if (oui) sonnerCloche(true) // aperçu du son
  }

  return (
    <div ref={boite} className="relative">
      <button
        type="button"
        onClick={() => {
          const rect = boite.current?.getBoundingClientRect()
          if (rect) {
            // Aligné sur la cloche, sans jamais sortir de l'écran (largeur : 400 px au plus).
            const largeur = Math.min(400, innerWidth - 24)
            const droite = Math.min(Math.max(12, innerWidth - rect.right), innerWidth - largeur - 12)
            setPosition({ haut: rect.bottom + 8, droite })
          }
          setOuvert(!ouvert)
        }}
        aria-expanded={ouvert}
        aria-label={nonLues.length ? `Alertes : ${nonLues.length} non lue(s)` : 'Alertes'}
        title="Alertes"
        className={`relative grid size-11 cursor-pointer place-items-center rounded-full transition-colors ${
          sombre
            ? ouvert
              ? 'bg-white text-marque'
              : 'bg-white/10 text-white hover:bg-white/20'
            : ouvert
              ? 'bg-marque-doux text-marque'
              : 'bg-carte text-muet hover:text-encre'
        }`}
      >
        <motion.span animate={secousse} style={{ transformOrigin: '50% 10%' }} className="grid">
          <Bell className="size-5" />
        </motion.span>
        <AnimatePresence>
          {nonLues.length > 0 && (
            <motion.span
              key="pastille"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white ring-2 ring-fond tabular-nums"
            >
              {nonLues.length > 99 ? '99+' : nonLues.length}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      {createPortal(
        <AnimatePresence>
          {ouvert && (
            <motion.div
              ref={panneau}
              style={{ top: position.haut, right: position.droite }}
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              role="dialog"
              aria-label="Alertes"
              className="fixed z-[60] w-[min(400px,calc(100vw-24px))] origin-top-right overflow-hidden rounded-2xl border border-ligne bg-fond text-encre shadow-2xl shadow-nuit/20"
            >
              <div className="flex items-center justify-between gap-2 border-b border-ligne px-4 py-3">
                <h2 className="font-titre text-lg font-bold">
                  Alertes{' '}
                  {nonLues.length > 0 && (
                    <span className="text-sm font-semibold text-muet">· {nonLues.length} non lue(s)</span>
                  )}
                </h2>
                <button
                  type="button"
                  onClick={basculerSon}
                  aria-pressed={son}
                  title={son ? 'Couper le son' : 'Activer le son'}
                  className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold text-muet hover:bg-carte hover:text-encre"
                >
                  {son ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
                  {son ? 'Son activé' : 'Son coupé'}
                </button>
              </div>
              {notif === 'default' && (
                <button
                  type="button"
                  onClick={() =>
                    void demanderNotifications().then((etat) => {
                      setNotif(etat)
                      if (etat === 'granted')
                        void notifier(
                          [
                            {
                              id: 'essai',
                              titre: 'Notifications activées',
                              detail: 'Vous serez prévenu ici des nouvelles alertes.',
                            },
                          ],
                          true,
                        )
                    })
                  }
                  className="flex w-full cursor-pointer items-center gap-3 border-b border-ligne bg-amber-500/10 px-4 py-3 text-left text-sm hover:bg-amber-500/15"
                >
                  <BellRing className="size-5 flex-none text-amber-600" />
                  <span>
                    <b className="block">Recevoir les notifications sur cet appareil</b>
                    <span className="text-muet">Même quand l’application est en arrière-plan.</span>
                  </span>
                </button>
              )}
              {notif === 'denied' && (
                <p className="border-b border-ligne px-4 py-2 text-xs text-muet">
                  Notifications bloquées par le navigateur : autorisez-les dans les réglages du site (cadenas à gauche
                  de l’adresse).
                </p>
              )}
              {liste.length ? (
                <ul className="max-h-[min(65vh,520px)] divide-y divide-ligne overflow-y-auto">
                  {liste.map((a) => {
                    const [Icone, couleur] = ICONES[a.genre]
                    const lue = vues.has(a.id)
                    return (
                      <li key={a.id}>
                        <a
                          href={a.lien ?? '#'}
                          onClick={(e) => {
                            if (!a.lien) e.preventDefault()
                            marquer([a.id])
                            setOuvert(false)
                            quandChoisi?.(a)
                          }}
                          className={`flex gap-3 px-4 py-3 hover:bg-carte ${lue ? '' : 'bg-marque-doux/40'}`}
                        >
                          <span className={`grid size-9 flex-none place-items-center rounded-xl ${couleur}`}>
                            <Icone className="size-4.5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={`block text-sm ${lue ? 'text-muet' : 'font-semibold text-encre'}`}>
                              {a.titre}
                            </span>
                            {a.detail && <span className="block truncate text-xs text-muet">{a.detail}</span>}
                            <span className="block text-[11px] text-muet">{dateFr(a.quand.slice(0, 10))}</span>
                          </span>
                          {!lue && (
                            <span className="mt-1.5 size-2 flex-none rounded-full bg-rose-600" aria-label="Non lue" />
                          )}
                        </a>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="px-4 py-10 text-center text-sm text-muet">Rien à signaler pour le moment.</p>
              )}
              {nonLues.length > 0 && (
                <button
                  type="button"
                  onClick={() => marquer(liste.map((a) => a.id))}
                  className="min-h-11 w-full cursor-pointer border-t border-ligne text-sm font-semibold text-marque hover:bg-carte"
                >
                  Tout marquer comme lu
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  )
}
