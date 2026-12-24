import { Star } from 'lucide-react'

const LIBELLES_NOTE = ['Très décevant', 'Décevant', 'Correct', 'Bien', 'Excellent']

/** Note en étoiles, en lecture seule (ex. ★★★★☆). */
export function Etoiles({ note, taille = 'size-4' }: { note: number; taille?: string }) {
  const n = Math.round(note)
  return (
    <span
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={`${note.toFixed(1).replace('.0', '')} sur 5`}
    >
      {[1, 2, 3, 4, 5].map((k) => (
        <Star
          key={k}
          aria-hidden
          className={`${taille} ${k <= n ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'}`}
        />
      ))}
    </span>
  )
}

/** Choix d'une note de 1 à 5 étoiles (grands boutons faciles à toucher). */
export function ChoixEtoiles({ valeur, changer }: { valeur: number; changer: (n: number) => void }) {
  return (
    <div>
      <div role="radiogroup" aria-label="Note sur 5" className="flex gap-1">
        {[1, 2, 3, 4, 5].map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={valeur === k}
            aria-label={`${k} étoile${k > 1 ? 's' : ''} : ${LIBELLES_NOTE[k - 1]}`}
            onClick={() => changer(k)}
            className="grid size-12 cursor-pointer place-items-center rounded-xl transition hover:scale-110 hover:bg-amber-400/10"
          >
            <Star
              aria-hidden
              className={`size-8 transition ${k <= valeur ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'}`}
            />
          </button>
        ))}
      </div>
      <p className="mt-1 h-5 text-sm font-semibold text-amber-600">{valeur ? LIBELLES_NOTE[valeur - 1] : ''}</p>
    </div>
  )
}
