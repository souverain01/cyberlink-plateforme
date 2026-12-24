import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Produit } from '../lib/db'
import { fcfa, nombre, texte } from '../lib/format'
import { Bouton, Carte, Champ, Vide } from '../components/ui'
import { useConfirmation, useToast } from '../components/hooks'
import { inputCls } from '../lib/styles'
import { useDroits } from '../lib/droits'
import { compresserImage } from '../lib/images'
import { MARQUE_EXEMPLE, ajouterProduitsExemples, retirerProduitsExemples } from '../lib/exemples'

export default function Stock() {
  const { peut } = useDroits()
  const voirAchat = peut('prixAchat')
  const produits = useLiveQuery(() => db.produits.orderBy('nom').toArray(), []) ?? []
  const couts = useLiveQuery(async () => new Map((await db.couts.toArray()).map((c) => [c.id, c.prixAchat])), [])
  const [enEdition, setEnEdition] = useState<Produit | null>(null)
  const [image, setImage] = useState<string | undefined>()
  const [reception, setReception] = useState({ id: '', quantite: '' })
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()

  function editer(x: Produit | null) {
    setEnEdition(x)
    setImage(x?.image)
    if (x) scrollTo(0, 0)
  }

  async function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const donnees = {
      nom: texte(f.get('nom')),
      categorie: texte(f.get('categorie')),
      prixVente: nombre(f.get('prixVente')),
      stock: nombre(f.get('stock')),
      seuil: nombre(f.get('seuil')),
      image,
      enBoutique: f.get('enBoutique') === 'on',
      description: texte(f.get('description')).slice(0, 1000),
    }
    await db.transaction('rw', db.produits, db.couts, async () => {
      const id = enEdition ? enEdition.id : await db.produits.add(donnees as Produit)
      if (enEdition) await db.produits.update(id, donnees)
      // Le prix d'achat est rangé à part, invisible pour les comptes sans ce droit.
      if (voirAchat) await db.couts.put({ id, prixAchat: nombre(f.get('prixAchat')) })
    })
    form.reset()
    editer(null)
    afficher('Produit enregistré')
  }

  async function recevoir() {
    const id = Number(reception.id || produits[0]?.id)
    const q = Number(reception.quantite)
    if (!id || q <= 0) return
    await db.produits
      .where('id')
      .equals(id)
      .modify((p) => {
        p.stock += q
      })
    setReception({ id: String(id), quantite: '' })
    afficher(`${q} ajouté(s) au stock`)
  }

  const p = enEdition
  const nbExemples = produits.filter((x) => x.description?.startsWith(MARQUE_EXEMPLE)).length
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      {peut('produits') && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-marque/30 bg-marque-doux/40 px-4 py-3 lg:col-span-2">
          <p className="text-sm text-muet">
            {nbExemples
              ? `${nbExemples} article(s) d’exemple sont affichés dans la boutique en ligne du site.`
              : 'Voir la boutique en ligne avec des articles fictifs (caméras, réseau, alarme…), avant d’ajouter les vrais.'}
          </p>
          {nbExemples ? (
            <Bouton
              variante="danger"
              onClick={() =>
                demander('Retirer tous les articles d’exemple ?', async () =>
                  afficher(`${await retirerProduitsExemples()} article(s) d’exemple retiré(s)`),
                )
              }
            >
              Retirer les exemples
            </Bouton>
          ) : (
            <Bouton
              variante="doux"
              onClick={async () => {
                await ajouterProduitsExemples()
                afficher('Articles d’exemple ajoutés à la boutique')
              }}
            >
              Ajouter des articles d’exemple
            </Bouton>
          )}
        </div>
      )}
      <Carte titre="Tous les produits">
        {produits.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muet">
                  <th>Produit</th>
                  <th>Catégorie</th>
                  {voirAchat && <th className="text-right">Achat</th>}
                  <th className="text-right">Vente</th>
                  {voirAchat && <th className="text-right">Marge</th>}
                  <th className="text-right">Stock</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {produits.map((x) => (
                  <tr key={x.id} className="border-t border-ligne">
                    <td className="min-w-56 py-2">
                      <span className="flex items-center gap-2 font-semibold">
                        {x.image ? (
                          <img src={x.image} alt="" className="size-9 flex-none rounded-lg object-cover" />
                        ) : (
                          <span className="grid size-9 flex-none place-items-center rounded-lg bg-marque-doux text-marque">
                            {x.nom.charAt(0).toUpperCase()}
                          </span>
                        )}
                        {x.nom}
                        {x.enBoutique && (
                          <span className="rounded-full bg-accent/15 px-2 text-xs font-bold whitespace-nowrap text-accent-fonce">
                            En ligne
                          </span>
                        )}
                      </span>
                    </td>
                    <td>{x.categorie}</td>
                    {voirAchat && (
                      <td className="whitespace-nowrap text-right tabular-nums">{fcfa(couts?.get(x.id) ?? 0)}</td>
                    )}
                    <td className="whitespace-nowrap text-right tabular-nums">{fcfa(x.prixVente)}</td>
                    {voirAchat && (
                      <td className="whitespace-nowrap text-right text-muet tabular-nums">
                        {fcfa(x.prixVente - (couts?.get(x.id) ?? 0))}
                      </td>
                    )}
                    <td className={`text-right tabular-nums ${x.stock <= x.seuil ? 'font-semibold text-danger' : ''}`}>
                      {x.stock}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {peut('produits') && (
                        <>
                          <Bouton variante="doux" onClick={() => editer(x)}>
                            Modifier
                          </Bouton>
                          <Bouton
                            variante="danger"
                            onClick={() =>
                              demander('Supprimer ce produit ?', () =>
                                db.transaction('rw', db.produits, db.couts, async () => {
                                  await db.produits.delete(x.id)
                                  if (voirAchat) await db.couts.delete(x.id)
                                }),
                              )
                            }
                          >
                            Supprimer
                          </Bouton>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Vide>Aucun produit enregistré.</Vide>
        )}
      </Carte>
      {peut('produits') && (
        <div className="space-y-6">
          <Carte titre={p ? 'Modifier le produit' : 'Ajouter un produit'}>
            <form key={p?.id ?? 'nouveau'} onSubmit={enregistrer}>
              <Champ label="Nom du produit">
                <input name="nom" required className={inputCls} defaultValue={p?.nom} />
              </Champ>
              <Champ label="Catégorie">
                <input name="categorie" className={inputCls} defaultValue={p?.categorie} placeholder="ex. Boissons" />
              </Champ>
              <div className="grid gap-x-3 sm:grid-cols-2">
                {voirAchat && (
                  <Champ label="Prix d'achat (F)">
                    <input
                      name="prixAchat"
                      type="number"
                      min={0}
                      className={inputCls}
                      defaultValue={p ? couts?.get(p.id) : undefined}
                    />
                  </Champ>
                )}
                <Champ label="Prix de vente (F)">
                  <input
                    name="prixVente"
                    type="number"
                    min={0}
                    required
                    className={inputCls}
                    defaultValue={p?.prixVente}
                  />
                </Champ>
                <Champ label="Quantité en stock">
                  <input name="stock" type="number" className={inputCls} defaultValue={p?.stock ?? 0} />
                </Champ>
                <Champ label="Alerte si stock ≤">
                  <input name="seuil" type="number" min={0} className={inputCls} defaultValue={p?.seuil ?? 5} />
                </Champ>
              </div>
              <Champ label="Description pour la boutique en ligne (facultatif)">
                <textarea
                  name="description"
                  rows={2}
                  maxLength={1000}
                  className={inputCls}
                  defaultValue={p?.description}
                  placeholder="ex. Caméra 4 MP, vision de nuit 30 m, garantie 1 an"
                />
              </Champ>
              <label className="mb-3 flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-marque-doux/60 px-3 font-semibold text-marque">
                <input
                  name="enBoutique"
                  type="checkbox"
                  className="size-5 accent-marque"
                  defaultChecked={p?.enBoutique}
                />
                Afficher dans la boutique en ligne du site
              </label>
              <div className="mb-3 flex items-center gap-3 text-sm text-muet">
                {image ? (
                  <img src={image} alt="" className="size-16 rounded-xl object-cover" />
                ) : (
                  <span className="grid size-16 place-items-center rounded-xl border-2 border-dashed border-ligne">
                    Photo
                  </span>
                )}
                <label className="cursor-pointer font-semibold text-marque underline">
                  {image ? 'Changer la photo' : 'Ajouter une photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={async (e) => {
                      const fichier = e.target.files?.[0]
                      e.target.value = ''
                      if (fichier) setImage(await compresserImage(fichier, 600))
                    }}
                  />
                </label>
                {image && (
                  <button
                    type="button"
                    className="cursor-pointer text-danger underline"
                    onClick={() => setImage(undefined)}
                  >
                    Retirer
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                {p && (
                  <Bouton type="button" variante="doux" className="flex-1" onClick={() => editer(null)}>
                    Annuler
                  </Bouton>
                )}
                <Bouton className="flex-1">{p ? 'Enregistrer' : 'Ajouter'}</Bouton>
              </div>
            </form>
          </Carte>
          {produits.length > 0 && (
            <Carte titre="Réception de marchandise">
              <div className="grid gap-x-3 sm:grid-cols-2">
                <Champ label="Produit">
                  <select
                    className={inputCls}
                    value={reception.id}
                    onChange={(e) => setReception({ ...reception, id: e.target.value })}
                  >
                    {produits.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.nom}
                      </option>
                    ))}
                  </select>
                </Champ>
                <Champ label="Quantité reçue">
                  <input
                    type="number"
                    min={1}
                    className={inputCls}
                    value={reception.quantite}
                    onChange={(e) => setReception({ ...reception, quantite: e.target.value })}
                  />
                </Champ>
              </div>
              <Bouton variante="doux" onClick={recevoir}>
                Ajouter au stock
              </Bouton>
            </Carte>
          )}
        </div>
      )}
      {dialogue}
      {toast}
    </div>
  )
}
