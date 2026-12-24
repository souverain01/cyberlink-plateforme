import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { MailCheck } from 'lucide-react'
import { inputCls } from '../lib/styles'
import { Champ } from './ui'

/**
 * Étape « code de vérification » : le code à 6 chiffres reçu par e-mail (ou SMS plus tard).
 * Le champ s'appelle « otp » dans le formulaire parent. Renvoyer le code est possible après 60 s.
 */
export function ChampOtp({
  masque,
  renvoyer,
  modifier,
  libelleModifier = 'Modifier mes informations',
}: {
  /** Adresse masquée où le code est parti (ex. « s•••@gmail.com »). */
  masque: string
  renvoyer: () => Promise<void>
  modifier: () => void
  libelleModifier?: string
}) {
  const [attente, setAttente] = useState(60)
  useEffect(() => {
    if (attente <= 0) return
    const t = setTimeout(() => setAttente(attente - 1), 1000)
    return () => clearTimeout(t)
  }, [attente])

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <p role="status" className="mb-4 flex items-start gap-3 rounded-2xl bg-marque-doux p-3 text-sm text-marque">
        <MailCheck className="mt-0.5 size-5 flex-none" />
        <span>
          Un code à 6 chiffres vient d’être envoyé à <b className="break-all">{masque}</b>. Il est valable 10 minutes.
          Pensez à regarder dans les courriers indésirables.
        </span>
      </p>
      <Champ label="Code de vérification">
        <input
          name="otp"
          required
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          placeholder="••••••"
          title="Les 6 chiffres reçus"
          className={`${inputCls} text-center font-mono text-2xl tracking-[0.5em]`}
        />
      </Champ>
      <div className="mb-3 flex flex-wrap justify-between gap-2 text-sm">
        <button
          type="button"
          disabled={attente > 0}
          onClick={() => void renvoyer().then(() => setAttente(60))}
          className="min-h-11 cursor-pointer font-semibold text-marque disabled:cursor-default disabled:text-muet"
        >
          {attente > 0 ? `Renvoyer le code (${attente} s)` : 'Renvoyer le code'}
        </button>
        <button type="button" onClick={modifier} className="min-h-11 cursor-pointer text-muet hover:text-encre">
          {libelleModifier}
        </button>
      </div>
    </motion.div>
  )
}
