import { useState } from 'react'
import { MessageCircle, Minus, Package, Plus, Search, ShoppingBag } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { fcfa } from '../lib/format'
import { CommandeBoutique } from './CommandeBoutique'
import { useBoutique, usePanier, type ProduitBoutique } from '../lib/boutique'

export function BoutiqueEnLigne({
  nom,
  whatsapp,
  adresse,
  alerteActive,
}: {
  nom: string
  whatsapp: string
  adresse: string
  alerteActive: boolean
}) {
  const produits = useBoutique()
  const { panier, changer, vider } = usePanier()
  const [categorie, setCategorie] = useState('Tout')
  const [recherche, setRecherche] = useState('')
  const categories = ['Tout', ...new Set((produits ?? []).map((p) => p.categorie).filter(Boolean))]
  const terme = recherche.trim().toLocaleLowerCase('fr')
  const visibles = (produits ?? []).filter((p) => {
    const correspondCategorie = categorie === 'Tout' || p.categorie === categorie
    const correspondRecherche = `${p.nom} ${p.categorie} ${p.description ?? ''}`.toLocaleLowerCase('fr').includes(terme)
    return correspondCategorie && correspondRecherche
  })
  const articles = (produits ?? []).filter((p) => panier[p.id])
  const quantiteTotale = articles.reduce((somme, p) => somme + panier[p.id], 0)
  const total = articles.reduce((somme, p) => somme + panier[p.id] * p.prixVente, 0)
  const [commande, setCommande] = useState(false)

  return (
    <section id="boutique" className="scroll-mt-24 border-y border-ligne bg-carte/70 py-20 md:py-28">
      <div className="mx-auto max-w-[1240px] px-[max(4vw,16px)]">
        <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-2 text-sm font-bold uppercase text-marque">La sélection</p>
            <h2 className="font-titre text-3xl font-bold md:text-4xl">Notre boutique</h2>
            <p className="mt-2 max-w-xl text-muet">Parcourez nos produits et demandez votre commande directement.</p>
          </div>
          <div className="flex items-center gap-2 text-sm font-semibold text-encre">
            <ShoppingBag className="size-5 text-marque" />
            {quantiteTotale} article{quantiteTotale > 1 ? 's' : ''}
          </div>
        </div>

        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0">
            <label className="mb-5 flex h-12 max-w-lg items-center gap-3 rounded-lg border border-ligne bg-fond px-4 text-muet">
              <Search className="size-5 flex-none" />
              <input
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Rechercher un produit"
                className="min-w-0 flex-1 bg-transparent text-encre outline-none placeholder:text-muet"
              />
            </label>

            {categories.length > 2 && (
              <div className="mb-6 flex gap-2 overflow-x-auto pb-2" aria-label="Filtrer par catégorie">
                {categories.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCategorie(item)}
                    aria-pressed={categorie === item}
                    className={`min-h-10 flex-none rounded-lg px-4 text-sm font-semibold transition ${categorie === item ? 'bg-marque text-white' : 'border border-ligne bg-fond text-muet hover:text-encre'}`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}

            {produits === null ? (
              <div className="grid min-h-56 place-items-center text-muet">Chargement des produits…</div>
            ) : visibles.length ? (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
                {visibles.map((produit) => (
                  <ProduitCarte
                    key={produit.id}
                    produit={produit}
                    quantite={panier[produit.id] ?? 0}
                    changer={changer}
                  />
                ))}
              </div>
            ) : (
              <div className="grid min-h-56 place-items-center rounded-lg border border-dashed border-ligne px-5 text-center">
                <div>
                  <Package className="mx-auto size-9 text-muet" />
                  <p className="mt-3 font-semibold">{produits.length ? 'Aucun résultat' : 'La boutique se prépare'}</p>
                  <p className="mt-1 text-sm text-muet">
                    {produits.length
                      ? 'Essayez un autre mot ou une autre catégorie.'
                      : 'Les produits seront affichés ici dès leur publication.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          <aside className="border-t border-ligne pt-5 lg:sticky lg:top-24 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-titre text-xl font-bold">Mon panier</h3>
              {articles.length > 0 && (
                <button type="button" onClick={vider} className="text-sm font-semibold text-marque hover:underline">
                  Vider
                </button>
              )}
            </div>
            {articles.length ? (
              <ul className="mt-4 divide-y divide-ligne">
                {articles.map((produit) => (
                  <LignePanier key={produit.id} produit={produit} quantite={panier[produit.id]} changer={changer} />
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-muet">Votre panier est vide.</p>
            )}
            <div className="mt-5 flex items-center justify-between border-t border-ligne pt-4 font-semibold">
              <span>Total estimé</span>
              <span className="tabular-nums">{fcfa(total)}</span>
            </div>
            <button
              type="button"
              disabled={!articles.length}
              onClick={() => setCommande(true)}
              className="mt-4 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#159b62] px-4 font-bold text-white shadow-lg shadow-emerald-700/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:bg-ligne disabled:text-muet disabled:shadow-none"
            >
              <MessageCircle className="size-5" /> Valider ma commande
            </button>
            <p className="mt-2 text-xs text-muet">Livraison ou retrait en boutique · reçu immédiat</p>
          </aside>
        </div>
      </div>
      {/* Téléphone : rappel du panier en bas de l'écran. */}
      <AnimatePresence>
        {articles.length > 0 && !commande && (
          <motion.button
            type="button"
            initial={{ y: 90 }}
            animate={{ y: 0 }}
            exit={{ y: 90 }}
            onClick={() => setCommande(true)}
            className={`fixed bottom-14 left-4 z-40 flex ${whatsapp ? 'right-24' : 'right-4'} min-h-14 cursor-pointer items-center justify-between rounded-2xl bg-[#159b62] px-5 font-bold text-white shadow-2xl lg:hidden`}
          >
            <span className="flex items-center gap-2">
              <ShoppingBag className="size-5" /> {quantiteTotale} article{quantiteTotale > 1 ? 's' : ''}
            </span>
            <span>Valider · {fcfa(total)}</span>
          </motion.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {commande && (
          <CommandeBoutique
            articles={articles}
            panier={panier}
            boutique={nom}
            whatsapp={whatsapp}
            alerteActive={alerteActive}
            adresse={adresse}
            fermer={() => setCommande(false)}
            vider={vider}
          />
        )}
      </AnimatePresence>
    </section>
  )
}

function ProduitCarte({
  produit,
  quantite,
  changer,
}: {
  produit: ProduitBoutique
  quantite: number
  changer: (id: number, delta: number) => void
}) {
  return (
    <article className="overflow-hidden rounded-lg border border-ligne bg-fond">
      <div className="relative aspect-[4/3] bg-marque-doux">
        {produit.image ? (
          <img src={produit.image} alt={produit.nom} loading="lazy" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center text-marque">
            <Package className="size-12" strokeWidth={1.4} />
          </div>
        )}
        <span
          className={`absolute top-2 left-2 rounded-md px-2 py-0.5 text-[11px] font-bold sm:top-3 sm:left-3 sm:px-2.5 sm:py-1 sm:text-xs ${produit.disponible ? 'bg-white text-[#16764c]' : 'bg-white text-muet'}`}
        >
          {produit.disponible ? 'Disponible' : 'Indisponible'}
        </span>
      </div>
      <div className="p-3 sm:p-4">
        <p className="text-[11px] font-bold uppercase text-marque sm:text-xs">{produit.categorie || 'Produit'}</p>
        <h3 className="mt-1 line-clamp-2 font-titre text-[15px] leading-snug font-bold sm:line-clamp-1 sm:text-lg">
          {produit.nom}
        </h3>
        {produit.description && (
          <p className="mt-1 line-clamp-2 hidden min-h-10 text-sm text-muet sm:block">{produit.description}</p>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 sm:mt-4">
          <p className="font-titre text-base font-bold tabular-nums sm:text-lg">{fcfa(produit.prixVente)}</p>
          {quantite ? (
            <ControleQuantite
              quantite={quantite}
              diminuer={() => changer(produit.id, -1)}
              augmenter={() => changer(produit.id, 1)}
              indisponible={!produit.disponible}
            />
          ) : (
            <button
              type="button"
              disabled={!produit.disponible}
              onClick={() => changer(produit.id, 1)}
              className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-marque px-3 sm:w-auto text-sm font-bold text-white transition hover:bg-marque/90 disabled:cursor-not-allowed disabled:bg-ligne disabled:text-muet"
            >
              <Plus className="size-4" /> Ajouter
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

function LignePanier({
  produit,
  quantite,
  changer,
}: {
  produit: ProduitBoutique
  quantite: number
  changer: (id: number, delta: number) => void
}) {
  return (
    <li className="py-3">
      <div className="flex justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{produit.nom}</p>
          <p className="mt-0.5 text-sm text-muet">{fcfa(produit.prixVente * quantite)}</p>
        </div>
        <ControleQuantite
          quantite={quantite}
          diminuer={() => changer(produit.id, -1)}
          augmenter={() => changer(produit.id, 1)}
          indisponible={!produit.disponible}
        />
      </div>
    </li>
  )
}

function ControleQuantite({
  quantite,
  diminuer,
  augmenter,
  indisponible,
}: {
  quantite: number
  diminuer: () => void
  augmenter: () => void
  indisponible: boolean
}) {
  return (
    <div className="flex h-9 flex-none items-center gap-1 rounded-lg border border-ligne px-1">
      <button
        type="button"
        onClick={diminuer}
        aria-label="Retirer un article"
        className="grid size-7 place-items-center rounded-md hover:bg-carte"
      >
        <Minus className="size-4" />
      </button>
      <span className="min-w-5 text-center text-sm font-bold tabular-nums">{quantite}</span>
      <button
        type="button"
        onClick={augmenter}
        disabled={indisponible}
        aria-label="Ajouter un article"
        className="grid size-7 place-items-center rounded-md hover:bg-carte disabled:cursor-not-allowed disabled:text-muet"
      >
        <Plus className="size-4" />
      </button>
    </div>
  )
}
