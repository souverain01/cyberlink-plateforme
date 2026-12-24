import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Employe } from '../lib/db'
import { fcfa, nombre, texte } from '../lib/format'
import { Bouton, Carte, Champ, Vide } from '../components/ui'
import { useConfirmation, useToast } from '../components/hooks'
import { inputCls } from '../lib/styles'
import { Etoiles } from '../components/Etoiles'
import { doublonEmploye } from '../lib/unicite'

const moyenneNotes = (n: number[]) => n.reduce((s, x) => s + x, 0) / n.length

export default function Personnel() {
  const employes = useLiveQuery(() => db.employes.orderBy('nom').toArray(), []) ?? []
  // Notes laissées par les clients sur les interventions de chaque technicien.
  const notes =
    useLiveQuery(async () => {
      const parEmploye = new Map<number, number[]>()
      for (const i of await db.interventions.toArray())
        if (i.evaluation)
          for (const e of i.technicienIds) parEmploye.set(e, [...(parEmploye.get(e) ?? []), i.evaluation.note])
      for (const d of await db.demandes.toArray())
        if (d.evaluation && d.employeId != null)
          parEmploye.set(d.employeId, [...(parEmploye.get(d.employeId) ?? []), d.evaluation.note])
      return parEmploye
    }, []) ?? new Map<number, number[]>()
  const [enEdition, setEnEdition] = useState<Employe | null>(null)
  const [erreur, setErreur] = useState('')
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()

  async function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const prenom = texte(f.get('prenom'))
    const nomFamille = texte(f.get('nomFamille'))
    const donnees = {
      nom: [prenom, nomFamille].filter(Boolean).join(' '),
      prenom,
      nomFamille,
      poste: texte(f.get('poste')),
      telephone: texte(f.get('telephone')),
      salaire: nombre(f.get('salaire')),
      dateEmbauche: texte(f.get('dateEmbauche')),
    }
    // Un numéro de téléphone ne sert qu'à un seul employé.
    const doublon = await doublonEmploye(donnees.telephone, undefined, enEdition?.id)
    setErreur(doublon)
    if (doublon) return
    if (enEdition) await db.employes.update(enEdition.id, donnees)
    else await db.employes.add(donnees)
    form.reset()
    setEnEdition(null)
    afficher('Employé enregistré')
  }

  const p = enEdition
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <Carte titre="Employés">
        {employes.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muet">
                  <th>Nom</th>
                  <th>Poste</th>
                  <th>Téléphone</th>
                  <th className="text-right">Salaire</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {employes.map((x) => (
                  <tr key={x.id} className="border-t border-ligne">
                    <td className="py-2">
                      <b>{x.nom}</b>
                      <br />
                      <small className="text-muet">Depuis {x.dateEmbauche || '—'}</small>
                    </td>
                    <td>
                      {x.poste}
                      {notes.get(x.id) && (
                        <small className="flex items-center gap-1 text-muet">
                          <Etoiles note={moyenneNotes(notes.get(x.id)!)} taille="size-3.5" />
                          {moyenneNotes(notes.get(x.id)!).toFixed(1).replace('.', ',')} ({notes.get(x.id)!.length} avis)
                        </small>
                      )}
                    </td>
                    <td>{x.telephone}</td>
                    <td className="whitespace-nowrap text-right tabular-nums">{fcfa(x.salaire)}</td>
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
                        onClick={() => demander('Retirer cet employé de la liste ?', () => db.employes.delete(x.id))}
                      >
                        Retirer
                      </Bouton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Vide>Aucun employé enregistré.</Vide>
        )}
      </Carte>
      <Carte titre={p ? 'Modifier' : 'Ajouter un employé'}>
        <form key={p?.id ?? 'nouveau'} onSubmit={enregistrer}>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Champ label="Prénom">
              <input name="prenom" required autoComplete="off" className={inputCls} defaultValue={p?.prenom} />
            </Champ>
            <Champ label="Nom">
              <input
                name="nomFamille"
                required
                autoComplete="off"
                className={inputCls}
                defaultValue={p ? (p.nomFamille ?? (p.prenom ? '' : p.nom)) : ''}
              />
            </Champ>
          </div>
          <Champ label="Poste (qualité montrée aux clients)">
            <input
              name="poste"
              className={inputCls}
              defaultValue={p?.poste}
              placeholder="ex. Technicien, Vendeur, Caissière"
            />
          </Champ>
          <Champ label="Téléphone">
            <input name="telephone" type="tel" className={inputCls} defaultValue={p?.telephone} />
          </Champ>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Champ label="Salaire mensuel (F)">
              <input name="salaire" type="number" min={0} className={inputCls} defaultValue={p?.salaire} />
            </Champ>
            <Champ label="Date d'embauche">
              <input name="dateEmbauche" type="date" className={inputCls} defaultValue={p?.dateEmbauche} />
            </Champ>
          </div>
          {erreur && (
            <p role="alert" className="mb-3 text-sm text-danger">
              {erreur}
            </p>
          )}
          <div className="flex gap-2">
            {p && (
              <Bouton
                type="button"
                variante="doux"
                className="flex-1"
                onClick={() => {
                  setEnEdition(null)
                  setErreur('')
                }}
              >
                Annuler
              </Bouton>
            )}
            <Bouton className="flex-1">{p ? 'Enregistrer' : 'Ajouter'}</Bouton>
          </div>
        </form>
      </Carte>
      {dialogue}
      {toast}
    </div>
  )
}
