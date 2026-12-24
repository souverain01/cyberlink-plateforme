import { useEffect, useState } from 'react'
import {
  INFOS_VITRINE_DEFAUT,
  db,
  nouvelId,
  type Demande,
  type InfosVitrine,
  type Realisation,
  type Retour,
} from './db'
import { maintenant } from './format'
import { ENTREPRISE } from './entreprise'
import { TABLE_EN_LIGNE, serveurAbsent, supabase } from './enLigne'

export interface DonneesVitrine {
  infos: InfosVitrine
  realisations: Realisation[]
  /** Avis clients publiés comme témoignages. */
  temoignages: Retour[]
}

const CACHE = 'vitrine-cache'

function lireCache(): DonneesVitrine | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE) ?? 'null') as DonneesVitrine | null
  } catch {
    return null
  }
}

function ecrireCache(d: DonneesVitrine) {
  try {
    localStorage.setItem(CACHE, JSON.stringify(d))
  } catch {
    // Trop de photos pour le cache : la vitrine reste visible en ligne.
  }
}

/** Champs laissés vides dans « Site internet » : on reprend les coordonnées imprimées sur les factures. */
function avecCoordonnees(i: InfosVitrine): InfosVitrine {
  return {
    ...i,
    telephone: i.telephone || ENTREPRISE.telephones[0],
    whatsapp: i.whatsapp || ENTREPRISE.whatsapp,
    email: i.email || ENTREPRISE.email,
    adresse: i.adresse || ENTREPRISE.siege,
  }
}

/** Contenu publié depuis la base en ligne (visible par tous les visiteurs). */
async function depuisEnLigne(): Promise<DonneesVitrine> {
  const { data, error } = await supabase!
    .from(TABLE_EN_LIGNE)
    .select('tbl, donnees')
    .in('tbl', ['vitrine', 'realisations', 'retours'])
    .eq('supprime', false)
  if (error) throw new Error(error.message)
  const lignes = (data ?? []) as { tbl: string; donnees: unknown }[]
  const infos = lignes.find((l) => l.tbl === 'vitrine')?.donnees as InfosVitrine | undefined
  return {
    infos: avecCoordonnees({ ...INFOS_VITRINE_DEFAUT, ...infos }),
    realisations: lignes.filter((l) => l.tbl === 'realisations').map((l) => l.donnees as Realisation),
    temoignages: lignes.filter((l) => l.tbl === 'retours').map((l) => l.donnees as Retour),
  }
}

/** Contenu enregistré sur cet appareil (appareil du gérant, ou mode local). */
async function depuisAppareil(): Promise<DonneesVitrine> {
  return {
    infos: avecCoordonnees({ ...INFOS_VITRINE_DEFAUT, ...(await db.vitrine.get('site')) }),
    realisations: await db.realisations.toArray(),
    temoignages: await db.retours.toArray(),
  }
}

/**
 * Données de la vitrine : en ligne si possible, sinon la dernière version vue,
 * sinon ce qui est enregistré sur l'appareil.
 */
export function useDonneesVitrine(): DonneesVitrine | null {
  const [donnees, setDonnees] = useState<DonneesVitrine | null>(lireCache)
  useEffect(() => {
    let actif = true
    const charger = async () => {
      let d: DonneesVitrine | null = null
      if (supabase && navigator.onLine) {
        try {
          d = await depuisEnLigne()
          ecrireCache(d)
        } catch {
          d = null
        }
      }
      if (!d) {
        const local = await depuisAppareil()
        d = local.realisations.length || !lireCache() ? local : lireCache()
      }
      if (actif && d) {
        setDonnees({
          infos: d.infos,
          realisations: d.realisations
            .filter((r) => r.publie)
            .sort((a, b) => Number(b.enAvant) - Number(a.enAvant) || b.date.localeCompare(a.date)),
          temoignages: (d.temoignages ?? [])
            .filter((r) => r.publie)
            .sort((a, b) => b.date.localeCompare(a.date))
            .slice(0, 9),
        })
      }
    }
    void charger()
    return () => {
      actif = false
    }
  }, [])
  return donnees
}

/**
 * Envoie une demande de devis ou un avis depuis le site.
 * Renvoie false si l'envoi a échoué (pas d'Internet par exemple).
 */
export async function envoyerDemande(d: Omit<Demande, 'id' | 'date' | 'traitee'>): Promise<boolean> {
  const demande: Demande = { ...d, id: nouvelId(), date: maintenant(), traitee: false }
  if (!supabase) {
    // Site public sans serveur : la demande ne doit pas faire croire qu'elle est partie.
    if (serveurAbsent) return false
    await db.demandes.add(demande)
    return true
  }
  const { error } = await supabase
    .from(TABLE_EN_LIGNE)
    .insert({ tbl: 'demandes', cle: JSON.stringify(demande.id), donnees: demande, supprime: false })
  return !error
}
