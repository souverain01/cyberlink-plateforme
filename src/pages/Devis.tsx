import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  INFOS_VITRINE_DEFAUT,
  STATUTS_DEVIS,
  TYPES_PIECE,
  db,
  typePiece,
  totalDevis,
  type Client,
  type Devis as TDevis,
  type Facture,
  type LigneDevis,
  type TypePiece,
} from '../lib/db'
import { dateFr, decaler, fcfa, jour, lienWhatsapp } from '../lib/format'
import { tonDevis } from '../lib/statuts'
import { prochainNumero } from '../lib/devis'
import { Badge, Bouton, Carte, Champ, Vide } from '../components/ui'
import {
  ArreteEtSignature,
  DestinataireDocument,
  PageDocument,
  TableauArticles,
  TitreDocument,
} from '../components/Document'
import { ChoixClient } from '../components/ChoixClient'
import { useConfirmation, useToast } from '../components/hooks'
import { aller, paramHash } from '../components/navigation'
import { inputCls } from '../lib/styles'
import { useDroits } from '../lib/droits'
import { choisirTechnicien } from '../lib/affectation'

type Brouillon = Omit<TDevis, 'id' | 'numero' | 'clientId'> & { id?: number; numero?: string; clientId: number | '' }

const LIGNE_VIDE: LigneDevis = { designation: '', quantite: 1, prixUnitaire: 0 }

const TYPES = Object.keys(TYPES_PIECE) as TypePiece[]
const estType = (t: string): t is TypePiece => t in TYPES_PIECE

function nouveauBrouillon(clientId: number | '', type: TypePiece = 'proforma'): Brouillon {
  return {
    type,
    clientId,
    date: jour(),
    validite: decaler(jour(), { jours: 30 }),
    objet: '',
    lignes: [{ ...LIGNE_VIDE }],
    remise: 0,
    statut: 'Brouillon',
    note: '',
  }
}

