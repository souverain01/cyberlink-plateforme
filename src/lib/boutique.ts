import { useEffect, useState } from 'react'
import { db } from './db'
import { supabase } from './enLigne'
import { produitsDemo } from './exemples'

/** Produit tel que le voit un visiteur de la boutique en ligne (ni prix d'achat, ni stock exact). */
export interface ProduitBoutique {
  id: number
  nom: string
  categorie: string
  prixVente: number
  image?: string
  description?: string
  disponible: boolean
}

const CACHE = 'boutique-cache'

function lireCache(): ProduitBoutique[] | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE) ?? 'null') as ProduitBoutique[] | null
  } catch {
    return null
  }
}

async function charger(): Promise<ProduitBoutique[]> {
  if (supabase && navigator.onLine) {
    const { data, error } = await supabase.rpc('boutique_publique')
    if (!error) {
      const liste = (data ?? []) as ProduitBoutique[]
      try {
        localStorage.setItem(CACHE, JSON.stringify(liste))
      } catch {
        // Trop de photos pour le cache : la boutique reste visible en ligne.
      }
      return liste
    }
  }
  const cache = lireCache()
  if (supabase && cache) return cache
  // Mode local (ou première visite hors ligne) : les produits enregistrés sur cet appareil.
  const produits = await db.produits.filter((p) => Boolean(p.enBoutique)).toArray()
  return produits.map((p) => ({
    id: p.id,
    nom: p.nom,
    categorie: p.categorie,
    prixVente: p.prixVente,
    image: p.image,
    description: p.description,
    disponible: p.stock > 0,
  }))
}

/** Produits publiés dans la boutique en ligne, triés par catégorie puis par nom. `null` = chargement. */
export function useBoutique(): ProduitBoutique[] | null {
  const [produits, setProduits] = useState<ProduitBoutique[] | null>(lireCache)
  useEffect(() => {
    let actif = true
    void charger()
      // Boutique encore vide : articles d'exemple, remplacés dès que de vrais produits sont publiés.
      .then((l) => (l.length ? l : produitsDemo()))
      .then((l) => {
        if (actif)
          setProduits(
            [...l].sort((a, b) => (a.categorie || '').localeCompare(b.categorie || '') || a.nom.localeCompare(b.nom)),
          )
      })
      .catch(() => actif && setProduits((p) => p ?? produitsDemo()))
    return () => {
      actif = false
    }
  }, [])
  return produits
}

/** Panier du visiteur, gardé sur son appareil. */
export type Panier = Record<number, number>
const PANIER = 'boutique-panier'

export function usePanier() {
  const [panier, setPanier] = useState<Panier>(() => {
    try {
      return JSON.parse(localStorage.getItem(PANIER) ?? '{}') as Panier
    } catch {
      return {}
    }
  })
  useEffect(() => localStorage.setItem(PANIER, JSON.stringify(panier)), [panier])
  const changer = (id: number, delta: number) =>
    setPanier((p) => {
      const n = Math.max(0, Math.min(99, (p[id] ?? 0) + delta))
      const copie = { ...p }
      if (n) copie[id] = n
      else delete copie[id]
      return copie
    })
  return { panier, changer, vider: () => setPanier({}) }
}
