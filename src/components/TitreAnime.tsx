import { useRef, type ElementType, type ReactNode } from 'react'
import { SANS_REDUCTION, SplitText, gsap, useGSAP } from '../lib/gsap'

/**
 * Titre animé avec GSAP SplitText :
 * - « lettres » : les lettres montent une à une (titres principaux) ;
 * - « lignes » : chaque ligne glisse depuis le bas quand le titre arrive à l'écran.
 */
export function TitreAnime({
  as: Balise = 'h2',
  effet = 'lignes',
  delai = 0,
  className = '',
  children,
}: {
  as?: ElementType
  effet?: 'lettres' | 'lignes'
  delai?: number
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add(SANS_REDUCTION, () => {
        // autoSplit : redécoupe si la police finit de charger ou si la largeur change.
        const decoupe = SplitText.create(ref.current!, {
          type: effet === 'lettres' ? 'words,chars' : 'lines',
          mask: effet === 'lettres' ? 'words' : 'lines',
          autoSplit: true,
          onSplit: (self) =>
            effet === 'lettres'
              ? gsap.from(self.chars, {
                  yPercent: 110,
                  rotate: 8,
                  opacity: 0,
                  duration: 0.9,
                  ease: 'expo.out',
                  stagger: 0.025,
                  delay: delai,
                })
              : gsap.from(self.lines, {
                  yPercent: 105,
                  duration: 1,
                  ease: 'expo.out',
                  stagger: 0.1,
                  delay: delai,
                  scrollTrigger: { trigger: ref.current, start: 'top 88%', once: true },
                }),
        })
        return () => decoupe.revert()
      })
      return () => mm.revert()
    },
    { scope: ref, dependencies: [effet, delai] },
  )

  return (
    <Balise ref={ref} className={className}>
      {children}
    </Balise>
  )
}
