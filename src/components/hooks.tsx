import { useEffect, useState } from 'react'
import { Bouton } from './ui'

/** Fenêtre de confirmation (remplace window.confirm). */
export function useConfirmation() {
  const [demande, setDemande] = useState<{ texte: string; action: () => void } | null>(null)
  const dialogue = demande && (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm rounded-xl bg-fond p-5">
        <p className="mb-4">{demande.texte}</p>
        <div className="flex gap-2">
          <Bouton variante="doux" className="flex-1" onClick={() => setDemande(null)}>
            Annuler
          </Bouton>
          <Bouton
            className="flex-1"
            onClick={() => {
              demande.action()
              setDemande(null)
            }}
          >
            Confirmer
          </Bouton>
        </div>
      </div>
    </div>
  )
  return { demander: (texte: string, action: () => void) => setDemande({ texte, action }), dialogue }
}

/** Petit message temporaire en bas de l'écran. */
export function useToast() {
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(''), 2200)
    return () => clearTimeout(t)
  }, [msg])
  const toast = msg && (
    <div className="fixed bottom-28 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-encre px-4 py-2.5 text-fond shadow-xl md:bottom-14">
      {msg}
    </div>
  )
  return { afficher: setMsg, toast }
}
