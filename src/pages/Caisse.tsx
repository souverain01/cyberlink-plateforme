import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import {
  Banknote,
  CreditCard,
  Minus,
  Package,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
} from 'lucide-react'
import { db, numeroRecu, type LigneVente, type ModePaiement, type Produit, type Vente } from '../lib/db'
import { fcfa, jour, maintenant } from '../lib/format'
import { useDroits } from '../lib/droits'
import { annulerVente, enregistrerVente } from '../lib/ventes'
import { Bouton, Carte, Vide } from '../components/ui'
import { Recu } from '../components/Recu'
import { useConfirmation, useToast } from '../components/hooks'
import { inputCls } from '../lib/styles'

const PAIEMENTS: { mode: ModePaiement; icone: typeof Banknote }[] = [
  { mode: 'Espèces', icone: Banknote },
  { mode: 'Mobile money', icone: Smartphone },
  { mode: 'Crédit client', icone: CreditCard },
]

/** Couleur stable par catégorie, pour les produits sans photo. */
const TEINTES = [
  'from-teal-600 to-teal-900',
  'from-amber-500 to-orange-700',
  'from-indigo-500 to-indigo-900',
  'from-rose-500 to-rose-800',
  'from-emerald-500 to-emerald-800',
  'from-sky-500 to-sky-800',
]
const teinte = (texte: string) => TEINTES[[...texte].reduce((s, c) => s + c.charCodeAt(0), 0) % TEINTES.length]

