import { useEffect, useRef, useState, type RefObject } from 'react'
import { FondPhotos } from './FondPhotos'
import { ScrollTrigger } from '../lib/gsap'
import type { Scene3D } from '../lib/scene3d'

/** Le navigateur sait-il afficher de la 3D (WebGL) ? */
function webglDisponible() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

/**
 * Fond 3D du haut de l'accueil : nos photos de terrain dans l'espace (three.js, chargé à la demande).
 * Tant que la scène n'est pas prête, ou si l'appareil ne gère pas la 3D, l'ancien fond photo reste affiché.
 */
export function FondTerrain3D({ photos, section }: { photos: string[]; section: RefObject<HTMLElement | null> }) {
  const boite = useRef<HTMLDivElement>(null)
  const [pret, setPret] = useState(false)

  useEffect(() => {
    const el = boite.current
    const zone = section.current
    // Téléphones et tablettes : pas de 3D (lourde à télécharger et à calculer), le fond photo suffit.
    const appareilLeger = matchMedia('(pointer: coarse)').matches || innerWidth < 1024
    if (!el || !zone || appareilLeger || !webglDisponible()) return
    const mouvementReduit = matchMedia('(prefers-reduced-motion: reduce)').matches
    let scene: Scene3D | null = null
    let annule = false
    const nettoyages: (() => void)[] = []

    import('../lib/scene3d').then(({ monterScene3D }) => {
      if (annule) return
      scene = monterScene3D(el, photos, { mouvementReduit, quandPret: () => setPret(true) })

      // La souris oriente doucement la caméra.
      const viser = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return
        scene?.viser((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1)
      }
      addEventListener('pointermove', viser, { passive: true })
      nettoyages.push(() => removeEventListener('pointermove', viser))

      // En descendant, la caméra avance à travers les photos.
      const declencheur = ScrollTrigger.create({
        trigger: zone,
        start: 'top top',
        end: 'bottom top',
        onUpdate: (st) => scene?.defiler(st.progress),
        onToggle: (st) => scene?.pause(!st.isActive && st.progress >= 1),
      })
      nettoyages.push(() => declencheur.kill())

      // Pas de calcul inutile quand l'onglet est caché.
      const visibilite = () => scene?.pause(document.hidden)
      document.addEventListener('visibilitychange', visibilite)
      nettoyages.push(() => document.removeEventListener('visibilitychange', visibilite))
    })

    return () => {
      annule = true
      nettoyages.forEach((n) => n())
      scene?.detruire()
    }
  }, [photos, section])

  return (
    <div aria-hidden className="absolute inset-0 -z-20 overflow-hidden bg-nuit">
      {!pret && <FondPhotos photos={photos} />}
      {/* Les halos violet et rose de toujours, derrière la scène 3D. */}
      <div className="absolute -top-40 -left-32 size-[560px] animate-[derive_19s_ease-in-out_infinite] rounded-full bg-violet-500/35 blur-[120px]" />
      <div className="absolute -right-40 bottom-0 size-[480px] animate-[derive_23s_ease-in-out_infinite_reverse] rounded-full bg-fuchsia-500/25 blur-[120px]" />
      <div className="absolute top-1/3 left-1/2 size-[420px] rounded-full bg-[#2f6fd6]/30 blur-[110px]" />
      <div
        ref={boite}
        className="absolute inset-0 transition-opacity duration-[1200ms] ease-out"
        style={{ opacity: pret ? 1 : 0 }}
      />
      {/* Voile sombre à gauche : le texte reste lisible par-dessus la 3D. */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-nuit/75 via-nuit/25 to-transparent max-lg:from-nuit/70 max-lg:via-nuit/50" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-nuit via-transparent to-nuit/50" />
    </div>
  )
}
