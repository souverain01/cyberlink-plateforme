import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type TypePaiement } from '../lib/db'
import { fcfa, jour, moisCourant, nombre, texte } from '../lib/format'
import { Bouton, Carte, Champ, Vide } from '../components/ui'
import { useConfirmation, useToast } from '../components/hooks'
import { inputCls } from '../lib/styles'

export default function Salaires() {
  const [mois, setMois] = useState(moisCourant())
  const employes = useLiveQuery(() => db.employes.orderBy('nom').toArray(), []) ?? []
  const paiements = useLiveQuery(() => db.paiements.where('mois').equals(mois).reverse().sortBy('date'), [mois]) ?? []
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()
  const nomDe = (id: number) => employes.find((e) => e.id === id)?.nom ?? '—'

  async function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    await db.paiements.add({
      employeId: nombre(f.get('employeId')),
      type: texte(f.get('type')) as TypePaiement,
      montant: nombre(f.get('montant')),
      date: texte(f.get('date')) || jour(),
      mois,
    })
    e.currentTarget.reset()
    afficher('Versement enregistré')
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <Carte titre="Salaires du mois">
        <div className="max-w-56">
          <Champ label="Mois">
            <input
              type="month"
              className={inputCls}
              value={mois}
              onChange={(e) => setMois(e.target.value || moisCourant())}
            />
          </Champ>
        </div>
        {employes.length ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muet">
                <th>Employé</th>
                <th className="text-right">Salaire</th>
                <th className="text-right">Déjà versé</th>
                <th className="text-right">Reste</th>
              </tr>
            </thead>
            <tbody>
              {employes.map((e) => {
                const verse = paiements.filter((p) => p.employeId === e.id).reduce((s, p) => s + p.montant, 0)
                const reste = e.salaire - verse
                return (
                  <tr key={e.id} className="border-t border-ligne">
                    <td className="py-2 font-semibold">{e.nom}</td>
                    <td className="whitespace-nowrap text-right tabular-nums">{fcfa(e.salaire)}</td>
                    <td className="whitespace-nowrap text-right tabular-nums">{fcfa(verse)}</td>
                    <td
                      className={`whitespace-nowrap text-right tabular-nums ${reste > 0 ? 'font-semibold text-danger' : ''}`}
                    >
                      {fcfa(reste)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <Vide>Ajoutez d'abord vos employés.</Vide>
        )}
        <h3 className="mt-6 mb-2 font-titre text-lg">Versements du mois</h3>
        {paiements.length ? (
          <table className="w-full text-sm">
            <tbody>
              {paiements.map((p) => (
                <tr key={p.id} className="border-t border-ligne">
                  <td className="py-2">{p.date}</td>
                  <td>{nomDe(p.employeId)}</td>
                  <td>{p.type}</td>
                  <td className="whitespace-nowrap text-right tabular-nums">{fcfa(p.montant)}</td>
                  <td className="text-right">
                    <Bouton
                      variante="danger"
                      onClick={() => demander('Supprimer ce versement ?', () => db.paiements.delete(p.id))}
                    >
                      Supprimer
                    </Bouton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Vide>Aucun versement ce mois-ci.</Vide>
        )}
      </Carte>
      <Carte titre="Enregistrer un versement">
        <form onSubmit={enregistrer}>
          <Champ label="Employé">
            <select name="employeId" required className={inputCls}>
              {employes.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nom}
                </option>
              ))}
            </select>
          </Champ>
          <Champ label="Type">
            <select name="type" className={inputCls}>
              <option>Salaire</option>
              <option>Avance</option>
              <option>Prime</option>
            </select>
          </Champ>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Champ label="Montant (F)">
              <input name="montant" type="number" min={1} required className={inputCls} />
            </Champ>
            <Champ label="Date">
              <input name="date" type="date" className={inputCls} defaultValue={jour()} />
            </Champ>
          </div>
          <p className="mb-3 text-sm text-muet">Le versement compte pour le mois choisi à gauche ({mois}).</p>
          <Bouton disabled={!employes.length}>Enregistrer</Bouton>
        </form>
      </Carte>
      {dialogue}
      {toast}
    </div>
  )
}
