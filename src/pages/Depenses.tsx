import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { CATEGORIES_DEPENSE, db, type Depense } from '../lib/db'
import { fcfa, jour, moisCourant, nombre, texte } from '../lib/format'
import { Bouton, Carte, Champ, Kpi, Vide } from '../components/ui'
import { useConfirmation, useToast } from '../components/hooks'
import { inputCls } from '../lib/styles'

export default function Depenses() {
  const [mois, setMois] = useState(moisCourant)
  const depenses = useLiveQuery(() => db.depenses.where('date').startsWith(mois).reverse().sortBy('date'), [mois]) ?? []
  const [enEdition, setEnEdition] = useState<Depense | null>(null)
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()

  async function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const donnees = {
      date: texte(f.get('date')) || jour(),
      libelle: texte(f.get('libelle')),
      categorie: texte(f.get('categorie')),
      montant: nombre(f.get('montant')),
      note: texte(f.get('note')),
    }
    if (enEdition) await db.depenses.update(enEdition.id, donnees)
    else await db.depenses.add(donnees)
    form.reset()
    setEnEdition(null)
    afficher('Dépense enregistrée')
  }

  const total = depenses.reduce((s, d) => s + d.montant, 0)
  const parCategorie = Object.entries(
    depenses.reduce<Record<string, number>>(
      (acc, d) => ({ ...acc, [d.categorie]: (acc[d.categorie] ?? 0) + d.montant }),
      {},
    ),
  ).sort((a, b) => b[1] - a[1])

  const d = enEdition
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-6">
        <div className="flex flex-wrap items-end gap-3">
          <Champ label="Mois">
            <input type="month" className={inputCls} value={mois} onChange={(e) => setMois(e.target.value)} />
          </Champ>
          <div className="mb-3 min-w-48 flex-1">
            <Kpi label="Total des dépenses du mois" valeur={fcfa(total)} detail={`${depenses.length} dépense(s)`} />
          </div>
        </div>
        <Carte titre="Dépenses du mois">
          {depenses.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muet">
                    <th>Date</th>
                    <th>Libellé</th>
                    <th>Catégorie</th>
                    <th className="text-right">Montant</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {depenses.map((x) => (
                    <tr key={x.id} className="border-t border-ligne">
                      <td className="whitespace-nowrap py-2">{x.date.split('-').reverse().join('/')}</td>
                      <td>
                        <b>{x.libelle}</b>
                        {x.note && <small className="block text-muet">{x.note}</small>}
                      </td>
                      <td>{x.categorie}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{fcfa(x.montant)}</td>
                      <td className="whitespace-nowrap text-right">
                        <Bouton
                          variante="doux"
                          onClick={() => {
                            setEnEdition(x)
                            scrollTo(0, 0)
                          }}
                        >
                          Modifier
                        </Bouton>
                        <Bouton
                          variante="danger"
                          onClick={() => demander('Supprimer cette dépense ?', () => db.depenses.delete(x.id))}
                        >
                          Supprimer
                        </Bouton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Vide>Aucune dépense ce mois-ci.</Vide>
          )}
        </Carte>
      </div>
      <div className="space-y-6">
        <Carte titre={d ? 'Modifier la dépense' : 'Ajouter une dépense'}>
          <form key={d?.id ?? 'nouvelle'} onSubmit={enregistrer}>
            <Champ label="Libellé">
              <input
                name="libelle"
                required
                className={inputCls}
                defaultValue={d?.libelle}
                placeholder="ex. Loyer de mars"
              />
            </Champ>
            <div className="grid gap-x-3 sm:grid-cols-2">
              <Champ label="Montant (F)">
                <input name="montant" type="number" min={0} required className={inputCls} defaultValue={d?.montant} />
              </Champ>
              <Champ label="Date">
                <input name="date" type="date" required className={inputCls} defaultValue={d?.date ?? jour()} />
              </Champ>
            </div>
            <Champ label="Catégorie">
              <select name="categorie" className={inputCls} defaultValue={d?.categorie ?? CATEGORIES_DEPENSE[0]}>
                {CATEGORIES_DEPENSE.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Champ>
            <Champ label="Note (facultatif)">
              <input name="note" className={inputCls} defaultValue={d?.note} />
            </Champ>
            <div className="flex gap-2">
              {d && (
                <Bouton type="button" variante="doux" className="flex-1" onClick={() => setEnEdition(null)}>
                  Annuler
                </Bouton>
              )}
              <Bouton className="flex-1">{d ? 'Enregistrer' : 'Ajouter'}</Bouton>
            </div>
          </form>
          <p className="mt-3 text-sm text-muet">
            Les achats de marchandise ne sont pas à saisir ici : ils sont déjà comptés grâce au prix d'achat des
            produits. Les salaires sont suivis dans l'onglet « Salaires ».
          </p>
        </Carte>
        {parCategorie.length > 0 && (
          <Carte titre="Par catégorie">
            {parCategorie.map(([c, m]) => (
              <div key={c} className="my-1.5 grid grid-cols-[minmax(0,1fr)_2fr_100px] items-center gap-2 text-sm">
                <span className="truncate">{c}</span>
                <span className="block h-3 min-w-0.5 rounded bg-marque" style={{ width: `${(m / total) * 100}%` }} />
                <span className="text-right tabular-nums">{fcfa(m)}</span>
              </div>
            ))}
          </Carte>
        )}
      </div>
      {dialogue}
      {toast}
    </div>
  )
}
