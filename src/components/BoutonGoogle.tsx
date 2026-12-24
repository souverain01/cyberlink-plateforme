import { useEffect, useRef, useState } from 'react'
import { seConnecterGoogle } from '../lib/compte'

/** Le peu de Google Identity Services dont on se sert. */
interface Gis {
  accounts: {
    id: {
      initialize: (o: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode?: 'popup' }) => void
      renderButton: (el: HTMLElement, o: Record<string, string | number>) => void
    }
  }
}

let script: Promise<Gis> | null = null
function chargerGis(): Promise<Gis> {
  script ??= new Promise<Gis>((ok, ko) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => ok((window as unknown as { google: Gis }).google)
    s.onerror = () => {
      script = null
      ko(new Error('Google injoignable'))
    }
    document.head.appendChild(s)
  })
  return script
}

/**
 * Bouton officiel « Se connecter avec Google ». À la fin, la session est ouverte
 * (l'application passe d'elle-même à l'écran suivant) ; `quandErreur` reçoit le message sinon.
 */
export function BoutonGoogle({
  clientId,
  texte = 'signin_with',
  quandErreur,
  avant,
}: {
  clientId: string
  texte?: 'signin_with' | 'continue_with' | 'signup_with'
  quandErreur: (message: string) => void
  /** Appelé juste avant d'ouvrir la session (ex. garder les informations d'inscription). */
  avant?: () => void
}) {
  const boite = useRef<HTMLDivElement>(null)
  const [etat, setEtat] = useState<'chargement' | 'pret' | 'hors-ligne' | 'attente'>('chargement')
  // Les fonctions changent à chaque rendu : on garde la dernière sans relancer le bouton.
  const rappels = useRef({ quandErreur, avant })
  useEffect(() => {
    rappels.current = { quandErreur, avant }
  })

  useEffect(() => {
    let actif = true
    chargerGis()
      .then((g) => {
        if (!actif || !boite.current) return
        g.accounts.id.initialize({
          client_id: clientId,
          ux_mode: 'popup',
          callback: async (r) => {
            if (!r.credential) return rappels.current.quandErreur('Connexion Google annulée.')
            rappels.current.avant?.()
            setEtat('attente')
            const erreur = await seConnecterGoogle(r.credential)
            if (!actif) return
            setEtat('pret')
            if (erreur) rappels.current.quandErreur(erreur)
          },
        })
        g.accounts.id.renderButton(boite.current, {
          type: 'standard',
          theme: 'filled_blue',
          size: 'large',
          shape: 'pill',
          text: texte,
          logo_alignment: 'left',
          locale: 'fr',
          width: Math.min(400, Math.max(220, Math.round(boite.current.getBoundingClientRect().width))),
        })
        setEtat('pret')
      })
      .catch(() => actif && setEtat('hors-ligne'))
    return () => {
      actif = false
    }
  }, [clientId, texte])

  return (
    <div className="relative min-h-11">
      <div
        ref={boite}
        className={`flex justify-center ${etat === 'attente' ? 'pointer-events-none opacity-50' : ''}`}
      />
      {etat === 'chargement' && <div className="absolute inset-0 animate-pulse rounded-full bg-carte" />}
      {etat === 'attente' && (
        <p role="status" className="mt-2 text-center text-sm text-muet">
          Ouverture de votre compte…
        </p>
      )}
      {etat === 'hors-ligne' && (
        <p role="alert" className="text-center text-sm text-danger">
          Google est injoignable : vérifiez la connexion Internet, puis rechargez la page.
        </p>
      )}
    </div>
  )
}
