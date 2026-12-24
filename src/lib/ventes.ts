import { db, sansEnvoi, type Vente } from './db'

/**
 * Coût d'achat d'une vente : celui noté au moment de la vente si on le connaît,
 * sinon le prix d'achat actuel du produit (ventes faites par un vendeur sans ce droit).
 */
export function coutVente(v: Vente, couts: Map<number, number>): number {
  return v.lignes.reduce((s, l) => s + l.quantite * (l.prixAchat ?? couts.get(l.produitId) ?? 0), 0)
}

export const margeVente = (v: Vente, couts: Map<number, number>) => v.total - coutVente(v, couts)

/** Enregistre une vente et retire les quantités du stock. Renvoie la vente avec son identifiant. */
export async function enregistrerVente(vente: Omit<Vente, 'id'>): Promise<Vente> {
  return db.transaction('rw', db.ventes, db.produits, async () => {
    // Le stock en ligne est déduit par la base elle-même à la réception de la vente :
    // on ne renvoie pas la fiche produit, sinon deux téléphones s'écraseraient le stock.
    sansEnvoi(['produits'])
    const id = await db.ventes.add(vente as Vente)
    for (const l of vente.lignes)
      await db.produits
        .where('id')
        .equals(l.produitId)
        .modify((p) => {
          p.stock -= l.quantite
        })
    return { ...vente, id } as Vente
  })
}

/** Annule une vente et remet les produits en stock. */
export async function annulerVente(v: Vente) {
  await db.transaction('rw', db.ventes, db.produits, async () => {
    sansEnvoi(['produits'])
    await db.ventes.delete(v.id)
    for (const l of v.lignes)
      await db.produits
        .where('id')
        .equals(l.produitId)
        .modify((p) => {
          p.stock += l.quantite
        })
  })
}
