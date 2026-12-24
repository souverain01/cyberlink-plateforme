import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { ArrowRight, Check, MousePointerClick, ShieldCheck, X } from 'lucide-react'
import { SERVICES, type IdService } from '../lib/servicesDonnees'
import { AnimationService } from './AnimationsServices'
import { SANS_REDUCTION, gsap, useGSAP } from '../lib/gsap'

/** Services en orbite autour du bouclier (le 6e, la maintenance, est présenté plus bas). */
const EN_ORBITE = SERVICES.filter((s) => s.id !== 'maintenance')

/**
 * Bouclier de sécurité entouré de nos services en orbite.
 * Un clic sur un service l'agrandit (animation « layoutId » de Motion) : une scène animée
 * et l'explication de son importance apparaissent.
 */
export function BouclierAnime({ demander }: { demander: (sujet: string) => void }) {
  const [ouvert, setOuvert] = useState<IdService | null>(null)
  const [invite, setInvite] = useState(0)
  const s = SERVICES.find((x) => x.id === ouvert)
  const plateau = useRef<HTMLDivElement>(null)

  // Les anneaux et le bouclier s'inclinent un peu vers la souris, en 3D (GSAP), avec un léger retard.
  useGSAP(() => {
    gsap.matchMedia().add(SANS_REDUCTION, () => {
      const rx = gsap.quickTo(plateau.current, 'rotationX', { duration: 1.1, ease: 'power3.out' })
      const ry = gsap.quickTo(plateau.current, 'rotationY', { duration: 1.3, ease: 'power3.out' })
      const suivre = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return
        ry(((e.clientX / innerWidth) * 2 - 1) * 14)
        rx(-((e.clientY / innerHeight) * 2 - 1) * 10)
      }
      addEventListener('pointermove', suivre, { passive: true })
      return () => removeEventListener('pointermove', suivre)
    })
  })

  // Tant que rien n'est ouvert, un service après l'autre « s'allume » pour inviter au clic.
  useEffect(() => {
    if (ouvert) return
    const t = setInterval(() => setInvite((i) => (i + 1) % EN_ORBITE.length), 2200)
    return () => clearInterval(t)
  }, [ouvert])

  useEffect(() => {
    const echap = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(null)
    addEventListener('keydown', echap)
    return () => removeEventListener('keydown', echap)
  }, [])

  return (
    <LayoutGroup>
      <motion.div
        initial={{ opacity: 0, scale: 0.7, rotate: -10 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ delay: 0.4, duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        className="relative mx-auto hidden aspect-square w-full max-w-[460px] lg:block"
      >
        <div className="absolute inset-0 [perspective:1100px]">
          <div ref={plateau} className="absolute inset-0 [transform-style:preserve-3d]">
            {/* Anneaux en pointillés multicolores qui tournent en sens opposés. */}
            <svg viewBox="0 0 400 400" className="absolute inset-0 size-full" aria-hidden>
              <defs>
                <linearGradient id="anneau-arc" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#22d3ee" />
                  <stop offset="50%" stopColor="#a78bfa" />
                  <stop offset="100%" stopColor="#f472b6" />
                </linearGradient>
              </defs>
              <circle
                cx="200"
                cy="200"
                r="190"
                fill="none"
                stroke="url(#anneau-arc)"
                strokeWidth="1.5"
                strokeDasharray="4 10"
                className="origin-center animate-[orbite_60s_linear_infinite]"
              />
              <circle
                cx="200"
                cy="200"
                r="150"
                fill="none"
                stroke="url(#anneau-arc)"
                strokeOpacity="0.6"
                strokeWidth="2.5"
                strokeDasharray="120 40 20 40"
                className="origin-center animate-[orbite_28s_linear_infinite_reverse]"
              />
            </svg>

            {/* Ondes de protection colorées qui partent du centre. */}
            {['#22d3ee', '#a78bfa', '#f472b6'].map((c, i) => (
              <motion.span
                key={c}
                aria-hidden
                className="absolute top-1/2 left-1/2 size-40 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                style={{ borderColor: c }}
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: [0.6, 2.3], opacity: [0.7, 0] }}
                transition={{ duration: 3.6, repeat: Infinity, delay: i * 1.2, ease: 'easeOut' }}
              />
            ))}

            {/* Le bouclier au centre, avec un dégradé qui change de couleur. */}
            <motion.div
              aria-hidden
              className="absolute top-1/2 left-1/2 grid size-36 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[2.2rem] bg-[linear-gradient(135deg,#22d3ee,#6366f1,#d946ef,#22d3ee)] bg-[length:300%_300%] shadow-[0_0_90px_rgba(167,139,250,0.55)]"
              animate={{ y: [0, -10, 0], backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'] }}
              transition={{
                y: { duration: 5, repeat: Infinity },
                backgroundPosition: { duration: 8, repeat: Infinity },
              }}
            >
              <ShieldCheck className="size-20 text-white" strokeWidth={1.6} />
              <span className="absolute inset-0 overflow-hidden rounded-[2.2rem]">
                <motion.span
                  className="absolute inset-y-0 -left-1/2 w-1/3 skew-x-[-20deg] bg-white/30 blur-sm"
                  animate={{ x: ['0%', '450%'] }}
                  transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 2.5, ease: 'easeInOut' }}
                />
              </span>
            </motion.div>
          </div>
        </div>

        {/* Services en orbite : tout le cercle tourne (et s'arrête quand un service est ouvert). */}
        <div
          className="absolute inset-0 animate-[orbite_45s_linear_infinite]"
          style={{ animationPlayState: ouvert ? 'paused' : 'running' }}
        >
          {EN_ORBITE.map((x, i) => {
            const angle = -90 + i * (360 / EN_ORBITE.length)
            const rad = (angle * Math.PI) / 180
            return (
              <div
                key={x.id}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${50 + Math.cos(rad) * 37.5}%`, top: `${50 + Math.sin(rad) * 37.5}%` }}
              >
                {/* Contre-rotation : la pastille reste droite pendant que le cercle tourne. */}
                <div
                  className="animate-[orbite_45s_linear_infinite_reverse]"
                  style={{ animationPlayState: ouvert ? 'paused' : 'running' }}
                >
                  {ouvert !== x.id ? (
                    <motion.button
                      layoutId={`service-${x.id}`}
                      onClick={() => setOuvert(x.id)}
                      initial={{ opacity: 0, scale: 0 }}
                      animate={{ opacity: 1, scale: invite === i && !ouvert ? 1.12 : 1 }}
                      whileHover={{ scale: 1.18 }}
                      whileTap={{ scale: 0.95 }}
                      transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                      className="relative flex cursor-pointer items-center gap-2 rounded-2xl border border-white/20 bg-white/10 py-2 pr-3.5 pl-2 shadow-xl backdrop-blur-md"
                      style={{ boxShadow: invite === i && !ouvert ? `0 0 28px ${x.de}` : undefined }}
                    >
                      <span
                        className="grid size-9 place-items-center rounded-xl text-white"
                        style={{ background: `linear-gradient(135deg, ${x.de}, ${x.a})` }}
                      >
                        <x.icone className="size-5" />
                      </span>
                      <span className="text-sm font-semibold whitespace-nowrap text-white">{x.titre}</span>
                    </motion.button>
                  ) : (
                    <span className="block h-13 w-36" />
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <motion.p
          className="absolute -bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-2 text-sm font-semibold whitespace-nowrap text-white/75"
          animate={{ opacity: ouvert ? 0 : [0.4, 1, 0.4] }}
          transition={{ duration: 2.4, repeat: Infinity }}
        >
          <MousePointerClick aria-hidden className="size-4" /> Cliquez sur un service pour en savoir plus
        </motion.p>

        {/* Le service agrandi : la pastille grandit jusqu'à devenir ce grand panneau. */}
        <AnimatePresence>
          {s && (
            <motion.div
              layoutId={`service-${s.id}`}
              role="dialog"
              aria-label={s.titre}
              className="absolute -inset-x-6 -inset-y-8 z-30 flex flex-col overflow-hidden rounded-[2rem] border bg-nuit/90 p-6 text-white shadow-2xl backdrop-blur-xl"
              style={{ borderColor: `${s.de}80`, boxShadow: `0 30px 80px -20px ${s.de}90` }}
              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            >
              <motion.div
                className="flex items-center gap-3"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.15 }}
              >
                <span
                  className="grid size-11 place-items-center rounded-xl text-white shadow-lg"
                  style={{ background: `linear-gradient(135deg, ${s.de}, ${s.a})` }}
                >
                  <s.icone className="size-6" />
                </span>
                <h3 className="flex-1 font-titre text-2xl">{s.titre}</h3>
                <button
                  onClick={() => setOuvert(null)}
                  className="grid size-10 cursor-pointer place-items-center rounded-full bg-white/10 hover:bg-white/20"
                  aria-label="Fermer"
                >
                  <X className="size-5" />
                </button>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.25, type: 'spring', stiffness: 200, damping: 18 }}
              >
                <AnimationService s={s} className="mx-auto my-1 h-44 w-full" />
              </motion.div>

              <motion.p
                className="text-[15px] leading-relaxed text-white/85"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35 }}
              >
                {s.importance}
              </motion.p>
              <ul className="mt-3 space-y-1.5 text-sm">
                {s.points.map((p, i) => (
                  <motion.li
                    key={p}
                    className="flex items-center gap-2"
                    initial={{ opacity: 0, x: -14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.45 + i * 0.08 }}
                  >
                    <span className="grid size-5 place-items-center rounded-full" style={{ background: s.de }}>
                      <Check className="size-3.5 text-nuit" strokeWidth={3} />
                    </span>
                    {p}
                  </motion.li>
                ))}
              </ul>
              <motion.button
                onClick={() => {
                  setOuvert(null)
                  demander(`Devis : ${s.titre}`)
                }}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.7 }}
                className="group mt-auto flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-full px-5 font-bold text-nuit"
                style={{ background: `linear-gradient(135deg, ${s.de}, ${s.a})` }}
              >
                Demander un devis <ArrowRight className="size-4 transition group-hover:translate-x-1" />
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </LayoutGroup>
  )
}
