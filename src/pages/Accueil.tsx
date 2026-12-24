import { useLiveQuery } from 'dexie-react-hooks'
import { db, type ContratMaintenance, type Intervention } from '../lib/db'
import { dateFr, fcfa, jour, moisCourant } from '../lib/format'
import { Badge, Carte, Kpi, Vide } from '../components/ui'
import { echeance } from '../lib/statuts'
import { useDroits } from '../lib/droits'
import { margeVente } from '../lib/ventes'

export default function Accueil() {
  const { peut } = useDroits()
  const couts =
    useLiveQuery(async () => new Map((await db.couts.toArray()).map((c) => [c.id, c.prixAchat])), []) ??
    new Map<number, number>()
  const produits = useLiveQuery(() => db.produits.toArray(), []) ?? []
  const ventes = useLiveQuery(() => db.ventes.toArray(), []) ?? []
  const employes = useLiveQuery(() => db.employes.toArray(), []) ?? []
  const m = moisCourant()
  const depenses = useLiveQuery(() => db.depenses.where('date').startsWith(m).toArray(), [m]) ?? []
  const paiements = useLiveQuery(() => db.paiements.where('mois').equals(m).toArray(), [m]) ?? []
  const aFaire = useLiveQuery(async () => {
    const t = jour()
    const interventions = (
      await db.interventions
        .filter((i) => !['Terminée', 'Annulée'].includes(i.statut) && (!i.date || i.date <= t))
        .toArray()
    ).sort((a, b) => (a.date || '9').localeCompare(b.date || '9'))
    const contrats = await db.contrats.filter((c) => c.actif && echeance(c.prochaineDate).aFaire).toArray()
    const clients = new Map((await db.clients.toArray()).map((c) => [c.id, c.nom]))
    return {
      interventions,
      contrats,
      clients,
      demandes: await db.demandes.filter((d) => !d.traitee).count(),
      avisNegatifs: await db.retours.filter((r) => !r.traite && r.note <= 2).count(),
      devisEnAttente: await db.devis.where('statut').equals('Envoyé').count(),
    }
  }, [])
  const presences = useLiveQuery(() => db.presences.where('date').equals(jour()).toArray(), []) ?? []

  const t = jour()
  const somme = (a: typeof ventes) => a.reduce((s, v) => s + v.total, 0)
  const duJour = ventes.filter((v) => v.date.startsWith(t))
  const duMois = ventes.filter((v) => v.date.startsWith(m))
  const benefice = duMois.reduce((s, v) => s + margeVente(v, couts), 0)
  const totalDepenses = depenses.reduce((s, d) => s + d.montant, 0)
  const totalSalaires = paiements.reduce((s, p) => s + p.montant, 0)
  const beneficeNet = benefice - totalDepenses - totalSalaires
  const stockBas = produits.filter((p) => p.stock <= p.seuil)
  const valeurStock = produits.reduce((s, p) => s + p.stock * (couts.get(p.id) ?? 0), 0)
  const presents = presences.filter((p) => p.etat !== 'A').length

  const jours = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - 6 + i)
    const k = jour(d)
    return {
      k,
      label: d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }),
      total: somme(ventes.filter((v) => v.date.startsWith(k))),
    }
  })
  const max = Math.max(1, ...jours.map((j) => j.total))

  // Ventes du jour par vendeur (compte connecté au moment de la vente).
  const parVendeur = Object.entries(
    duJour.reduce<Record<string, { nb: number; total: number }>>((acc, v) => {
      const nom = v.vendeurNom || 'Non renseigné'
      acc[nom] = { nb: (acc[nom]?.nb ?? 0) + 1, total: (acc[nom]?.total ?? 0) + v.total }
      return acc
    }, {}),
  ).sort((a, b) => b[1].total - a[1].total)

  return (
    <>
      <div className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
        <Kpi label="Ventes aujourd'hui" valeur={fcfa(somme(duJour))} detail={`${duJour.length} vente(s)`} />
        <Kpi
          label="Ventes du mois"
          valeur={fcfa(somme(duMois))}
          detail={peut('prixAchat') ? `Marge sur ventes ${fcfa(benefice)}` : `${duMois.length} vente(s)`}
        />
        {peut('depenses') && (
          <Kpi
            label="Dépenses du mois"
            valeur={fcfa(totalDepenses + totalSalaires)}
            detail={`dont salaires ${fcfa(totalSalaires)}`}
          />
        )}
        {peut('prixAchat') && peut('depenses') && (
          <Kpi
            label="Bénéfice net du mois"
            valeur={fcfa(beneficeNet)}
            alerte={beneficeNet < 0}
            detail={
              <a href="#gestion/depenses" className="text-marque underline">
                Saisir une dépense
              </a>
            }
          />
        )}
        <Kpi
          label="Produits en stock bas"
          valeur={String(stockBas.length)}
          alerte={stockBas.length > 0}
          detail={peut('prixAchat') ? `Valeur du stock ${fcfa(valeurStock)}` : `${produits.length} produit(s)`}
        />
        {peut('personnel') && (
          <Kpi
            label="Personnel présent"
            valeur={`${presents} / ${employes.length}`}
            detail={
              <a href="#gestion/presences" className="text-marque underline">
                Faire l'appel
              </a>
            }
          />
        )}
      </div>
      {aFaire && peut('clients') && <AFaire {...aFaire} />}
      {parVendeur.length > 0 && (
        <Carte titre="Ventes du jour par vendeur" className="mb-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {parVendeur.map(([nom, { nb, total }]) => (
              <div key={nom} className="flex items-center gap-3 rounded-xl bg-carte p-3">
                <span className="grid size-10 flex-none place-items-center rounded-full bg-marque font-bold text-white">
                  {nom.charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0">
                  <b className="block truncate">{nom}</b>
                  <small className="text-muet">
                    {nb} vente(s) · {fcfa(total)}
                  </small>
                </span>
              </div>
            ))}
          </div>
        </Carte>
      )}
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Carte titre="Ventes des 7 derniers jours">
          {jours.map((j) => (
            <div key={j.k} className="my-1.5 grid grid-cols-[70px_1fr_110px] items-center gap-2 text-sm">
              <span>{j.label}</span>
              <span
                className="block h-3.5 min-w-0.5 rounded bg-marque"
                style={{ width: `${(j.total / max) * 100}%` }}
              />
              <span className="text-right tabular-nums">{fcfa(j.total)}</span>
            </div>
          ))}
        </Carte>
        <Carte titre="À réapprovisionner">
          {stockBas.length ? (
            <ul>
              {stockBas.map((p) => (
                <li key={p.id} className="flex justify-between border-b border-ligne py-2">
                  <span>{p.nom}</span>
                  <span className="font-semibold text-danger">{p.stock} restant(s)</span>
                </li>
              ))}
            </ul>
          ) : (
            <Vide>Aucun produit en stock bas.</Vide>
          )}
        </Carte>
      </div>
      {produits.length === 0 && (
        <Vide>
          Pour commencer, ajoutez vos produits dans « Produits et stock », puis vos employés dans « Personnel ».
        </Vide>
      )}
    </>
  )
}

