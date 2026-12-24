import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { jour } from '../lib/format'
import { inputCls } from '../lib/styles'
import { Bouton } from './ui'
import { telCanonique } from '../lib/unicite'

/** Liste déroulante des clients, avec création rapide d'un nouveau client. */
export function ChoixClient({ valeur, changer }: { valeur: number | ''; changer: (id: number) => void }) {
  const clients = useLiveQuery(() => db.clients.orderBy('nom').toArray(), []) ?? []
  const [nouveau, setNouveau] = useState<{ nom: string; telephone: string } | null>(null)
  const [avis, setAvis] = useState('')

  async function creer() {
    if (!nouveau?.nom.trim()) return
    // Numéro déjà connu : un numéro = une seule fiche, on choisit le client existant.
    const tel = telCanonique(nouveau.telephone)
    const existant = tel ? (await db.clients.toArray()).find((c) => telCanonique(c.telephone) === tel) : undefined
    if (existant) {
      setAvis(`Ce numéro est déjà celui de « ${existant.nom} » : ce client est sélectionné.`)
      changer(existant.id)
      setNouveau(null)
      return
    }
    setAvis('')
    const id = await db.clients.add({
      nom: nouveau.nom.trim(),
      telephone: nouveau.telephone.trim(),
      email: '',
      adresse: '',
      note: '',
      creeLe: jour(),
    })
    changer(id)
    setNouveau(null)
  }

  if (nouveau)
    return (
      <div className="space-y-2 rounded-lg border border-ligne p-2">
        <input
          className={inputCls}
          placeholder="Nom du client"
          autoFocus
          value={nouveau.nom}
          onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })}
        />
        <input
          className={inputCls}
          placeholder="Téléphone"
          type="tel"
          value={nouveau.telephone}
          onChange={(e) => setNouveau({ ...nouveau, telephone: e.target.value })}
        />
        <div className="flex gap-2">
          <Bouton type="button" variante="doux" className="flex-1" onClick={() => setNouveau(null)}>
            Annuler
          </Bouton>
          <Bouton type="button" className="flex-1" onClick={() => void creer()}>
            Créer le client
          </Bouton>
        </div>
      </div>
    )

  return (
    <div>
      <div className="flex gap-2">
        <select required className={inputCls} value={valeur} onChange={(e) => changer(Number(e.target.value))}>
          <option value="" disabled>
            Choisir un client
          </option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nom}
              {c.telephone && ` — ${c.telephone}`}
            </option>
          ))}
        </select>
        <Bouton type="button" variante="doux" onClick={() => setNouveau({ nom: '', telephone: '' })}>
          Nouveau
        </Bouton>
      </div>
      {avis && <p className="mt-1 text-sm text-muet">{avis}</p>}
    </div>
  )
}
