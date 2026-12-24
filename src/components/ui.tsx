import type { ButtonHTMLAttributes, ReactNode } from 'react'

export function Carte({
  titre,
  children,
  className = '',
}: {
  titre?: string
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`min-w-0 rounded-2xl border border-ligne bg-fond p-4 shadow-sm sm:p-5 ${className}`}>
      {titre && <h2 className="mb-3 font-titre text-xl">{titre}</h2>}
      {children}
    </section>
  )
}

export function Kpi({
  label,
  valeur,
  detail,
  alerte,
}: {
  label: string
  valeur: string
  detail?: ReactNode
  alerte?: boolean
}) {
  return (
    <div className="rounded-2xl border border-ligne bg-gradient-to-br from-fond to-carte px-4 py-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="text-sm text-muet">{label}</div>
      <div className={`whitespace-nowrap text-2xl font-bold tabular-nums ${alerte ? 'text-danger' : ''}`}>{valeur}</div>
      {detail && <div className="text-sm text-muet">{detail}</div>}
    </div>
  )
}

export function Vide({ children }: { children: ReactNode }) {
  return <p className="py-3 text-muet">{children}</p>
}

export function Champ({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mb-3 block text-sm text-muet">
      {label}
      <div className="mt-1 text-base text-encre">{children}</div>
    </label>
  )
}

export function Bouton({
  variante = 'plein',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'plein' | 'doux' | 'danger' }) {
  const styles = {
    plein: 'bg-marque text-white shadow-md shadow-marque/20 hover:brightness-110',
    doux: 'bg-marque-doux text-marque',
    danger: 'bg-transparent text-danger',
  }[variante]
  return (
    <button
      className={`min-h-11 cursor-pointer rounded-xl px-4 py-2 font-semibold transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
      {...props}
    />
  )
}

/** Petite étiquette colorée (statut). */
export function Badge({
  ton = 'neutre',
  children,
}: {
  ton?: 'neutre' | 'marque' | 'ok' | 'alerte' | 'danger'
  children: ReactNode
}) {
  const styles = {
    neutre: 'bg-carte text-muet border-ligne',
    marque: 'bg-marque-doux text-marque border-transparent',
    ok: 'bg-emerald-600/12 text-emerald-700 dark:text-emerald-400 border-transparent',
    alerte: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-transparent',
    danger: 'bg-danger/12 text-danger border-transparent',
  }[ton]
  return (
    <span className={`inline-block rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${styles}`}>
      {children}
    </span>
  )
}

/** Note sur 5 étoiles ; cliquable si `choisir` est fourni. */
export function Etoiles({ note, choisir }: { note: number; choisir?: (n: number) => void }) {
  return (
    <span className="inline-flex text-amber-500" role={choisir ? 'radiogroup' : 'img'} aria-label={`${note} sur 5`}>
      {[1, 2, 3, 4, 5].map((n) =>
        choisir ? (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={n === note}
            aria-label={`${n} étoile(s)`}
            className="size-11 cursor-pointer text-3xl leading-none"
            onClick={() => choisir(n)}
          >
            {n <= note ? '★' : '☆'}
          </button>
        ) : (
          <span key={n}>{n <= note ? '★' : '☆'}</span>
        ),
      )}
    </span>
  )
}
