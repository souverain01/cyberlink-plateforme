import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { ClipboardList, FileCheck2, FileText, Receipt, ShoppingCart, Truck, type LucideIcon } from 'lucide-react'
import { TYPES_PIECE, db, totalDevis, typePiece, type TypePiece } from '../lib/db'
import { dateFr, fcfa } from '../lib/format'
import { etatFacture, tonDevis } from '../lib/statuts'
import { useDroits, type Droit } from '../lib/droits'
import { Badge, Carte, Vide } from '../components/ui'
import { aller } from '../components/navigation'

type Choix = {
  titre: string
  texte: string
  icone: LucideIcon
  couleur: string
  droit: Droit[]
  ouvrir: () => void
}

const piece = (t: TypePiece) => () => aller('devis', `nouveau-${t}`)

const CHOIX: Choix[] = [
  {
    titre: 'Facture définitive',
    texte: 'Numéro légal FAC-…, verrouillée à l’émission, suivi des paiements.',
    icone: FileCheck2,
    couleur: 'from-emerald-500 to-teal-600',
    droit: ['factures'],
    ouvrir: () => aller('factures', 'nouvelle'),
  },
  {
    titre: 'Facture proforma',
    texte: 'Offre chiffrée avec « Bon pour accord », à transformer en facture.',
    icone: FileText,
    couleur: 'from-marque to-sky-500',
    droit: ['clients', 'factures'],
    ouvrir: piece('proforma'),
  },
  {
    titre: 'Devis',
    texte: 'Estimation de travaux ou d’installation, valable 30 jours.',
    icone: ClipboardList,
    couleur: 'from-violet-500 to-fuchsia-500',
    droit: ['clients', 'factures'],
    ouvrir: piece('devis'),
  },
  {
    titre: 'Bon de commande',
    texte: 'Commande confirmée par le client, avant livraison et facture.',
    icone: ShoppingCart,
    couleur: 'from-amber-500 to-orange-500',
    droit: ['clients', 'factures'],
    ouvrir: piece('bon-commande'),
  },
  {
    titre: 'Bon de livraison',
    texte: 'Articles et quantités remis, signé par le client à la réception.',
    icone: Truck,
    couleur: 'from-cyan-500 to-blue-600',
    droit: ['clients', 'factures'],
    ouvrir: piece('bon-livraison'),
  },
  {
    titre: 'Reçu de vente',
    texte: 'Vente au comptoir : ticket de caisse imprimé ou envoyé par WhatsApp.',
    icone: Receipt,
    couleur: 'from-rose-500 to-red-500',
    droit: ['vendre'],
    ouvrir: () => aller('caisse'),
  },
]

/** Point d'entrée : choisir le document à émettre, puis retrouver les derniers émis. */
export default function Emettre() {
  const { peut } = useDroits()
  const choix = CHOIX.filter((c) => c.droit.some(peut))
  const derniers = useLiveQuery(async () => {
    const clients = await db.clients.toArray()
    const nom = (id: number) => clients.find((c) => c.id === id)?.nom ?? 'Client supprimé'
    const pieces = (await db.devis.toArray()).map((d) => {
      const T = TYPES_PIECE[typePiece(d)]
      return {
        cle: `d${d.id}`,
        lien: `#gestion/devis/${d.id}`,
        numero: d.numero,
        type: T.court,
        client: nom(d.clientId),
        date: d.date,
        montant: T.prix ? fcfa(totalDevis(d)) : `${d.lignes.length} ligne(s)`,
        etat: { texte: d.statut, ton: tonDevis(d.statut) },
      }
    })
    const factures = peut('factures')
      ? (await db.factures.toArray()).map((f) => ({
          cle: `f${f.id}`,
          lien: `#gestion/factures/${f.id}`,
          numero: f.numero || 'Brouillon',
          type: 'Facture',
          client: nom(f.clientId),
          date: f.date,
          montant: fcfa(totalDevis(f)),
          etat: etatFacture(f),
        }))
      : []
    return [...factures, ...pieces]
      .sort((a, b) => b.date.localeCompare(a.date) || b.cle.localeCompare(a.cle))
      .slice(0, 12)
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-titre text-2xl font-bold md:text-3xl">Émettre un document</h1>
        <p className="mt-1 text-muet">
          Tous les documents sortent avec l’en-tête et le pied de page officiels de l’entreprise.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {choix.map((c, i) => (
          <motion.button
            key={c.titre}
            type="button"
            onClick={c.ouvrir}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.98 }}
            className="group flex cursor-pointer items-start gap-4 rounded-2xl border border-ligne bg-fond p-4 text-left shadow-sm transition-shadow hover:shadow-lg"
          >
            <span
              className={`grid size-12 flex-none place-items-center rounded-xl bg-gradient-to-br ${c.couleur} text-white shadow-md`}
            >
              <c.icone className="size-6" />
            </span>
            <span className="min-w-0">
              <span className="block font-titre text-lg font-bold group-hover:text-marque">{c.titre}</span>
              <span className="mt-0.5 block text-sm text-muet">{c.texte}</span>
            </span>
          </motion.button>
        ))}
      </div>

      <Carte titre="Derniers documents">
        {derniers?.length ? (
          <ul className="divide-y divide-ligne">
            {derniers.map((d) => (
              <li key={d.cle}>
                <a
                  href={d.lien}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-carte"
                >
                  <span className="min-w-0">
                    <b>{d.numero}</b> · {d.client}
                    <small className="block truncate text-muet">
                      {d.type} · {dateFr(d.date)}
                    </small>
                  </span>
                  <span className="flex-none text-right">
                    <span className="block tabular-nums">{d.montant}</span>
                    <Badge ton={d.etat.ton}>{d.etat.texte}</Badge>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <Vide>Aucun document pour le moment : choisissez un type ci-dessus.</Vide>
        )}
      </Carte>
    </div>
  )
}
