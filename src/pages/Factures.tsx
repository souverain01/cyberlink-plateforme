import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Lock } from 'lucide-react'
import { MODES_PAIEMENT, db, dejaPaye, totalDevis, type Client, type Facture, type LigneDevis } from '../lib/db'
import { dateFr, decaler, fcfa, jour, lienWhatsapp } from '../lib/format'
import { prochainNumeroFacture } from '../lib/devis'
import { Badge, Bouton, Carte, Champ, Kpi, Vide } from '../components/ui'
import { ChoixClient } from '../components/ChoixClient'
import { useConfirmation, useToast } from '../components/hooks'
import { aller, paramHash } from '../components/navigation'
import { inputCls } from '../lib/styles'
import { etatFacture } from '../lib/statuts'
import {
  ArreteEtSignature,
  DestinataireDocument,
  PageDocument,
  TableauArticles,
  TitreDocument,
} from '../components/Document'
import { ENTREPRISE } from '../lib/entreprise'

type Brouillon = Omit<Facture, 'id' | 'clientId'> & { id?: number; clientId: number | '' }

const LIGNE_VIDE: LigneDevis = { designation: '', quantite: 1, prixUnitaire: 0 }

function nouvelleFacture(clientId: number | ''): Brouillon {
  return {
    numero: '',
    clientId,
    date: jour(),
    echeance: decaler(jour(), { jours: 30 }),
    objet: '',
    lignes: [{ ...LIGNE_VIDE }],
    remise: 0,
    note: '',
    statut: 'Brouillon',
    paiements: [],
  }
}

/** Factures définitives : numérotées à l'émission, puis seulement payées ou annulées. */
export default function Factures() {
  const factures = useLiveQuery(() => db.factures.orderBy('date').reverse().toArray(), [])
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? []
  const [filtre, setFiltre] = useState('Toutes')
  const param = paramHash()
  if (!factures) return null

  const nomClient = (id: number) => clients.find((c) => c.id === id)?.nom ?? 'Client supprimé'
  const emises = factures.filter((f) => f.statut === 'Émise')
  const annee = jour().slice(0, 4)
  const factureAnnee = emises.filter((f) => f.date.startsWith(annee)).reduce((s, f) => s + totalDevis(f), 0)
  const resteAEncaisser = emises.reduce((s, f) => s + Math.max(0, totalDevis(f) - dejaPaye(f)), 0)
  const enRetard = emises.filter((f) => etatFacture(f).texte === 'En retard').length
  const FILTRES = ['Toutes', 'À encaisser', 'Payées', 'Brouillons', 'Annulées']
  const visibles = factures.filter((f) => {
    const e = etatFacture(f).texte
    if (filtre === 'À encaisser') return ['À payer', 'Partiellement payée', 'En retard'].includes(e)
    if (filtre === 'Payées') return e === 'Payée'
    if (filtre === 'Brouillons') return e === 'Brouillon'
    if (filtre === 'Annulées') return e === 'Annulée'
    return true
  })

  const existante = factures.find((f) => f.id === Number(param))
  const initial: Brouillon = existante ?? nouvelleFacture(param.startsWith('client-') ? Number(param.slice(7)) : '')

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label={`Facturé en ${annee}`} valeur={fcfa(factureAnnee)} />
        <Kpi label="Reste à encaisser" valeur={fcfa(resteAEncaisser)} alerte={resteAEncaisser > 0} />
        <Kpi label="Factures en retard" valeur={String(enRetard)} alerte={enRetard > 0} />
        <Kpi label="Factures émises" valeur={String(emises.length)} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Carte titre="Factures">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {FILTRES.map((s) => (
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
              {visibles.map((f) => {
                const e = etatFacture(f)
                return (
                  <li key={f.id}>
                    <a
                      href={`#gestion/factures/${f.id}`}
                      className={`flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-2 ${f.id === existante?.id ? 'bg-marque-doux' : 'hover:bg-carte'}`}
                    >
                      <span className="min-w-0">
                        <b className="font-mono">{f.numero || 'Brouillon'}</b> · {nomClient(f.clientId)}
                        <small className="block truncate text-muet">
                          {dateFr(f.date)} · {f.objet || 'Sans objet'}
                        </small>
                      </span>
                      <span className="flex-none text-right">
                        <span className="block tabular-nums">{fcfa(totalDevis(f))}</span>
                        <Badge ton={e.ton}>{e.texte}</Badge>
                      </span>
                    </a>
                  </li>
                )
              })}
            </ul>
          ) : (
            <Vide>Aucune facture.</Vide>
          )}
        </Carte>
        <EditeurFacture key={existante ? `fiche-${existante.id}` : `nouveau-${param}`} initial={initial} clients={clients} />
      </div>
    </div>
  )
}

