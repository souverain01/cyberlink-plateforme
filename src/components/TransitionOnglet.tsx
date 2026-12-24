import { useRef, type ReactNode } from 'react'
import { SANS_REDUCTION, gsap, useGSAP } from '../lib/gsap'

/** Blocs à faire entrer : les enfants du contenu, en descendant tant qu'il n'y a qu'un seul enfant. */
function blocsDe(racine: HTMLElement): HTMLElement[] {
  let blocs = [...racine.children] as HTMLElement[]
  for (let n = 0; blocs.length === 1 && n < 3; n++) blocs = [...blocs[0].children] as HTMLElement[]
  return blocs.filter((b) => !b.matches('[aria-hidden="true"], script, style'))
}

/** Petits éléments d'une grille (cartes, chiffres) : ils entrent un par un après leur bloc. */
function cartesDe(blocs: HTMLElement[]): HTMLElement[] {
  return blocs.flatMap((b) => {
    if (getComputedStyle(b).display !== 'grid' || b.children.length > 12) return []
    return [...b.children] as HTMLElement[]
  })
}

/**
 * Changement d'onglet : une ligne lumineuse balaie le haut, puis les blocs de la page montent
 * en cascade et les cartes des grilles se posent une à une (GSAP).
 * `cle` : l'onglet affiché ; quand elle change, l'animation recommence.
 */
export function TransitionOnglet({
  cle,
  children,
  className = '',
}: {
  cle: string
  children: ReactNode
  className?: string
}) {
  const boite = useRef<HTMLDivElement>(null)
  const contenu = useRef<HTMLDivElement>(null)
  const ligne = useRef<HTMLSpanElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add(SANS_REDUCTION, () => {
        const zone = contenu.current!
        let tl: gsap.core.Timeline | null = null
        // Les données de la page arrivent juste après l'ouverture : on attend que le contenu
        // ne bouge plus (60 ms sans changement, 350 ms au plus) avant de lancer la cascade.
        gsap.set(zone, { opacity: 0 })
        const lancer = () => {
          observateur.disconnect()
          clearTimeout(attente)
          clearTimeout(limite)
          if (tl) return
          gsap.set(zone, { opacity: 1 })
          const blocs = blocsDe(zone).slice(0, 10)
          const cartes = cartesDe(blocs)
          tl = gsap.timeline({ defaults: { ease: 'expo.out' } })
          tl.fromTo(
            ligne.current,
            { scaleX: 0, opacity: 1, transformOrigin: '0% 50%' },
            { scaleX: 1, duration: 0.55, ease: 'power3.inOut' },
          ).to(ligne.current, { opacity: 0, duration: 0.35 }, '>-0.05')
          if (blocs.length)
            tl.from(
              blocs,
              {
                y: 34,
                opacity: 0,
                scale: 0.97,
                rotateX: -6,
                transformPerspective: 900,
                transformOrigin: '50% 0%',
                duration: 0.8,
                stagger: 0.07,
                clearProps: 'transform,opacity',
              },
              0.08,
            )
          if (cartes.length)
            tl.from(
              cartes,
              {
                y: 22,
                opacity: 0,
                scale: 0.92,
                duration: 0.7,
                stagger: 0.05,
                ease: 'back.out(1.6)',
                clearProps: 'transform,opacity',
              },
              0.22,
            )
        }
        let attente = setTimeout(lancer, 60)
        const limite = setTimeout(lancer, 350)
        const observateur = new MutationObserver(() => {
          clearTimeout(attente)
          attente = setTimeout(lancer, 60)
        })
        observateur.observe(zone, { childList: true, subtree: true })
        // Onglet quitté en pleine animation : rien ne reste à moitié visible.
        return () => {
          observateur.disconnect()
          clearTimeout(attente)
          clearTimeout(limite)
          tl?.progress(1).kill()
          gsap.set(zone, { clearProps: 'opacity' })
        }
      })
      return () => mm.revert()
    },
    { scope: boite, dependencies: [cle], revertOnUpdate: true },
  )

  return (
    <div ref={boite} className={`relative ${className}`}>
      <span
        ref={ligne}
        aria-hidden="true"
        className="pointer-events-none absolute -top-3 left-0 h-0.5 w-full scale-x-0 rounded-full bg-gradient-to-r from-transparent via-accent to-marque opacity-0 shadow-[0_0_18px_2px] shadow-accent/60"
      />
      <div ref={contenu}>{children}</div>
    </div>
  )
}