function AFaire({
  interventions,
  contrats,
  clients,
  demandes,
  avisNegatifs,
  devisEnAttente,
}: {
  interventions: Intervention[]
  contrats: ContratMaintenance[]
  clients: Map<number, string>
  demandes: number
  avisNegatifs: number
  devisEnAttente: number
}) {
  const t = jour()
  const alertes = [
    demandes > 0 && { lien: 'demandes', texte: `${demandes} nouvelle(s) demande(s) reçue(s) depuis le site` },
    avisNegatifs > 0 && { lien: 'retours', texte: `${avisNegatifs} avis client mécontent(s) à traiter` },
    devisEnAttente > 0 && { lien: 'devis', texte: `${devisEnAttente} devis envoyé(s) en attente de réponse` },
  ].filter((a): a is { lien: string; texte: string } => Boolean(a))
  if (!interventions.length && !contrats.length && !alertes.length) return null

  return (
    <Carte titre="À faire" className="mb-6">
      {alertes.map((a) => (
        <a
          key={a.lien}
          href={`#gestion/${a.lien}`}
          className="mb-2 block rounded-lg bg-marque-doux px-3 py-2 font-semibold text-marque"
        >
          {a.texte} ›
        </a>
      ))}
      <div className="grid gap-x-6 md:grid-cols-2">
        {interventions.length > 0 && (
          <div>
            <h3 className="mt-2 font-semibold">Interventions du jour, en retard ou à planifier</h3>
            <ul className="divide-y divide-ligne">
              {interventions.slice(0, 8).map((i) => (
                <li key={i.id}>
                  <a
                    href={`#gestion/interventions/${i.id}`}
                    className="flex min-h-11 items-center justify-between gap-2 py-1.5"
                  >
                    <span className="min-w-0">
                      <b className="block truncate">{i.titre}</b>
                      <small className="text-muet">{clients.get(i.clientId) ?? ''}</small>
                    </span>
                    <Badge ton={!i.date ? 'alerte' : i.date < t ? 'danger' : 'marque'}>
                      {!i.date
                        ? 'À planifier'
                        : i.date < t
                          ? `En retard (${dateFr(i.date)})`
                          : i.heure || "Aujourd'hui"}
                    </Badge>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        {contrats.length > 0 && (
          <div>
            <h3 className="mt-2 font-semibold">Rappels de maintenance</h3>
            <ul className="divide-y divide-ligne">
              {contrats.slice(0, 8).map((c) => {
                const e = echeance(c.prochaineDate)
                return (
                  <li key={c.id}>
                    <a href="#gestion/maintenance" className="flex min-h-11 items-center justify-between gap-2 py-1.5">
                      <span className="min-w-0">
                        <b className="block truncate">{c.equipement}</b>
                        <small className="text-muet">{clients.get(c.clientId) ?? ''}</small>
                      </span>
                      <Badge ton={e.ton}>{dateFr(c.prochaineDate)}</Badge>
                    </a>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
    </Carte>
  )
}
