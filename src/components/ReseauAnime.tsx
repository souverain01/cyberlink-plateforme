import { useEffect, useRef } from 'react'

/**
 * Fond animé « réseau » : des points reliés entre eux qui dérivent lentement
 * et se connectent au curseur de la souris. Dessiné sur un <canvas> (très léger).
 */
/** Couleurs des points : cyan, violet, rose et bleu de la marque. */
const COULEURS = ['34, 211, 238', '167, 139, 250', '244, 114, 182', '41, 171, 226']

export function ReseauAnime({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches
    let largeur = 0
    let hauteur = 0
    let points: { x: number; y: number; vx: number; vy: number; r: number; c: string }[] = []
    const souris = { x: -9999, y: -9999 }
    let visible = true
    let image = 0

    function dimensionner() {
      const dpr = Math.min(devicePixelRatio || 1, 2)
      largeur = canvas.clientWidth
      hauteur = canvas.clientHeight
      canvas.width = largeur * dpr
      canvas.height = hauteur * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      // Nombre de points selon la taille de l'écran (moins sur téléphone).
      const n = Math.round(Math.min(110, (largeur * hauteur) / 11000))
      points = Array.from({ length: n }, () => ({
        x: Math.random() * largeur,
        y: Math.random() * hauteur,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        r: Math.random() * 1.8 + 0.9,
        c: COULEURS[Math.floor(Math.random() * COULEURS.length)],
      }))
    }

    function dessiner() {
      ctx.clearRect(0, 0, largeur, hauteur)
      const portee = Math.min(150, largeur / 7)
      for (const p of points) {
        if (!reduit) {
          p.x += p.vx
          p.y += p.vy
          if (p.x < 0 || p.x > largeur) p.vx *= -1
          if (p.y < 0 || p.y > hauteur) p.vy *= -1
          // Les points proches du curseur sont attirés doucement.
          const dx = souris.x - p.x
          const dy = souris.y - p.y
          const d = Math.hypot(dx, dy)
          if (d < 180 && d > 1) {
            p.x += (dx / d) * 0.6
            p.y += (dy / d) * 0.6
          }
        }
      }
      for (let i = 0; i < points.length; i++) {
        const a = points[i]
        for (let j = i + 1; j < points.length; j++) {
          const b = points[j]
          const d = Math.hypot(a.x - b.x, a.y - b.y)
          if (d < portee) {
            ctx.strokeStyle = `rgba(${a.c}, ${(1 - d / portee) * 0.4})`
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(a.x, a.y)
            ctx.lineTo(b.x, b.y)
            ctx.stroke()
          }
        }
        const ds = Math.hypot(a.x - souris.x, a.y - souris.y)
        if (ds < 200) {
          ctx.strokeStyle = `rgba(${a.c}, ${(1 - ds / 200) * 0.9})`
          ctx.beginPath()
          ctx.moveTo(a.x, a.y)
          ctx.lineTo(souris.x, souris.y)
          ctx.stroke()
        }
        ctx.fillStyle = `rgba(${a.c}, ${ds < 200 ? 1 : 0.85})`
        ctx.beginPath()
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    function boucle() {
      if (visible && !document.hidden) dessiner()
      image = requestAnimationFrame(boucle)
    }

    const bouger = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect()
      souris.x = e.clientX - r.left
      souris.y = e.clientY - r.top
    }
    const sortir = () => {
      souris.x = souris.y = -9999
    }
    // Pas de calcul quand le fond n'est pas à l'écran.
    const observateur = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
    observateur.observe(canvas)
    const redim = new ResizeObserver(dimensionner)
    redim.observe(canvas)
    const zone = canvas.parentElement!
    zone.addEventListener('pointermove', bouger)
    zone.addEventListener('pointerleave', sortir)

    dimensionner()
    if (reduit) dessiner()
    else image = requestAnimationFrame(boucle)

    return () => {
      cancelAnimationFrame(image)
      observateur.disconnect()
      redim.disconnect()
      zone.removeEventListener('pointermove', bouger)
      zone.removeEventListener('pointerleave', sortir)
    }
  }, [])

  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute inset-0 size-full ${className}`} />
}