export default function Devis() {
  const devis = useLiveQuery(() => db.devis.orderBy('date').reverse().toArray(), [])
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? []
  const [filtre, setFiltre] = useState<string>('Tous')
  const [filtreType, setFiltreType] = useState<TypePiece | 'tous'>('tous')
  const param = paramHash()

  if (!devis) return null
  const nomClient = (id: number) => clients.find((c) => c.id === id)?.nom ?? 'Client supprimé'
  const visibles = devis.filter(
    (d) => (filtre === 'Tous' || d.statut === filtre) && (filtreType === 'tous' || typePiece(d) === filtreType),
  )
  const enAttente = devis
    .filter((d) => d.statut === 'Envoyé' && TYPES_PIECE[typePiece(d)].prix)
    .reduce((s, d) => s + totalDevis(d), 0)

  // Adresse : « 42 » (pièce existante), « client-7 », « nouveau-devis », « nouveau-bon-livraison-client-7 ».
  const existant = devis.find((d) => d.id === Number(param))
  const [, typeDemande = '', clientDemande = ''] = /^nouveau-(.+?)(?:-client-(\d+))?$/.exec(param) ?? []
  const idClient = param.startsWith('client-') ? Number(param.slice(7)) : clientDemande ? Number(clientDemande) : ''
  const initial: Brouillon = existant ?? nouveauBrouillon(idClient, estType(typeDemande) ? typeDemande : 'proforma')

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <Carte titre="Proformas, devis et bons">
        <p className="mb-3 text-sm text-muet">En attente de réponse : {fcfa(enAttente)}</p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {(['tous', ...TYPES] as const).map((t) => (
            <button
              key={t}
              onClick={() => setFiltreType(t)}
              className={`min-h-9 cursor-pointer rounded-full border px-3 text-sm font-semibold ${t === filtreType ? 'border-nuit bg-nuit text-white' : 'border-ligne text-muet'}`}
            >
              {t === 'tous' ? 'Tous les types' : TYPES_PIECE[t].pluriel}
            </button>
          ))}
        </div>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {['Tous', ...STATUTS_DEVIS].map((s) => (
            <button
              key={s}
              onClick={() => setFiltre(s)}
              className={`min-h-9 cursor-pointer rounded-full border px-3 text-sm font-semibold ${s === filtre ? 'border-marque bg-marque text-white' : 'border-ligne text-muet'}`}
            >
              {s}
            </button>
          ))}
        </div>
        {visibles.length ? (
          <ul className="divide-y divide-ligne">
            {visibles.map((d) => (
              <li key={d.id}>
                <a
                  href={`#gestion/devis/${d.id}`}
                  className={`flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-2 ${d.id === existant?.id ? 'bg-marque-doux' : 'hover:bg-carte'}`}
                >
                  <span className="min-w-0">
                    <b>{d.numero}</b> · {nomClient(d.clientId)}
                    <small className="block truncate text-muet">
                      {TYPES_PIECE[typePiece(d)].court} · {dateFr(d.date)} · {d.objet || 'Sans objet'}
                    </small>
                  </span>
                  <span className="flex-none text-right">
                    <span className="block tabular-nums">{fcfa(totalDevis(d))}</span>
                    <Badge ton={tonDevis(d.statut)}>{d.statut}</Badge>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <Vide>Aucun document.</Vide>
        )}
      </Carte>
      <EditeurDevis key={existant ? `fiche-${existant.id}` : `nouveau-${param}`} initial={initial} clients={clients} />
    </div>
  )
}

function EditeurDevis({ initial, clients }: { initial: Brouillon; clients: Client[] }) {
  const [d, setD] = useState<Brouillon>(initial)
  const [apercu, setApercu] = useState(false)
  const produits = useLiveQuery(() => db.produits.orderBy('nom').toArray(), []) ?? []
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()
  const { peut } = useDroits()
  const client = clients.find((c) => c.id === d.clientId)
  const total = totalDevis(d)
  const type = typePiece(d)
  const T = TYPES_PIECE[type]
  const changerLigne = (i: number, l: Partial<LigneDevis>) =>
    setD({ ...d, lignes: d.lignes.map((x, j) => (j === i ? { ...x, ...l } : x)) })

  async function enregistrer(maj: Partial<Brouillon> = {}): Promise<TDevis | undefined> {
    const v = { ...d, ...maj }
    if (!v.clientId) {
      afficher('Choisissez un client')
      return
    }
    const donnees = {
      ...v,
      clientId: v.clientId,
      type: typePiece(v),
      numero: v.numero || (await prochainNumero(typePiece(v))),
      lignes: v.lignes.filter((l) => l.designation.trim()),
    }
    const id = donnees.id ?? (await db.devis.add(donnees as TDevis))
    if (donnees.id) await db.devis.put(donnees as TDevis)
    const final = { ...donnees, id } as TDevis
    setD(final)
    afficher(`${TYPES_PIECE[typePiece(v)].titre} enregistré${['proforma'].includes(typePiece(v)) ? 'e' : ''}`)
    if (!v.id) aller('devis', id)
    return final
  }

  async function envoyerWhatsapp() {
    const v = await enregistrer(d.statut === 'Brouillon' ? { statut: 'Envoyé' } : {})
    if (!v || !client) return
    const infos = { ...INFOS_VITRINE_DEFAUT, ...(await db.vitrine.get('site')) }
    const texte = [
      `Bonjour ${client.nom},`,
      `Voici notre ${T.titre.toLowerCase()} ${v.numero}${v.objet ? ` : ${v.objet}` : ''}.`,
      '',
      ...v.lignes.map((l) =>
        T.prix
          ? `• ${l.designation} — ${l.quantite} × ${fcfa(l.prixUnitaire)} = ${fcfa(l.quantite * l.prixUnitaire)}`
          : `• ${l.designation} — quantité : ${l.quantite}`,
      ),
      ...(T.prix && v.remise ? [`Remise : -${fcfa(v.remise)}`] : []),
      ...(T.prix ? [`*Total : ${fcfa(totalDevis(v))}*`] : []),
      ...(T.validite ? [`Valable jusqu'au ${dateFr(v.validite)}.`] : []),
      '',
      infos.nom,
    ].join('\n')
    open(lienWhatsapp(client.telephone, texte), '_blank')
  }

  /** Proforma acceptée : la facture définitive reprend client, objet, lignes et remise (en brouillon). */
  async function facturer() {
    const v = await enregistrer({ statut: 'Accepté' })
    if (!v) return
    const existante = await db.factures.filter((x) => x.devisId === v.id && x.statut !== 'Annulée').first()
    if (existante) return aller('factures', existante.id)
    const id = await db.factures.add({
      numero: '',
      clientId: v.clientId,
      date: jour(),
      echeance: decaler(jour(), { jours: 30 }),
      objet: v.objet,
      lignes: v.lignes,
      remise: v.remise,
      note: v.note,
      statut: 'Brouillon',
      paiements: [],
      devisId: v.id,
    } as Omit<Facture, 'id'> as Facture)
    aller('factures', id)
  }

  /** Crée une nouvelle pièce d'un autre type (ex. bon de livraison) avec le même client, objet et lignes. */
  async function convertir(cible: TypePiece) {
    const v = await enregistrer()
    if (!v) return
    const { id: _id, numero: _n, ...reste } = v
    void _id
    void _n
    const id = await db.devis.add({
      ...reste,
      type: cible,
      numero: await prochainNumero(cible),
      date: jour(),
      validite: decaler(jour(), { jours: 30 }),
      statut: 'Brouillon',
    } as TDevis)
    aller('devis', id)
  }

  /** Devis accepté : l'intervention est créée et confiée au technicien le moins chargé. */
  async function planifier() {
    const v = await enregistrer({ statut: 'Accepté' })
    if (!v) return
    const existante = await db.interventions.filter((i) => i.devisId === v.id && i.statut !== 'Annulée').first()
    if (existante) return aller('interventions', existante.id)
    const tech = choisirTechnicien(await db.employes.toArray(), await db.interventions.toArray())
    const id = await db.interventions.add({
      clientId: v.clientId,
      titre: v.objet || `Devis ${v.numero}`,
      type: 'Installation',
      date: '',
      heure: '',
      technicienIds: tech ? [tech.id] : [],
      // Devis validé : le travail est lancé tout de suite.
      statut: 'En cours',
      adresse: client?.adresse ?? '',
      rapport: '',
      devisId: v.id,
    })
    aller('interventions', id)
  }

  return (
    <div>
      <Carte titre={d.numero ? `${T.court} ${d.numero}` : `Nouveau document : ${T.titre.toLowerCase()}`}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void enregistrer()
          }}
        >
          <Champ label="Type de document">
            <select
              className={inputCls}
              value={type}
              disabled={Boolean(d.numero)}
              title={
                d.numero
                  ? 'Le type ne change plus une fois numéroté : utilisez « Créer à partir de ce document »'
                  : undefined
              }
              onChange={(e) => setD({ ...d, type: e.target.value as TypePiece })}
            >
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPES_PIECE[t].titre}
                </option>
              ))}
            </select>
          </Champ>
          <Champ label="Client">
            <ChoixClient valeur={d.clientId} changer={(clientId) => setD({ ...d, clientId })} />
          </Champ>
          <Champ label="Objet">
            <input
              className={inputCls}
              value={d.objet}
              placeholder="ex. Installation de 3 climatiseurs"
              onChange={(e) => setD({ ...d, objet: e.target.value })}
            />
          </Champ>
          <div className={`grid gap-x-3 ${T.validite ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
            <Champ label="Date">
              <input
                type="date"
                className={inputCls}
                value={d.date}
                onChange={(e) => setD({ ...d, date: e.target.value })}
              />
            </Champ>
            {T.validite && (
              <Champ label="Valable jusqu'au">
                <input
                  type="date"
                  className={inputCls}
                  value={d.validite}
                  onChange={(e) => setD({ ...d, validite: e.target.value })}
                />
              </Champ>
            )}
            {d.reponseClient && (
              <p
                className={`mb-3 rounded-xl p-3 text-sm ${d.reponseClient.decision === 'Accepté' ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200' : 'bg-rose-500/10 text-rose-800 dark:text-rose-200'}`}
              >
                <b>
                  {d.reponseClient.decision === 'Accepté' ? 'Accepté' : 'Refusé'} par le client le{' '}
                  {dateFr(d.reponseClient.le.slice(0, 10))} à {d.reponseClient.le.slice(11, 16)}
                </b>
                {d.reponseClient.message && <span className="block">« {d.reponseClient.message} »</span>}
              </p>
            )}
            <Champ label="Statut">
              <select
                className={inputCls}
                value={d.statut}
                onChange={(e) => setD({ ...d, statut: e.target.value as TDevis['statut'] })}
              >
                {STATUTS_DEVIS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Champ>
          </div>

          <div className="mb-1 text-sm text-muet">Lignes du document</div>
          <div className="space-y-2">
            {d.lignes.map((l, i) => (
              <div
                key={i}
                className="grid grid-cols-[1fr_70px_110px_44px] items-center gap-1.5 max-sm:grid-cols-[1fr_1fr_44px]"
              >
                <input
                  className={`${inputCls} max-sm:col-span-3`}
                  placeholder="Désignation"
                  value={l.designation}
                  onChange={(e) => changerLigne(i, { designation: e.target.value })}
                />
                <input
                  type="number"
                  min={0}
                  step="any"
                  aria-label="Quantité"
                  className={inputCls}
                  value={l.quantite}
                  onChange={(e) => changerLigne(i, { quantite: Number(e.target.value) || 0 })}
                />
                <input
                  type="number"
                  min={0}
                  aria-label="Prix unitaire"
                  className={inputCls}
                  value={l.prixUnitaire}
                  onChange={(e) => changerLigne(i, { prixUnitaire: Number(e.target.value) || 0 })}
                />
                <Bouton
                  type="button"
                  variante="danger"
                  aria-label="Retirer la ligne"
                  className="px-0"
                  onClick={() => setD({ ...d, lignes: d.lignes.filter((_, j) => j !== i) })}
                >
                  ✕
                </Bouton>
              </div>
            ))}
          </div>
          <div className="mt-2 mb-4 flex flex-wrap gap-2">
            <Bouton
              type="button"
              variante="doux"
              onClick={() => setD({ ...d, lignes: [...d.lignes, { ...LIGNE_VIDE }] })}
            >
              + Ligne
            </Bouton>
            {produits.length > 0 && (
              <select
                className={`${inputCls} w-auto flex-1`}
                value=""
                onChange={(e) => {
                  const p = produits.find((x) => x.id === Number(e.target.value))
                  if (p)
                    setD({
                      ...d,
                      lignes: [
                        ...d.lignes.filter((x) => x.designation.trim()),
                        { designation: p.nom, quantite: 1, prixUnitaire: p.prixVente },
                      ],
                    })
                }}
              >
                <option value="">+ Ajouter un produit du stock</option>
                {produits.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nom} — {fcfa(p.prixVente)}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid gap-x-3 sm:grid-cols-2">
            <Champ label="Remise (F)">
              <input
                type="number"
                min={0}
                className={inputCls}
                value={d.remise}
                onChange={(e) => setD({ ...d, remise: Number(e.target.value) || 0 })}
              />
            </Champ>
            <div className="mb-3 rounded-lg bg-marque-doux px-4 py-2 text-marque">
              <div className="text-sm">Total</div>
              <div className="text-2xl font-bold tabular-nums">{fcfa(total)}</div>
            </div>
          </div>
          <Champ label="Conditions / remarques (apparaissent sur le document)">
            <textarea
              rows={2}
              className={inputCls}
              value={d.note}
              placeholder="ex. Acompte de 50 % à la commande"
              onChange={(e) => setD({ ...d, note: e.target.value })}
            />
          </Champ>

          <div className="flex flex-wrap gap-2">
            <Bouton>Enregistrer</Bouton>
            <Bouton type="button" variante="doux" onClick={() => void enregistrer().then((v) => v && setApercu(true))}>
              Imprimer / PDF
            </Bouton>
            {client?.telephone && (
              <Bouton type="button" variante="doux" onClick={() => void envoyerWhatsapp()}>
                Envoyer par WhatsApp
              </Bouton>
            )}
            {d.lignes.some((l) => l.designation.trim()) && (
              <select
                className={`${inputCls} w-auto`}
                value=""
                aria-label="Créer à partir de ce document"
                onChange={(e) => e.target.value && void convertir(e.target.value as TypePiece)}
              >
                <option value="">Créer à partir de ce document…</option>
                {TYPES.filter((t) => t !== type).map((t) => (
                  <option key={t} value={t}>
                    {TYPES_PIECE[t].titre}
                  </option>
                ))}
              </select>
            )}
            {peut('factures') && d.statut !== 'Refusé' && (
              <Bouton type="button" onClick={() => void facturer()}>
                Créer la facture définitive
              </Bouton>
            )}
            {d.statut !== 'Refusé' && (
              <Bouton type="button" variante="doux" onClick={() => void planifier()}>
                Accepté : lancer l'intervention
              </Bouton>
            )}
            {d.id !== undefined && (
              <Bouton
                type="button"
                variante="danger"
                onClick={() =>
                  demander(`Supprimer ${d.numero ? `le document ${d.numero}` : 'ce document'} ?`, async () => {
                    await db.devis.delete(d.id!)
                    aller('devis')
                  })
                }
              >
                Supprimer
              </Bouton>
            )}
            {d.id !== undefined && (
              <Bouton type="button" variante="doux" onClick={() => aller('emettre')}>
                Nouveau document
              </Bouton>
            )}
          </div>
        </form>
      </Carte>
      {apercu && client && d.numero && (
        <DevisImprimable devis={d as TDevis} client={client} fermer={() => setApercu(false)} />
      )}
      {dialogue}
      {toast}
    </div>
  )
}

/** Version du devis prête à imprimer ou à enregistrer en PDF. */
function DevisImprimable({ devis, client, fermer }: { devis: TDevis; client: Client; fermer: () => void }) {
  const sousTotal = devis.lignes.reduce((s, l) => s + l.quantite * l.prixUnitaire, 0)
  const type = typePiece(devis)
  const T = TYPES_PIECE[type]
  return (
    <div className="zone-impression fixed inset-0 z-50 overflow-y-auto bg-black/60 p-4 print:bg-white print:p-0">
      <div className="mx-auto mb-3 flex max-w-3xl justify-end gap-2 print:hidden">
        <Bouton onClick={() => print()}>Imprimer / Enregistrer en PDF</Bouton>
        <Bouton variante="doux" className="bg-fond" onClick={fermer}>
          Fermer
        </Bouton>
      </div>
      <PageDocument
        numero={devis.numero}
        className="mx-auto max-w-3xl rounded-xl p-6 sm:p-8 print:max-w-none print:rounded-none print:p-0"
      >
        <DestinataireDocument nom={client.nom} date={dateFr(devis.date)} objet={devis.objet || undefined} />
        {(client.telephone || client.adresse) && (
          <p className="-mt-3 mb-4 text-sm text-[#5d6670]">
            {[client.adresse, client.telephone, client.email].filter(Boolean).join(' · ')}
          </p>
        )}
        <TitreDocument>{T.titre}</TitreDocument>
        <TableauArticles
          lignes={devis.lignes.map((l) => ({ designation: l.designation, quantite: l.quantite, prix: l.prixUnitaire }))}
          total={totalDevis(devis)}
          sansPrix={!T.prix}
          autresTotaux={
            devis.remise > 0
              ? [
                  ['Sous-total', fcfa(sousTotal)],
                  ['Remise', `-${fcfa(devis.remise)}`],
                ]
              : undefined
          }
        />
        {T.validite && <p className="mt-3 text-sm text-[#5d6670]">Offre valable jusqu’au {dateFr(devis.validite)}.</p>}
        {devis.note && <p className="mt-3 text-sm whitespace-pre-line">{devis.note}</p>}
        <ArreteEtSignature
          document={T.arrete}
          montant={totalDevis(devis)}
          signataire={type === 'bon-livraison' ? 'Livré par' : 'Responsable'}
          accordClient={type === 'bon-livraison' ? 'Reçu par le client' : true}
        />
      </PageDocument>
    </div>
  )
}
