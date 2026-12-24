import { useEffect, useRef, useState } from 'react'
import { SANS_REDUCTION, gsap, useGSAP } from '../lib/gsap'

/**
 * Grand titre dont les mots se redressent un à un en 3D, comme des panneaux qu'on relève
 * (GSAP : rotation sur l'axe X avec perspective). Le dernier mot garde le dégradé de la marque.
 */
export function TitreBascule({ texte, className = '' }: { texte: string; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  const mots = texte.split(' ')

  useGSAP(
    () => {
      gsap.matchMedia().add(SANS_REDUCTION, () => {
        gsap.from('[data-mot]', {
          rotationX: -92,
          yPercent: 35,
          opacity: 0,
          transformOrigin: '50% 100% -0.4em',
          duration: 1.25,
          // Écarts irréguliers entre les mots : on dirait une main qui pose chaque panneau.
          delay: (i: number) => 0.25 + i * 0.16 + (i % 2) * 0.05,
          ease: 'expo.out',
        })
      })
    },
    { scope: ref, dependencies: [texte] },
  )

  return (
    <h1 ref={ref} className={`[perspective:900px] ${className}`} aria-label={texte}>
      {mots.map((m, i) => (
        <span key={i} aria-hidden>
          <span
            data-mot
            className={`inline-block will-change-transform ${i === mots.length - 1 && mots.length > 1 ? 'texte-arc' : ''}`}
          >
            {m}
          </span>
          {i < mots.length - 1 && ' '}
        </span>
      ))}
    </h1>
  )
}

/** Trait tracé à la main sous le mot qui change (un peu irrégulier, volontairement). */
const TRAIT = 'M2 9.5c18-3.2 39-5.6 61-5.9 21-.3 38 1.1 57 3.6 9 1.2 17 1.4 26-.3'

/**
 * « La technologie qui protège votre monde / entreprise / maison… » : le dernier mot tourne
 * comme une face de cube (GSAP 3D), puis le trait se redessine dessous.
 */
export function MotsBascule({ debut, mots, className = '' }: { debut: string; mots: string[]; className?: string }) {
  const zone = useRef<HTMLSpanElement>(null)
  const [index, setIndex] = useState(0)
  const precedent = useRef(-1)

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Le rythme varie un peu d'un mot à l'autre, pour ne pas faire métronome.
    const t = setTimeout(() => setIndex((i) => (i + 1) % mots.length), 2600 + (index % 3) * 350)
    return () => clearTimeout(t)
  }, [index, mots.length])

  useGSAP(
    () => {
      const ancien = precedent.current
      precedent.current = index
      const trait = zone.current!.querySelector('path')!
      const dessin = zone.current!.querySelector('svg')!
      // Le trait prend la largeur du mot affiché.
      const largeur = (i: number) => zone.current!.querySelector<HTMLElement>(`[data-index="${i}"]`)!.offsetWidth
      const longueur = trait.getTotalLength()
      gsap.set(trait, { strokeDasharray: longueur })
      if (ancien < 0) {
        gsap.set(dessin, { width: largeur(index) })
        gsap.fromTo(
          trait,
          { strokeDashoffset: longueur },
          { strokeDashoffset: 0, duration: 0.9, delay: 1.3, ease: 'power2.inOut' },
        )
        return
      }
      const sortant = zone.current!.querySelector(`[data-index="${ancien}"]`)
      const entrant = zone.current!.querySelector(`[data-index="${index}"]`)
      gsap
        .timeline()
        .to(trait, { strokeDashoffset: -longueur, duration: 0.35, ease: 'power2.in' })
        .to(sortant, { rotationX: 90, yPercent: -40, opacity: 0, duration: 0.5, ease: 'power3.in' }, 0)
        .fromTo(
          entrant,
          { rotationX: -90, yPercent: 40, opacity: 0 },
          { rotationX: 0, yPercent: 0, opacity: 1, duration: 0.75, ease: 'expo.out' },
          0.32,
        )
        .set(dessin, { width: largeur(index) }, 0.5)
        .fromTo(trait, { strokeDashoffset: longueur }, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.out' }, 0.55)
    },
    { dependencies: [index], scope: zone },
  )

  return (
    <p className={className}>
      {debut} {/* Tous les mots sont empilés : la place du plus long est réservée, la ligne ne bouge pas. */}
      <span ref={zone} className="relative inline-grid whitespace-nowrap [perspective:600px]">
        {mots.map((m, i) => (
          <span
            key={m}
            data-index={i}
            aria-hidden
            className="texte-arc col-start-1 row-start-1 justify-self-start [transform-origin:50%_50%_-0.5em] [backface-visibility:hidden]"
            style={{ opacity: i === 0 ? 1 : 0 }}
          >
            {m}
          </span>
        ))}
        <svg
          aria-hidden
          viewBox="0 0 148 14"
          preserveAspectRatio="none"
          className="pointer-events-none absolute -bottom-2.5 left-0 h-3 w-0 overflow-visible"
        >
          <path d={TRAIT} fill="none" stroke="#22d3ee" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </span>
      <span className="sr-only"> : {mots.join(', ')}</span>
    </p>
  )
}