function EditeurFacture({ initial, clients }: { initial: Brouillon; clients: Client[] }) {
  const [f, setF] = useState<Brouillon>(initial)
  const [apercu, setApercu] = useState(false)
  const produits = useLiveQuery(() => db.produits.orderBy('nom').toArray(), []) ?? []
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()
  const client = clients.find((c) => c.id === f.clientId)
  const verrouillee = f.statut !== 'Brouillon'
  const total = totalDevis(f)
  const paye = dejaPaye(f)
  const reste = Math.max(0, total - paye)
  const changerLigne = (i: number, l: Partial<LigneDevis>) =>
    setF({ ...f, lignes: f.lignes.map((x, j) => (j === i ? { ...x, ...l } : x)) })

  async function enregistrer(maj: Partial<Brouillon> = {}): Promise<Facture | undefined> {
    const v = { ...f, ...maj, lignes: (maj.lignes ?? f.lignes).filter((l) => l.designation.trim()) }
    if (!v.clientId) return void afficher('Choisissez un client')
    const id = v.id ?? (await db.factures.add(v as Facture))
    if (v.id) await db.factures.put(v as Facture)
    const finale = { ...v, id } as Facture
    setF(finale)
    if (!f.id) aller('factures', id)
    return finale
  }

  async function emettre() {
    if (!f.clientId) return afficher('Choisissez un client')
    if (!f.lignes.some((l) => l.designation.trim())) return afficher('Ajoutez au moins une ligne')
    demander(
      `Émettre la facture de ${fcfa(total)} ? Elle recevra son numéro définitif et ne pourra plus être modifiée.`,
      async () => {
        const v = await enregistrer({ statut: 'Émise', numero: await prochainNumeroFacture() })
        if (v) afficher(`Facture ${v.numero} émise`)
      },
    )
  }

  async function encaisser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const d = new FormData(form)
    const montant = Math.min(Number(d.get('montant')) || 0, reste)
    if (montant <= 0) return
    await enregistrer({
      paiements: [...(f.paiements ?? []), { date: String(d.get('date')), montant, mode: String(d.get('mode')) }],
    })
    form.reset()
    afficher(`Paiement de ${fcfa(montant)} enregistré`)
  }

  function envoyerWhatsapp() {
    if (!client) return
    open(
      lienWhatsapp(
        client.telephone,
        [
          `Bonjour ${client.nom},`,
          `Voici notre facture ${f.numero} du ${dateFr(f.date)}${f.objet ? ` : ${f.objet}` : ''}.`,
          `*Montant : ${fcfa(total)}*${paye ? ` · déjà payé : ${fcfa(paye)} · reste : ${fcfa(reste)}` : ''}`,
          f.echeance ? `À régler avant le ${dateFr(f.echeance)}.` : '',
          '',
          ENTREPRISE.raisonSociale,
        ]
          .filter(Boolean)
          .join('\n'),
      ),
      '_blank',
    )
  }

  const e = etatFacture(f)
  return (
    <div className="space-y-6">
      <Carte titre={f.numero ? `Facture ${f.numero}` : 'Nouvelle facture'}>
        <div className="-mt-1 mb-3 flex flex-wrap items-center gap-2">
          <Badge ton={e.ton}>{e.texte}</Badge>
          {verrouillee && (
            <span className="flex items-center gap-1 text-sm text-muet">
              <Lock className="size-4" /> Émise : contenu verrouillé
            </span>
          )}
        </div>
        <form
          onSubmit={(ev) => {
            ev.preventDefault()
            void enregistrer().then((v) => v && afficher('Brouillon enregistré'))
          }}
        >
          <fieldset disabled={verrouillee} className="min-w-0 disabled:opacity-80">
            <Champ label="Client">
              <ChoixClient valeur={f.clientId} changer={(clientId) => setF({ ...f, clientId })} />
            </Champ>
            <Champ label="Objet">
              <input
                className={inputCls}
                value={f.objet}
                placeholder="ex. Installation vidéosurveillance 16 caméras"
                onChange={(ev) => setF({ ...f, objet: ev.target.value })}
              />
            </Champ>
            <div className="grid gap-x-3 sm:grid-cols-2">
              <Champ label="Date de la facture">
                <input
                  type="date"
                  className={inputCls}
                  value={f.date}
                  onChange={(ev) => setF({ ...f, date: ev.target.value })}
                />
              </Champ>
              <Champ label="À payer avant le">
                <input
                  type="date"
                  className={inputCls}
                  value={f.echeance}
                  onChange={(ev) => setF({ ...f, echeance: ev.target.value })}
                />
              </Champ>
            </div>
            <div className="mb-1 text-sm text-muet">Lignes de la facture</div>
            <div className="space-y-2">
              {f.lignes.map((l, i) => (
                <div
                  key={i}
                  className="grid grid-cols-[1fr_70px_110px_44px] items-center gap-1.5 max-sm:grid-cols-[1fr_1fr_44px]"
                >
                  <input
                    className={`${inputCls} max-sm:col-span-3`}
                    placeholder="Désignation"
                    value={l.designation}
                    onChange={(ev) => changerLigne(i, { designation: ev.target.value })}
                  />
                  <input
                    type="number"
                    min={0}
                    step="any"
                    aria-label="Quantité"
                    className={inputCls}
                    value={l.quantite}
                    onChange={(ev) => changerLigne(i, { quantite: Number(ev.target.value) || 0 })}
                  />
                  <input
                    type="number"
                    min={0}
                    aria-label="Prix unitaire"
                    className={inputCls}
                    value={l.prixUnitaire}
                    onChange={(ev) => changerLigne(i, { prixUnitaire: Number(ev.target.value) || 0 })}
                  />
                  <Bouton
                    type="button"
                    variante="danger"
                    aria-label="Retirer la ligne"
                    className="px-0"
                    onClick={() => setF({ ...f, lignes: f.lignes.filter((_, j) => j !== i) })}
                  >
                    ✕
                  </Bouton>
                </div>
              ))}
            </div>
            {!verrouillee && (
              <div className="mt-2 mb-4 flex flex-wrap gap-2">
                <Bouton
                  type="button"
                  variante="doux"
                  onClick={() => setF({ ...f, lignes: [...f.lignes, { ...LIGNE_VIDE }] })}
                >
                  + Ligne
                </Bouton>
                {produits.length > 0 && (
                  <select
                    className={`${inputCls} w-auto flex-1`}
                    value=""
                    onChange={(ev) => {
                      const p = produits.find((x) => x.id === Number(ev.target.value))
                      if (p)
                        setF({
                          ...f,
                          lignes: [
                            ...f.lignes.filter((x) => x.designation.trim()),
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
            )}
            <div className="mt-3 grid gap-x-3 sm:grid-cols-2">
              <Champ label="Remise (F)">
                <input
                  type="number"
                  min={0}
                  className={inputCls}
                  value={f.remise}
                  onChange={(ev) => setF({ ...f, remise: Number(ev.target.value) || 0 })}
                />
              </Champ>
              <div className="mb-3 rounded-lg bg-marque-doux px-4 py-2 text-marque">
                <div className="text-sm">Total</div>
                <div className="text-2xl font-bold tabular-nums">{fcfa(total)}</div>
              </div>
            </div>
            <Champ label="Conditions / mentions (apparaissent sur la facture)">
              <textarea
                rows={2}
                className={inputCls}
                value={f.note}
                placeholder="ex. Paiement par Orange Money au 05 54 65 44"
                onChange={(ev) => setF({ ...f, note: ev.target.value })}
              />
            </Champ>
          </fieldset>

          <div className="flex flex-wrap gap-2">
            {!verrouillee && (
              <>
                <Bouton variante="doux">Enregistrer le brouillon</Bouton>
                <Bouton type="button" onClick={() => void emettre()}>
                  Émettre la facture
                </Bouton>
              </>
            )}
            {verrouillee && (
              <Bouton type="button" onClick={() => setApercu(true)}>
                Imprimer / PDF
              </Bouton>
            )}
            {verrouillee && client?.telephone && (
              <Bouton type="button" variante="doux" onClick={envoyerWhatsapp}>
                Envoyer par WhatsApp
              </Bouton>
            )}
            {f.statut === 'Émise' && (
              <Bouton
                type="button"
                variante="danger"
                onClick={() =>
                  demander(
                    `Annuler la facture ${f.numero} ? Elle restera dans la liste (barrée) avec son numéro.`,
                    async () => {
                      const motif = prompt('Motif de l’annulation (obligatoire)')?.trim()
                      if (!motif) return afficher('Annulation abandonnée : motif manquant')
                      await enregistrer({ statut: 'Annulée', motifAnnulation: motif })
                      afficher('Facture annulée')
                    },
                  )
                }
              >
                Annuler la facture
              </Bouton>
            )}
            {f.statut === 'Brouillon' && f.id !== undefined && (
              <Bouton
                type="button"
                variante="danger"
                onClick={() =>
                  demander('Supprimer ce brouillon ?', async () => {
                    await db.factures.delete(f.id!)
                    aller('factures')
                  })
                }
              >
                Supprimer le brouillon
              </Bouton>
            )}
            {f.id !== undefined && (
              <Bouton type="button" variante="doux" onClick={() => aller('factures')}>
                Nouvelle facture
              </Bouton>
            )}
          </div>
          {f.motifAnnulation && <p className="mt-3 text-sm text-danger">Motif d’annulation : {f.motifAnnulation}</p>}
        </form>
      </Carte>

      {f.statut === 'Émise' && (
        <Carte titre="Paiements">
          <div className="mb-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-carte p-2">
              <div className="text-xs text-muet">Total</div>
              <div className="font-bold tabular-nums">{fcfa(total)}</div>
            </div>
            <div className="rounded-xl bg-emerald-600/10 p-2">
              <div className="text-xs text-muet">Payé</div>
              <div className="font-bold text-emerald-700 tabular-nums dark:text-emerald-400">{fcfa(paye)}</div>
            </div>
            <div className={`rounded-xl p-2 ${reste ? 'bg-danger/10' : 'bg-carte'}`}>
              <div className="text-xs text-muet">Reste</div>
              <div className={`font-bold tabular-nums ${reste ? 'text-danger' : ''}`}>{fcfa(reste)}</div>
            </div>
          </div>
          {f.paiements?.length ? (
            <ul className="mb-3 divide-y divide-ligne text-sm">
              {f.paiements.map((p, i) => (
                <li key={i} className="flex justify-between py-1.5">
                  <span>
                    {dateFr(p.date)} · {p.mode}
                  </span>
                  <b className="tabular-nums">{fcfa(p.montant)}</b>
                </li>
              ))}
            </ul>
          ) : null}
          {reste > 0 && (
            <form onSubmit={(ev) => void encaisser(ev)} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <input
                name="montant"
                type="number"
                min={1}
                max={reste}
                required
                defaultValue={reste}
                aria-label="Montant reçu"
                className={inputCls}
              />
              <select name="mode" aria-label="Mode de paiement" className={inputCls}>
                {MODES_PAIEMENT.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <input name="date" type="date" required defaultValue={jour()} aria-label="Date" className={inputCls} />
              <Bouton>Encaisser</Bouton>
            </form>
          )}
        </Carte>
      )}
      {apercu && client && f.numero && (
        <FactureImprimable facture={f as Facture} client={client} fermer={() => setApercu(false)} />
      )}
      {dialogue}
      {toast}
    </div>
  )
}

/** Facture définitive au format officiel (en-tête et pied de page de l'entreprise). */
function FactureImprimable({ facture: f, client, fermer }: { facture: Facture; client: Client; fermer: () => void }) {
  const sousTotal = f.lignes.reduce((s, l) => s + l.quantite * l.prixUnitaire, 0)
  const total = totalDevis(f)
  const paye = dejaPaye(f)
  const autres: [string, string][] = []
  if (f.remise > 0) autres.push(['Sous-total', fcfa(sousTotal)], ['Remise', `-${fcfa(f.remise)}`])
  return (
    <div className="zone-impression fixed inset-0 z-50 overflow-y-auto bg-black/60 p-4 print:bg-white print:p-0">
      <div className="mx-auto mb-3 flex max-w-3xl justify-end gap-2 print:hidden">
        <Bouton
          onClick={() => {
            const titre = document.title
            document.title = `Facture ${f.numero}`
            print()
            document.title = titre
          }}
        >
          Imprimer / Enregistrer en PDF
        </Bouton>
        <Bouton variante="doux" className="bg-fond" onClick={fermer}>
          Fermer
        </Bouton>
      </div>
      <PageDocument
        numero={f.numero}
        className="relative mx-auto max-w-3xl overflow-hidden rounded-xl p-6 sm:p-8 print:max-w-none print:rounded-none print:p-0"
      >
        {f.statut === 'Annulée' && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="-rotate-[30deg] rounded-xl border-8 border-[#c00000]/40 px-8 py-2 font-titre text-7xl font-black text-[#c00000]/40">
              ANNULÉE
            </span>
          </div>
        )}
        <DestinataireDocument nom={client.nom} date={dateFr(f.date)} objet={f.objet || undefined} />
        {(client.telephone || client.adresse) && (
          <p className="-mt-3 mb-4 text-sm text-[#5d6670]">
            {[client.adresse, client.telephone, client.email].filter(Boolean).join(' · ')}
          </p>
        )}
        <TitreDocument>Facture</TitreDocument>
        <TableauArticles
          lignes={f.lignes.map((l) => ({ designation: l.designation, quantite: l.quantite, prix: l.prixUnitaire }))}
          total={total}
          autresTotaux={autres.length ? autres : undefined}
        />
        <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm">
          <p>
            {f.echeance && (
              <>
                À régler avant le <b>{dateFr(f.echeance)}</b>.
              </>
            )}
          </p>
          {paye > 0 && (
            <p className="text-right">
              Déjà payé : <b>{fcfa(paye)}</b> · Reste à payer : <b>{fcfa(Math.max(0, total - paye))}</b>
            </p>
          )}
        </div>
        {f.note && <p className="mt-3 text-sm whitespace-pre-line">{f.note}</p>}
        {f.motifAnnulation && <p className="mt-3 text-sm text-[#c00000]">Facture annulée : {f.motifAnnulation}</p>}
        <ArreteEtSignature document="la présente facture" montant={total} />
      </PageDocument>
    </div>
  )
}
