import { useRef, useState, useEffect } from 'react'
import { SANS_REDUCTION, gsap, useGSAP } from '../lib/gsap'

/** Caractères qui défilent avant de former le vrai texte (effet « décodage »). */
const SIGNES = '01<>/{}[]#$%&*+=?ABCDEFXYZ'

/**
 * Grand titre qui se « décode » au chargement : des caractères aléatoires
 * se transforment peu à peu en vrai texte (GSAP ScrambleText). Le dernier mot est en couleur.
 */
export function TitreDecode({ texte, className = '' }: { texte: string; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  const mots = texte.split(' ')

  useGSAP(
    () => {
      gsap.matchMedia().add(SANS_REDUCTION, () => {
        gsap.utils.toArray<HTMLElement>('[data-mot]', ref.current).forEach((el, i) => {
          gsap.from(el, { opacity: 0, y: 30, duration: 0.6, delay: 0.2 + i * 0.25, ease: 'power3.out' })
          gsap.to(el, {
            duration: 1.6,
            delay: 0.2 + i * 0.25,
            scrambleText: { text: el.dataset.mot!, chars: SIGNES, revealDelay: 0.4, speed: 0.5 },
            ease: 'none',
          })
        })
      })
    },
    { scope: ref, dependencies: [texte] },
  )

  return (
    <h1 ref={ref} className={className} aria-label={texte}>
      {mots.map((m, i) => (
        <span key={i} aria-hidden>
          <span data-mot={m} className={`inline-block ${i === mots.length - 1 && mots.length > 1 ? 'texte-arc' : ''}`}>
            {m}
          </span>
          {i < mots.length - 1 && ' '}
        </span>
      ))}
    </h1>
  )
}

/**
 * « La technologie qui protège votre monde / entreprise / maison… » :
 * le dernier mot change toutes les 2,5 secondes avec un effet de décodage.
 */
export function MotsRotatifs({ debut, mots, className = '' }: { debut: string; mots: string[]; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setIndex((i) => (i + 1) % mots.length), 2600)
    return () => clearInterval(t)
  }, [mots.length])

  useGSAP(
    () => {
      if (index === 0 && !ref.current?.dataset.vu) {
        ref.current!.dataset.vu = '1'
        return
      }
      gsap.to(ref.current, {
        duration: 0.9,
        scrambleText: { text: mots[index], chars: SIGNES, speed: 0.6 },
        ease: 'none',
      })
    },
    { dependencies: [index] },
  )

  return (
    <p className={className}>
      {debut} {/* Tous les mots sont empilés (invisibles) : la place du plus long est réservée, rien ne bouge. */}
      <span className="texte-arc relative inline-grid whitespace-nowrap">
        {mots.map((m) => (
          <span key={m} aria-hidden className="invisible col-start-1 row-start-1">
            {m}
          </span>
        ))}
        <span ref={ref} className="col-start-1 row-start-1">
          {mots[0]}
        </span>
        <span className="absolute -bottom-1 left-0 h-0.5 w-full origin-left animate-[soulignement_2.6s_ease-in-out_infinite] rounded bg-[linear-gradient(90deg,#22d3ee,#a78bfa,#f472b6)]" />
      </span>
      <span className="sr-only"> : {mots.join(', ')}</span>
    </p>
  )
}
