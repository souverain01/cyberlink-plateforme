import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'

/**
 * Photos qui défilent en fond, teintées en bleu (fondu enchaîné + zoom lent « Ken Burns »).
 * La couleur bleue vient d'un dégradé posé par-dessus la photo en noir et blanc.
 */
export function FondPhotos({ photos, duree = 6000 }: { photos: string[]; duree?: number }) {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (photos.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setIndex((i) => (i + 1) % photos.length), duree)
    return () => clearInterval(t)
  }, [photos.length, duree])

  // Précharge la photo suivante pour un fondu sans à-coup.
  useEffect(() => {
    const img = new Image()
    img.src = photos[(index + 1) % photos.length]
  }, [index, photos])

  return (
    <div aria-hidden className="absolute inset-0 -z-20 overflow-hidden bg-nuit">
      <AnimatePresence initial={false}>
        <motion.img
          key={photos[index]}
          src={photos[index]}
          alt=""
          decoding="async"
          className="absolute inset-0 size-full object-cover brightness-125 contrast-110 grayscale"
          initial={{ opacity: 0, scale: 1.18 }}
          animate={{ opacity: 1, scale: 1.04 }}
          exit={{ opacity: 0 }}
          transition={{ opacity: { duration: 1.6 }, scale: { duration: duree / 1000 + 1.6, ease: 'linear' } }}
        />
      </AnimatePresence>
      {/* Teinte bleue de la marque, plus foncée à gauche pour que le texte reste lisible. */}
      <div className="absolute inset-0 bg-[#2f6fd6] mix-blend-multiply" />
      <div className="absolute inset-0 bg-gradient-to-r from-nuit/90 via-nuit/45 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-nuit/80 via-transparent to-nuit/40" />
      {/* Petits traits : quelle photo est affichée. */}
      <div className="absolute right-[max(4vw,16px)] bottom-8 flex gap-1.5">
        {photos.map((p, i) => (
          <span key={p} className="h-1 w-6 overflow-hidden rounded-full bg-white/20">
            {i === index && (
              <motion.span
                className="block h-full bg-accent"
                initial={{ width: 0 }}
                animate={{ width: '100%' }}
                transition={{ duration: duree / 1000, ease: 'linear' }}
              />
            )}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Bande de photos qui défile en continu (section « Sur le terrain »). */
export function BandePhotos({ photos }: { photos: string[] }) {
  return (
    <div className="group overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_6%,black_94%,transparent)]">
      <div className="flex w-max animate-defile gap-4 group-hover:[animation-play-state:paused]">
        {[...photos, ...photos].map((p, i) => (
          <figure
            key={i}
            className="relative h-80 w-60 flex-none overflow-hidden rounded-3xl shadow-xl shadow-nuit/20 sm:h-96 sm:w-72"
          >
            <img
              src={p}
              alt={i < photos.length ? 'Notre équipe en intervention' : ''}
              aria-hidden={i >= photos.length}
              loading="lazy"
              decoding="async"
              className="size-full object-cover transition duration-700 hover:scale-110"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-nuit/70 via-transparent to-transparent" />
          </figure>
        ))}
      </div>
    </div>
  )
}

/**
 * Fond d'en-tête : deux rangées de photos de terrain qui défilent en sens opposés, un peu inclinées,
 * teintées dans le bleu de la marque. Un voile sombre garde le texte lisible.
 * Immobile si l'appareil demande moins d'animations.
 */
export function FondDefilant({ photos }: { photos: string[] }) {
  const rangees = [photos, [...photos].reverse()]
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-20 overflow-hidden bg-nuit">
      <div className="absolute -inset-x-24 top-1/2 flex -translate-y-1/2 -rotate-6 flex-col gap-4 opacity-70">
        {rangees.map((r, i) => (
          <div
            key={i}
            className={`flex w-max gap-4 motion-reduce:animate-none ${i ? 'animate-[defile_80s_linear_infinite_reverse]' : 'animate-[defile_65s_linear_infinite]'}`}
          >
            {[...r, ...r].map((p, j) => (
              <img
                key={j}
                src={p}
                alt=""
                decoding="async"
                className="h-36 w-56 flex-none rounded-2xl object-cover brightness-110 contrast-110 grayscale sm:h-48 sm:w-72"
              />
            ))}
          </div>
        ))}
      </div>
      {/* Teinte bleue de la marque, puis voile plus foncé à gauche (texte) et en bas (contenu). */}
      <div className="absolute inset-0 bg-[#2f6fd6] mix-blend-multiply" />
      <div className="absolute inset-0 bg-gradient-to-r from-nuit/95 via-nuit/70 to-nuit/25 max-sm:from-nuit/75 max-sm:via-nuit/55 max-sm:to-nuit/35" />
      <div className="absolute inset-0 bg-gradient-to-t from-nuit via-nuit/10 to-nuit/60" />
    </div>
  )
}