/** Onglet Boutique : vendre, encaisser et imprimer le reçu. */
export default function Caisse() {
  const { profil, peut } = useDroits()
  const produits = useLiveQuery(() => db.produits.orderBy('nom').toArray(), []) ?? []
  const couts = useLiveQuery(async () => new Map((await db.couts.toArray()).map((c) => [c.id, c.prixAchat])), [])
  const ventesJour = useLiveQuery(() => db.ventes.where('date').startsWith(jour()).reverse().sortBy('date'), []) ?? []
  const [panier, setPanier] = useState<LigneVente[]>([])
  const [recherche, setRecherche] = useState('')
  const [categorie, setCategorie] = useState('Tout')
  const [paiement, setPaiement] = useState<ModePaiement>('Espèces')
  const [remise, setRemise] = useState('')
  const [recu, setRecu] = useState('')
  const [client, setClient] = useState('')
  const [ticket, setTicket] = useState<{ vente: Vente; nouvelle: boolean } | null>(null)
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()

  const sousTotal = panier.reduce((s, l) => s + l.prixVente * l.quantite, 0)
  const valeurRemise = peut('remise') ? Math.min(Math.max(0, Number(remise) || 0), sousTotal) : 0
  const total = sousTotal - valeurRemise
  const montantRecu = paiement === 'Espèces' ? Number(recu) || 0 : 0
  const nbArticles = panier.reduce((s, l) => s + l.quantite, 0)

  const categories = ['Tout', ...new Set(produits.map((p) => p.categorie).filter(Boolean))]
  const q = recherche.toLowerCase()
  const visibles = produits.filter(
    (p) => (categorie === 'Tout' || p.categorie === categorie) && p.nom.toLowerCase().includes(q),
  )
  // Un vendeur ne voit que ses propres ventes.
  const mesVentes = peut('rapports') ? ventesJour : ventesJour.filter((v) => v.vendeurEmail === profil.email)
  const totalJour = mesVentes.reduce((s, v) => s + v.total, 0)

  function ajouter(p: Produit) {
    setPanier((c) =>
      c.some((l) => l.produitId === p.id)
        ? c.map((l) => (l.produitId === p.id ? { ...l, quantite: l.quantite + 1 } : l))
        : [...c, { produitId: p.id, nom: p.nom, prixVente: p.prixVente, quantite: 1 }],
    )
  }

  function changerQuantite(id: number, delta: number) {
    setPanier((c) =>
      c.map((l) => (l.produitId === id ? { ...l, quantite: l.quantite + delta } : l)).filter((l) => l.quantite > 0),
    )
  }

  async function encaisser() {
    const vente = await enregistrerVente({
      date: maintenant(),
      lignes: panier.map((l) => (peut('prixAchat') ? { ...l, prixAchat: couts?.get(l.produitId) ?? 0 } : l)),
      total,
      ...(valeurRemise ? { remise: valeurRemise } : {}),
      ...(profil.email ? { vendeurEmail: profil.email } : {}),
      vendeurNom: profil.nom,
      paiement,
      ...(montantRecu ? { montantRecu } : {}),
      ...(client.trim() ? { client: client.trim() } : {}),
    })
    setPanier([])
    setRemise('')
    setRecu('')
    setClient('')
    setTicket({ vente, nouvelle: true })
  }

  function valider() {
    if (paiement === 'Espèces' && montantRecu && montantRecu < total) {
      afficher('Le montant reçu est inférieur au total')
      return
    }
    const manque = panier.find((l) => l.quantite > (produits.find((p) => p.id === l.produitId)?.stock ?? 0))
    if (manque) demander(`Le stock de « ${manque.nom} » est insuffisant. Encaisser quand même ?`, encaisser)
    else void encaisser()
  }

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        {/* Catalogue */}
        <div>
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muet" />
            <input
              className={`${inputCls} pl-10`}
              placeholder="Rechercher un produit"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
            />
          </div>
          {categories.length > 2 && (
            <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
              {categories.map((c) => (
                <button
                  key={c}
                  onClick={() => setCategorie(c)}
                  className={`relative min-h-10 flex-none cursor-pointer rounded-full px-4 text-sm font-semibold ${c === categorie ? 'text-white' : 'bg-carte text-muet'}`}
                >
                  {c === categorie && (
                    <motion.span layoutId="categorie-boutique" className="absolute inset-0 rounded-full bg-marque" />
                  )}
                  <span className="relative">{c}</span>
                </button>
              ))}
            </div>
          )}
          <motion.div layout className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {visibles.map((p) => {
              const dansPanier = panier.find((l) => l.produitId === p.id)?.quantite
              return (
                <motion.button
                  layout
                  key={p.id}
                  disabled={p.stock <= 0}
                  onClick={() => ajouter(p)}
                  whileTap={{ scale: 0.94 }}
                  whileHover={{ y: -3 }}
                  className={`relative cursor-pointer overflow-hidden rounded-2xl border bg-fond text-left shadow-sm transition-shadow hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-45 ${dansPanier ? 'border-marque ring-2 ring-marque/30' : 'border-ligne'}`}
                >
                  <div className="aspect-[4/3] overflow-hidden">
                    {p.image ? (
                      <img src={p.image} alt="" className="size-full object-cover" />
                    ) : (
                      <div
                        className={`grid size-full place-items-center bg-gradient-to-br ${teinte(p.categorie || p.nom)} font-titre text-3xl text-white/90`}
                      >
                        {p.nom.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <b className="line-clamp-2 leading-tight">{p.nom}</b>
                    <div className="mt-1 font-bold text-marque tabular-nums">{fcfa(p.prixVente)}</div>
                    <small className={p.stock <= p.seuil ? 'font-semibold text-danger' : 'text-muet'}>
                      {p.stock <= 0 ? 'Rupture' : `Stock : ${p.stock}`}
                    </small>
                  </div>
                  <AnimatePresence>
                    {dansPanier && (
                      <motion.span
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0 }}
                        key={dansPanier}
                        className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-accent font-bold text-nuit shadow-lg"
                      >
                        {dansPanier}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>
              )
            })}
          </motion.div>
          {produits.length === 0 && (
            <Vide>
              Aucun produit.{' '}
              {peut('produits')
                ? 'Ajoutez-en dans « Produits et stock ».'
                : "Demandez à l'administrateur d'en ajouter."}
            </Vide>
          )}
          {produits.length > 0 && !visibles.length && <Vide>Aucun produit trouvé.</Vide>}
        </div>

        {/* Panier */}
        <div id="panier" className="lg:sticky lg:top-4 lg:self-start">
          <Carte>
            <h2 className="mb-3 flex items-center gap-2 font-titre text-xl">
              <ShoppingCart className="size-5 text-marque" /> Vente en cours
              {nbArticles > 0 && <span className="text-sm font-normal text-muet">({nbArticles} article(s))</span>}
            </h2>
            {panier.length ? (
              <ul className="divide-y divide-ligne">
                <AnimatePresence initial={false}>
                  {panier.map((l) => (
                    <motion.li
                      key={l.produitId}
                      layout
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20, height: 0 }}
                      className="flex items-center gap-2 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">{l.nom}</div>
                        <small className="text-muet">{fcfa(l.prixVente)} l'unité</small>
                      </div>
                      <div className="flex items-center rounded-full bg-carte">
                        <button
                          aria-label={`Retirer un ${l.nom}`}
                          className="grid size-9 cursor-pointer place-items-center"
                          onClick={() => changerQuantite(l.produitId, -1)}
                        >
                          {l.quantite === 1 ? <Trash2 className="size-4 text-danger" /> : <Minus className="size-4" />}
                        </button>
                        <span className="w-6 text-center font-bold tabular-nums">{l.quantite}</span>
                        <button
                          aria-label={`Ajouter un ${l.nom}`}
                          className="grid size-9 cursor-pointer place-items-center"
                          onClick={() => changerQuantite(l.produitId, 1)}
                        >
                          <Plus className="size-4" />
                        </button>
                      </div>
                      <div className="w-24 text-right font-semibold tabular-nums">{fcfa(l.prixVente * l.quantite)}</div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            ) : (
              <div className="grid place-items-center py-8 text-center text-muet">
                <Package className="mb-2 size-10 opacity-40" />
                Touchez un produit pour l'ajouter.
              </div>
            )}

            {panier.length > 0 && (
              <>
                <input
                  className={`${inputCls} mt-3`}
                  placeholder="Client : nom ou téléphone (facultatif)"
                  value={client}
                  onChange={(e) => setClient(e.target.value)}
                />
                {peut('remise') && (
                  <label className="mt-2 flex items-center gap-2 text-sm text-muet">
                    Remise (F)
                    <input
                      type="number"
                      min={0}
                      className={`${inputCls} flex-1`}
                      value={remise}
                      onChange={(e) => setRemise(e.target.value)}
                    />
                  </label>
                )}
                <div className="mt-3 grid grid-cols-3 gap-1.5">
                  {PAIEMENTS.map(({ mode, icone: Icone }) => (
                    <button
                      key={mode}
                      onClick={() => setPaiement(mode)}
                      className={`flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-xl border text-xs font-semibold transition ${paiement === mode ? 'border-marque bg-marque-doux text-marque' : 'border-ligne text-muet'}`}
                    >
                      <Icone className="mb-0.5 size-5" />
                      {mode}
                    </button>
                  ))}
                </div>
                {paiement === 'Espèces' && (
                  <label className="mt-2 flex items-center gap-2 text-sm text-muet">
                    Montant reçu
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      className={`${inputCls} flex-1`}
                      value={recu}
                      onChange={(e) => setRecu(e.target.value)}
                    />
                  </label>
                )}
              </>
            )}

            <div className="mt-4 rounded-2xl bg-gradient-to-br from-marque to-nuit p-4 text-white">
              {valeurRemise > 0 && (
                <div className="flex justify-between text-sm text-white/75">
                  <span>Sous-total {fcfa(sousTotal)}</span>
                  <span>Remise -{fcfa(valeurRemise)}</span>
                </div>
              )}
              <div className="flex items-end justify-between">
                <span className="text-sm text-white/75">Total à payer</span>
                <motion.span
                  key={total}
                  initial={{ scale: 1.15 }}
                  animate={{ scale: 1 }}
                  className="font-titre text-3xl tabular-nums"
                >
                  {fcfa(total)}
                </motion.span>
              </div>
              {montantRecu > 0 && (
                <div className="mt-1 flex justify-between font-semibold text-accent">
                  <span>Monnaie à rendre</span>
                  <span className="tabular-nums">{fcfa(Math.max(0, montantRecu - total))}</span>
                </div>
              )}
            </div>
            <div className="mt-3 flex gap-2">
              <Bouton variante="doux" disabled={!panier.length} onClick={() => setPanier([])}>
                Vider
              </Bouton>
              <Bouton
                className="flex flex-1 items-center justify-center gap-2"
                disabled={!panier.length}
                onClick={valider}
              >
                <Receipt className="size-5" /> Encaisser
              </Bouton>
            </div>
          </Carte>
        </div>
      </div>

      {/* Bouton panier flottant sur téléphone */}
      <AnimatePresence>
        {panier.length > 0 && (
          <motion.a
            href="#panier"
            onClick={(e) => {
              e.preventDefault()
              document.getElementById('panier')?.scrollIntoView({ behavior: 'smooth' })
            }}
            initial={{ y: 80 }}
            animate={{ y: 0 }}
            exit={{ y: 80 }}
            className="fixed inset-x-4 bottom-[96px] z-30 md:bottom-5 flex min-h-14 items-center justify-between rounded-2xl bg-marque px-5 font-bold text-white shadow-2xl lg:hidden"
          >
            <span className="flex items-center gap-2">
              <ShoppingCart className="size-5" /> {nbArticles} article(s)
            </span>
            <span className="tabular-nums">{fcfa(total)}</span>
          </motion.a>
        )}
      </AnimatePresence>

      <Carte titre={peut('rapports') ? "Ventes d'aujourd'hui" : "Mes ventes d'aujourd'hui"} className="mt-6">
        <p className="mb-2 text-sm text-muet">
          {mesVentes.length} vente(s) · {fcfa(totalJour)}
        </p>
        {mesVentes.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muet">
                  <th>Heure</th>
                  <th>Reçu</th>
                  <th>Articles</th>
                  <th>Vendeur</th>
                  <th>Paiement</th>
                  <th className="text-right">Total</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {mesVentes.map((v) => (
                  <tr key={v.id} className="border-t border-ligne">
                    <td className="py-2">{v.date.slice(11, 16)}</td>
                    <td className="whitespace-nowrap">{numeroRecu(v)}</td>
                    <td>{v.lignes.map((l) => `${l.quantite} × ${l.nom}`).join(', ')}</td>
                    <td>{v.vendeurNom ?? '—'}</td>
                    <td>{v.paiement}</td>
                    <td className="whitespace-nowrap text-right tabular-nums">
                      {fcfa(v.total)}
                      {!!v.remise && <small className="block text-muet">remise {fcfa(v.remise)}</small>}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <Bouton variante="doux" onClick={() => setTicket({ vente: v, nouvelle: false })}>
                        Reçu
                      </Bouton>
                      {peut('annuler') && (
                        <Bouton
                          variante="danger"
                          onClick={() =>
                            demander('Annuler cette vente ? Les produits seront remis en stock.', async () => {
                              await annulerVente(v)
                              afficher('Vente annulée')
                            })
                          }
                        >
                          Annuler
                        </Bouton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Vide>Aucune vente pour l'instant.</Vide>
        )}
      </Carte>

      {ticket && (
        <Recu
          vente={ticket.vente}
          fermer={() => setTicket(null)}
          nouvelleVente={ticket.nouvelle ? () => setTicket(null) : undefined}
        />
      )}
      {dialogue}
      {toast}
    </>
  )
}
