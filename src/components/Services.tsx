import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Check } from 'lucide-react'
import { SERVICES } from '../lib/servicesDonnees'
import { AnimationService } from './AnimationsServices'
import { TitreAnime } from './TitreAnime'

const DUREE = 7000

/** Section « Nos services » : onglets animés qui changent tout seuls, avec photo de terrain. */
export function Services({ demander }: { demander: (sujet: string) => void }) {
  const [actif, setActif] = useState(0)
  const [pause, setPause] = useState(false)
  const s = SERVICES[actif]

  useEffect(() => {
    if (pause || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setTimeout(() => setActif((i) => (i + 1) % SERVICES.length), DUREE)
    return () => clearTimeout(t)
  }, [actif, pause])

  return (
    <section id="services" className="relative scroll-mt-16 overflow-hidden bg-carte py-24">
      <div className="mx-auto max-w-[1240px] px-[max(4vw,16px)]">
        <p className="mb-3 inline-flex items-center gap-2 text-sm font-bold tracking-widest text-marque uppercase">
          <span className="h-0.5 w-8 rounded bg-accent" /> Nos services
        </p>
        <TitreAnime className="mb-10 max-w-2xl font-titre text-[clamp(2rem,4.5vw,3rem)] leading-tight">
          Des solutions pour protéger ce qui compte
        </TitreAnime>

        {/* Les onglets sortent un par un, puis l'indicateur glisse de l'un à l'autre. */}
        <div
          role="tablist"
          aria-label="Nos services"
          className="mb-8 flex gap-2 overflow-x-auto pb-2 lg:flex-wrap lg:overflow-visible"
          onPointerEnter={() => setPause(true)}
          onPointerLeave={() => setPause(false)}
        >
          {SERVICES.map((x, i) => (
            <motion.button
              key={x.id}
              role="tab"
              aria-selected={i === actif}
              aria-controls="panneau-service"
              onClick={() => setActif(i)}
              initial={{ opacity: 0, y: 40, scale: 0.8 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ type: 'spring', stiffness: 300, damping: 20, delay: i * 0.08 }}
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.95 }}
              className={`relative flex min-h-14 flex-none cursor-pointer items-center gap-2.5 overflow-hidden rounded-2xl px-5 font-bold shadow-lg transition-colors ${i === actif ? 'text-white shadow-marque/30' : 'bg-fond text-muet shadow-nuit/5 hover:text-encre'}`}
            >
              {i === actif && (
                <motion.span
                  layoutId="onglet-service"
                  className="absolute inset-0"
                  style={{ background: `linear-gradient(135deg, ${x.de}, ${x.a})` }}
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                />
              )}
              <x.icone className="relative size-5" style={i === actif ? undefined : { color: x.a }} />
              <span className="relative whitespace-nowrap">{x.titre}</span>
              {/* Barre de progression : le prochain service arrive tout seul. */}
              {i === actif && !pause && (
                <motion.span
                  key={`p-${actif}`}
                  className="absolute bottom-0 left-0 h-1 bg-white/70"
                  initial={{ width: 0 }}
                  animate={{ width: '100%' }}
                  transition={{ duration: DUREE / 1000, ease: 'linear' }}
                />
              )}
            </motion.button>
          ))}
        </div>

        <div id="panneau-service" role="tabpanel" className="grid items-stretch gap-6 lg:grid-cols-[1.1fr_1fr]">
          <AnimatePresence mode="wait">
            <motion.div
              key={s.id}
              initial={{ opacity: 0, x: -40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 40 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="relative min-h-80 overflow-hidden rounded-[2rem] shadow-2xl shadow-nuit/20"
            >
              <motion.img
                src={s.photo}
                alt={`${s.titre} : notre équipe en intervention`}
                className="absolute inset-0 size-full object-cover"
                initial={{ scale: 1.2 }}
                animate={{ scale: 1 }}
                transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-nuit via-nuit/20 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                <span
                  className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-bold text-white"
                  style={{ background: `linear-gradient(135deg, ${s.de}, ${s.a})` }}
                >
                  <s.icone className="size-4" /> Sur le terrain
                </span>
              </div>
            </motion.div>
          </AnimatePresence>

          <AnimatePresence mode="wait">
            <motion.div
              key={s.id}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="flex flex-col justify-center rounded-[2rem] bg-fond p-8 shadow-xl shadow-nuit/5"
            >
              <div className="mb-4 rounded-2xl bg-nuit p-2">
                <AnimationService s={s} className="mx-auto h-40 w-full" />
              </div>
              <h3 className="font-titre text-3xl" style={{ color: s.a }}>
                {s.titre}
              </h3>
              <p className="mt-2 text-lg">{s.court}</p>
              <p className="mt-2 text-muet">{s.importance}</p>
              <ul className="mt-6 space-y-3">
                {s.points.map((p, i) => (
                  <motion.li
                    key={p}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.25 + i * 0.1 }}
                    className="flex items-center gap-3"
                  >
                    <span
                      className="grid size-7 flex-none place-items-center rounded-full text-white"
                      style={{ background: `linear-gradient(135deg, ${s.de}, ${s.a})` }}
                    >
                      <Check className="size-4" />
                    </span>
                    {p}
                  </motion.li>
                ))}
              </ul>
              <button
                onClick={() => demander(`Devis : ${s.titre}`)}
                style={{ background: `linear-gradient(135deg, ${s.de}, ${s.a})` }}
                className="group mt-8 flex min-h-12 w-fit cursor-pointer items-center gap-2 rounded-full px-6 font-bold text-white shadow-lg transition hover:-translate-y-0.5"
              >
                Demander un devis
                <ArrowRight className="size-4 transition group-hover:translate-x-1" />
              </button>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}
