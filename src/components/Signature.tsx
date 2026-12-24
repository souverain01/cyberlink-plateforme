import { useEffect, useRef, useState } from 'react'

/**
 * Zone de signature au doigt (téléphone, tablette) ou à la souris.
 * Renvoie l'image PNG (data URL) à chaque trait, ou '' quand elle est effacée.
 */
export function ZoneSignature({ changer }: { changer: (png: string) => void }) {
  const toile = useRef<HTMLCanvasElement>(null)
  const dessine = useRef(false)
  const [vide, setVide] = useState(true)

  // Taille réelle du dessin = taille affichée (net sur les écrans haute densité).
  useEffect(() => {
    const c = toile.current!
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const { width, height } = c.getBoundingClientRect()
    c.width = Math.round(width * ratio)
    c.height = Math.round(height * ratio)
    const ctx = c.getContext('2d')!
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 2.4
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#0f1b3d'
  }, [])

  const point = (e: React.PointerEvent) => {
    const r = toile.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top] as const
  }

  function debut(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    dessine.current = true
    const ctx = e.currentTarget.getContext('2d')!
    const [x, y] = point(e)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 0.1, y + 0.1)
    ctx.stroke()
  }

  function trait(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!dessine.current) return
    const ctx = e.currentTarget.getContext('2d')!
    const [x, y] = point(e)
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  function fin() {
    if (!dessine.current) return
    dessine.current = false
    setVide(false)
    changer(toile.current!.toDataURL('image/png'))
  }

  function effacer() {
    const c = toile.current!
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
    setVide(true)
    changer('')
  }

  return (
    <div>
      <div className="relative">
        <canvas
          ref={toile}
          aria-label="Zone de signature du client"
          className="h-44 w-full cursor-crosshair touch-none rounded-2xl border-2 border-dashed border-ligne bg-white"
          onPointerDown={debut}
          onPointerMove={trait}
          onPointerUp={fin}
          onPointerCancel={fin}
          onPointerLeave={fin}
        />
        {vide && (
          <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-slate-400">
            Le client signe ici avec le doigt
          </span>
        )}
        <span className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-slate-300" />
      </div>
      <button
        type="button"
        onClick={effacer}
        className="mt-1 min-h-11 cursor-pointer text-sm font-semibold text-marque underline"
      >
        Effacer et recommencer
      </button>
    </div>
  )
}
