import { useEffect, useState } from 'react'
import { reglagesServeur } from './enLigne'

/** Identifiant client Google du serveur : `undefined` le temps de le lire, '' si non configuré. */
export function useGoogle(): string | undefined {
  const [id, setId] = useState<string>()
  useEffect(() => {
    let actif = true
    void reglagesServeur().then((r) => actif && setId(r.google))
    return () => {
      actif = false
    }
  }, [])
  return id
}
