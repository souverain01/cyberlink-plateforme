import type { RefObject } from 'react'
import { SANS_REDUCTION, ScrollTrigger, gsap, useGSAP } from './gsap'

/**
 * Effets liés au défilement (GSAP ScrollTrigger), posés avec de simples attributs :
 * - data-rideau   : la section s'ouvre comme un rideau (coins arrondis qui s'élargissent jusqu'aux bords) ;
 * - data-bascule  : le bloc se redresse en 3D en arrivant (comme une carte posée sur la table) ;
 * - data-parallaxe: l'image glisse plus lentement que la page dans son cadre (profondeur) ;
 * - data-vitesse  : le bloc s'incline légèrement selon la vitesse du défilement, puis se remet droit.
 * Rien ne bouge si l'appareil demande moins d'animations.
 */
export function useEffetsDefilement(portee: RefObject<HTMLElement | null>, dependances: unknown[] = []) {
  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add(SANS_REDUCTION, () => {
        const racine = portee.current
        if (!racine) return
        // La zone elle-même compte aussi (ex. une section marquée data-rideau).
        const tous = (sel: string) => [
          ...(racine.matches(sel) ? [racine] : []),
          ...gsap.utils.toArray<HTMLElement>(sel, racine),
        ]

        for (const el of tous('[data-rideau]'))
          gsap.fromTo(
            el,
            { clipPath: 'inset(7% 5% 0% 5% round 3rem)' },
            {
              clipPath: 'inset(0% 0% 0% 0% round 0rem)',
              ease: 'none',
              scrollTrigger: { trigger: el, start: 'top bottom', end: 'top 20%', scrub: 0.6 },
            },
          )

        for (const el of tous('[data-bascule]'))
          gsap.fromTo(
            el,
            { rotateX: 22, scale: 0.88, opacity: 0.35, transformPerspective: 1100, transformOrigin: '50% 100%' },
            {
              rotateX: 0,
              scale: 1,
              opacity: 1,
              ease: 'power2.out',
              scrollTrigger: { trigger: el, start: 'top bottom', end: 'center 65%', scrub: 0.8 },
            },
          )

        for (const el of tous('[data-parallaxe]')) {
          const image = el.querySelector('img')
          if (!image) continue
          gsap.fromTo(
            image,
            { yPercent: -9, scale: 1.2 },
            {
              yPercent: 9,
              scale: 1.2,
              ease: 'none',
              scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
            },
          )
        }

        const inclinables = tous('[data-vitesse]')
        if (inclinables.length) {
          const incliner = inclinables.map((el) => gsap.quickTo(el, 'skewY', { duration: 0.6, ease: 'power3.out' }))
          ScrollTrigger.create({
            onUpdate: (self) => {
              const angle = gsap.utils.clamp(-4, 4, self.getVelocity() / -400)
              incliner.forEach((f) => f(angle))
            },
          })
          // À l'arrêt du défilement, tout se remet droit.
          const redresser = () => incliner.forEach((f) => f(0))
          ScrollTrigger.addEventListener('scrollEnd', redresser)
          return () => ScrollTrigger.removeEventListener('scrollEnd', redresser)
        }
      })
      return () => mm.revert()
    },
    { scope: portee, dependencies: dependances, revertOnUpdate: true },
  )
}
