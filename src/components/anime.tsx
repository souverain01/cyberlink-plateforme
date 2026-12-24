import { useEffect, useRef, type ReactNode } from 'react'
import { animate, motion, useInView } from 'motion/react'

/** Fait apparaître son contenu en glissant vers le haut quand il arrive à l'écran. */
export function Apparition({
  children,
  delai = 0,
  className = '',
  decalage = 28,
}: {
  children: ReactNode
  delai?: number
  className?: string
  decalage?: number
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: decalage }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.7, delay: delai, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}

/** Nombre qui défile de 0 jusqu'à sa valeur quand il devient visible. */
export function Compteur({
  valeur,
  decimales = 0,
  suffixe = '',
}: {
  valeur: number
  decimales?: number
  suffixe?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const vu = useInView(ref, { once: true })
  const ecrire = (v: number) => v.toFixed(decimales).replace('.', ',') + suffixe
  useEffect(() => {
    if (!vu) return
    const controle = animate(0, valeur, {
      duration: 1.8,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = ecrire(v)
      },
    })
    return () => controle.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vu, valeur])
  return <span ref={ref}>{ecrire(0)}</span>
}
