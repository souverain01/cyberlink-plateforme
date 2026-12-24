import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  INFOS_VITRINE_DEFAUT,
  PERIODES_PAIEMENT,
  db,
  type Client,
  type ContratMaintenance,
  type PeriodePaiement,
} from '../lib/db'
import { dateFr, decaler, fcfa, jour, lienWhatsapp, maintenant } from '../lib/format'
import { echeance } from '../lib/statuts'
import { Badge, Bouton, Carte, Champ, Kpi, Vide } from '../components/ui'
import { ChoixClient } from '../components/ChoixClient'
import { useConfirmation, useToast } from '../components/hooks'
import { aller, paramHash } from '../components/navigation'
import { inputCls } from '../lib/styles'
import { ContratImprimable } from '../components/ContratImprimable'
import { ZoneSignature } from '../components/Signature'
import { ENTREPRISE } from '../lib/entreprise'

type Brouillon = Omit<ContratMaintenance, 'id' | 'clientId'> & { id?: number; clientId: number | '' }

const FREQUENCES = [1, 2, 3, 4, 6, 12, 24]

export default function Maintenance() {
  const contrats = useLiveQuery(() => db.contrats.orderBy('prochaineDate').toArray(), [])
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? []
  const employes = useLiveQuery(() => db.employes.orderBy('nom').toArray(), []) ?? []
  const ouvertes =
    useLiveQuery(
      () =>
        db.interventions
          .filter((i) => i.contratId !== undefined && !['Terminée', 'Annulée'].includes(i.statut))
          .toArray(),
      [],
    ) ?? []
  const [tout, setTout] = useState(false)
  const { afficher, toast } = useToast()
  const param = paramHash()

  if (!contrats) return null
  const client = (id: number) => clients.find((c) => c.id === id)
  const demandesContrat = contrats.filter((c) => c.etat === 'Demandé')
  const actifs = contrats.filter((c) => c.actif)
  const aFaire = actifs.filter((c) => echeance(c.prochaineDate).aFaire)
  const visibles = tout ? contrats : aFaire

  async function planifier(c: ContratMaintenance) {
    const id = await db.interventions.add({
      clientId: c.clientId,
      titre: `Maintenance : ${c.equipement}`,
      type: 'Maintenance',
      date: c.prochaineDate < jour() ? jour() : c.prochaineDate,
      heure: '',
      technicienIds: c.technicienId ? [c.technicienId] : [],
      statut: c.technicienId ? 'Planifiée' : 'À planifier',
      adresse: client(c.clientId)?.adresse ?? '',
      rapport: '',
      contratId: c.id,
    })
    afficher('Intervention créée')
    aller('interventions', id)
  }

  async function prevenir(c: ContratMaintenance) {
    const cl = client(c.clientId)
    if (!cl?.telephone) return
    const infos = { ...INFOS_VITRINE_DEFAUT, ...(await db.vitrine.get('site')) }
    open(
      lienWhatsapp(
        cl.telephone,
        `Bonjour ${cl.nom}, la maintenance de votre ${c.equipement} est prévue vers le ${dateFr(c.prochaineDate)}. Quel jour vous arrange ?\n${infos.nom}`,
      ),
      '_blank',
    )
  }

  const existant = contrats.find((c) => c.id === Number(param))
  const initial: Brouillon = existant ?? {
    clientId: param.startsWith('client-') ? Number(param.slice(7)) : '',
    equipement: '',
    frequenceMois: 6,
    prochaineDate: decaler(jour(), { mois: 6 }),
    actif: true,
    note: '',
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-4">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
          <Kpi
            label="Maintenances à prévoir"
            valeur={String(aFaire.length)}
            alerte={aFaire.length > 0}
            detail="en retard ou sous 7 jours"
          />
          <Kpi label="Contrats actifs" valeur={String(actifs.length)} />
          <Kpi
            label="Demandes de contrat"
            valeur={String(demandesContrat.length)}
            alerte={demandesContrat.length > 0}
            detail="à vérifier et valider"
          />
        </div>
        {demandesContrat.length > 0 && (
          <Carte titre="Demandes de contrat à vérifier">
            <ul className="divide-y divide-ligne">
              {demandesContrat.map((c) => (
                <li key={c.id}>
                  <a
                    href={`#gestion/maintenance/${c.id}`}
                    className="flex min-h-11 items-center justify-between gap-3 py-2"
                  >
                    <span className="min-w-0">
                      <b className="block truncate">{c.equipement}</b>
                      <small className="block text-muet">
                        {client(c.clientId)?.nom ?? 'Client'} · demandé le{' '}
                        {c.demandeLe ? dateFr(c.demandeLe.slice(0, 10)) : '—'}
                      </small>
                    </span>
                    <Badge ton="alerte">À vérifier</Badge>
                  </a>
                </li>
              ))}
            </ul>
          </Carte>
        )}
        <Carte titre={tout ? 'Tous les contrats' : 'Rappels : à prévoir'}>
          <button
            className="mb-2 min-h-11 cursor-pointer text-sm font-semibold text-marque underline"
            onClick={() => setTout(!tout)}
          >
            {tout ? 'Voir seulement les rappels' : `Voir tous les contrats (${contrats.length})`}
          </button>
          {visibles.length ? (
            <ul className="divide-y divide-ligne">
              {visibles.map((c) => {
                const e = echeance(c.prochaineDate)
                const cl = client(c.clientId)
                const prevue = ouvertes.find((i) => i.contratId === c.id)
                return (
                  <li key={c.id} className="py-3">
                    <a href={`#gestion/maintenance/${c.id}`} className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <b className="block">{c.equipement}</b>
                        <small className="block text-muet">
                          {cl?.nom ?? 'Client supprimé'} · tous les {c.frequenceMois} mois
                        </small>
                      </span>
                      <span className="flex-none text-right text-sm">
                        {c.actif ? (
                          <>
                            <span className="block">{dateFr(c.prochaineDate)}</span>
                            <Badge ton={e.ton}>{e.texte}</Badge>
                          </>
                        ) : (
                          <Badge>Arrêté</Badge>
                        )}
                      </span>
                    </a>
                    {c.etat === 'Validé' && (
                      <small className="mt-1 block text-muet">
                        Contrat N° {c.numero} · téléchargeable par le client
                      </small>
                    )}
                    {c.actif && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {prevue ? (
                          <Bouton variante="doux" onClick={() => aller('interventions', prevue.id)}>
                            Intervention prévue {prevue.date ? `le ${dateFr(prevue.date)}` : ''}
                          </Bouton>
                        ) : (
                          <Bouton onClick={() => void planifier(c)}>Planifier l'intervention</Bouton>
                        )}
                        {cl?.telephone && (
                          <Bouton variante="doux" onClick={() => void prevenir(c)}>
                            Prévenir le client
                          </Bouton>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <Vide>{tout ? 'Aucun contrat de maintenance.' : 'Aucune maintenance à prévoir dans les 7 jours. 👍'}</Vide>
          )}
        </Carte>
      </div>
      <EditeurContrat
        key={
          existant
            ? `fiche-${existant.id}-${existant.etat ?? ''}-${existant.signatureClient?.le ?? ''}`
            : `nouveau-${param}`
        }
        initial={initial}
        employes={employes}
        clients={clients}
        contrats={contrats}
      />
      {toast}
    </div>
  )
}

/** Prochain numéro de contrat de l'année : CM-2026-001, CM-2026-002… */
function prochainNumeroContrat(contrats: ContratMaintenance[]): string {
  const annee = jour().slice(0, 4)
  const n = contrats
    .map((c) => c.numero?.match(new RegExp(`^CM-${annee}-(\\d+)$`))?.[1])
    .filter(Boolean)
    .map(Number)
  return `CM-${annee}-${String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0')}`
}

function EditeurContrat({
  initial,
  employes,
  clients,
  contrats,
}: {
  initial: Brouillon
  employes: { id: number; nom: string }[]
  clients: Client[]
  contrats: ContratMaintenance[]
}) {
  const [c, setC] = useState<Brouillon>(initial)
  const [apercu, setApercu] = useState(false)
  const [signer, setSigner] = useState(false)
  const [nomSignataire, setNomSignataire] = useState(ENTREPRISE.responsable)
  const [qualiteSignataire, setQualiteSignataire] = useState('Gérant')
  const [image, setImage] = useState('')
  const signeParClient = c.etat === 'Signé'
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()
  const client = clients.find((x) => x.id === c.clientId)
  const maj = (champs: Partial<Brouillon>) => setC({ ...c, ...champs })
  const manque = !c.clientId
    ? 'Choisissez le client.'
    : !c.dateDebut
      ? 'Fixez la date de prise d’effet.'
      : !(c.redevance && c.redevance > 0)
        ? 'Indiquez le montant de la redevance.'
        : ''

  async function valider() {
    if (manque) return afficher(manque)
    if (!image || nomSignataire.trim().length < 2) return afficher('Indiquez votre nom et signez dans le cadre.')
    const actuel = c.id !== undefined ? await db.contrats.get(c.id) : undefined
    if (actuel?.signatureClient) return afficher('Le client a déjà signé ce contrat : il ne peut plus être modifié.')
    const donnees = {
      ...c,
      clientId: c.clientId,
      etat: 'Validé',
      signatureAdmin: {
        nom: nomSignataire.trim(),
        qualite: qualiteSignataire.trim() || undefined,
        image,
        le: maintenant(),
      },
      signatureClient: undefined,
      numero: c.numero || prochainNumeroContrat(contrats),
      valideLe: maintenant(),
      actif: true,
      dureeMois: c.dureeMois ?? 12,
      paiement: c.paiement ?? 'Annuel',
      delaiHeures: c.delaiHeures ?? 48,
      // Première visite à la prise d'effet si la demande vient d'arriver.
      prochaineDate: c.etat === 'Demandé' ? c.dateDebut! : c.prochaineDate,
      motifRefus: undefined,
    } as ContratMaintenance
    if (c.id !== undefined) await db.contrats.put(donnees)
    else donnees.id = await db.contrats.add(donnees)
    setC(donnees)
    setSigner(false)
    setImage('')
    afficher(`Contrat ${donnees.numero} signé et envoyé : le client est prévenu pour le signer`)
  }

  async function refuser(motif: string) {
    if (c.id === undefined) return
    const donnees = {
      ...c,
      clientId: c.clientId,
      etat: 'Refusé',
      actif: false,
      motifRefus: motif,
    } as ContratMaintenance
    await db.contrats.put(donnees)
    setC(donnees)
    afficher('Demande refusée : le client est prévenu dans son espace')
  }

  async function enregistrer() {
    if (!c.clientId) {
      afficher('Choisissez un client')
      return
    }
    const donnees = { ...c, clientId: c.clientId } as ContratMaintenance
    // Une signature du client arrivée pendant que la fiche était ouverte n'est jamais écrasée.
    const actuel = c.id !== undefined ? await db.contrats.get(c.id) : undefined
    if (actuel?.signatureClient) Object.assign(donnees, { etat: 'Signé', signatureClient: actuel.signatureClient })
    if (c.id !== undefined) await db.contrats.put(donnees)
    else aller('maintenance', await db.contrats.add(donnees))
    afficher('Contrat enregistré')
  }

  return (
    <div>
      <Carte titre={c.id !== undefined ? 'Contrat de maintenance' : 'Nouveau contrat de maintenance'}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void enregistrer()
          }}
        >
          <Champ label="Client">
            <ChoixClient valeur={c.clientId} changer={(clientId) => setC({ ...c, clientId })} />
          </Champ>
          <Champ label="Équipement ou installation">
            <input
              required
              className={inputCls}
              value={c.equipement}
              placeholder="ex. Climatiseur split bureau 2"
              onChange={(e) => setC({ ...c, equipement: e.target.value })}
            />
          </Champ>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Champ label="Fréquence">
              <select
                className={inputCls}
                value={c.frequenceMois}
                onChange={(e) => setC({ ...c, frequenceMois: Number(e.target.value) })}
              >
                {FREQUENCES.map((f) => (
                  <option key={f} value={f}>
                    {f === 12 ? 'Tous les ans' : f === 24 ? 'Tous les 2 ans' : `Tous les ${f} mois`}
                  </option>
                ))}
              </select>
            </Champ>
            <Champ label="Prochaine maintenance">
              <input
                type="date"
                required
                className={inputCls}
                value={c.prochaineDate}
                onChange={(e) => setC({ ...c, prochaineDate: e.target.value })}
              />
            </Champ>
          </div>
          <Champ label="Technicien habituel (facultatif)">
            <select
              className={inputCls}
              value={c.technicienId ?? ''}
              onChange={(e) => setC({ ...c, technicienId: e.target.value ? Number(e.target.value) : undefined })}
            >
              <option value="">Aucun</option>
              {employes.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nom}
                </option>
              ))}
            </select>
          </Champ>
          <Champ label="Note interne">
            <textarea
              rows={2}
              className={inputCls}
              value={c.note}
              onChange={(e) => setC({ ...c, note: e.target.value })}
            />
          </Champ>

          <fieldset className="mb-4 rounded-xl border border-ligne p-3">
            <legend className="px-1 font-bold">
              Contrat à imprimer{' '}
              {c.etat === 'Validé' ? (
                <Badge ton="ok">Validé · {c.numero}</Badge>
              ) : c.etat === 'Demandé' ? (
                <Badge ton="alerte">Demandé par le client</Badge>
              ) : c.etat === 'Refusé' ? (
                <Badge ton="danger">Refusé</Badge>
              ) : null}
            </legend>
            {c.messageClient && (
              <p className="mb-3 rounded-lg bg-marque-doux px-3 py-2 text-sm">
                <b className="block">Message du client :</b>
                {c.messageClient}
              </p>
            )}
            <Champ label="Équipements couverts (un par ligne)">
              <textarea
                rows={3}
                className={inputCls}
                value={c.equipements ?? ''}
                onChange={(e) => maj({ equipements: e.target.value })}
              />
            </Champ>
            <div className="grid gap-x-3 sm:grid-cols-2">
              <Champ label="Adresse du site">
                <input
                  className={inputCls}
                  value={c.adresseSite ?? ''}
                  placeholder={client?.adresse}
                  onChange={(e) => maj({ adresseSite: e.target.value })}
                />
              </Champ>
              <Champ label="Prise d’effet">
                <input
                  type="date"
                  className={inputCls}
                  value={c.dateDebut ?? ''}
                  onChange={(e) => maj({ dateDebut: e.target.value || undefined })}
                />
              </Champ>
              <Champ label="Redevance (FCFA)">
                <input
                  type="number"
                  min={0}
                  step={500}
                  className={inputCls}
                  value={c.redevance ?? ''}
                  onChange={(e) => maj({ redevance: e.target.value ? Number(e.target.value) : undefined })}
                />
              </Champ>
              <Champ label="Paiement">
                <select
                  className={inputCls}
                  value={c.paiement ?? 'Annuel'}
                  onChange={(e) => maj({ paiement: e.target.value as PeriodePaiement })}
                >
                  {PERIODES_PAIEMENT.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </Champ>
              <Champ label="Durée initiale">
                <select
                  className={inputCls}
                  value={c.dureeMois ?? 12}
                  onChange={(e) => maj({ dureeMois: Number(e.target.value) })}
                >
                  {[6, 12, 24, 36].map((m) => (
                    <option key={m} value={m}>
                      {m} mois
                    </option>
                  ))}
                </select>
              </Champ>
              <Champ label="Délai de prise en charge d’une panne">
                <select
                  className={inputCls}
                  value={c.delaiHeures ?? 48}
                  onChange={(e) => maj({ delaiHeures: Number(e.target.value) })}
                >
                  {[4, 8, 24, 48, 72].map((h) => (
                    <option key={h} value={h}>
                      {h} heures ouvrables
                    </option>
                  ))}
                </select>
              </Champ>
              <Champ label="Signataire du client">
                <input
                  className={inputCls}
                  value={c.representant ?? ''}
                  onChange={(e) => maj({ representant: e.target.value })}
                />
              </Champ>
              <Champ label="Qualité du signataire">
                <input
                  className={inputCls}
                  value={c.qualiteRepresentant ?? ''}
                  onChange={(e) => maj({ qualiteRepresentant: e.target.value })}
                />
              </Champ>
              <Champ label="IFU du client">
                <input
                  className={inputCls}
                  value={c.ifuClient ?? ''}
                  onChange={(e) => maj({ ifuClient: e.target.value })}
                />
              </Champ>
              <Champ label="RCCM du client">
                <input
                  className={inputCls}
                  value={c.rccmClient ?? ''}
                  onChange={(e) => maj({ rccmClient: e.target.value })}
                />
              </Champ>
            </div>
            {c.redevance ? (
              <p className="mb-2 text-sm text-muet">
                Soit{' '}
                {fcfa(
                  c.redevance *
                    (12 / { Mensuel: 1, Trimestriel: 3, Semestriel: 6, Annuel: 12 }[c.paiement ?? 'Annuel']),
                )}{' '}
                par an.
              </p>
            ) : null}
            {c.etat === 'Refusé' && c.motifRefus && (
              <p className="mb-2 text-sm text-muet">Motif du refus : {c.motifRefus}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Bouton type="button" variante="doux" disabled={!client} onClick={() => setApercu(true)}>
                {signeParClient ? 'Voir / imprimer le contrat signé' : 'Aperçu du contrat'}
              </Bouton>
              {!signeParClient && !signer && (
                <Bouton type="button" onClick={() => (manque ? afficher(manque) : setSigner(true))}>
                  {c.etat === 'Validé' ? 'Modifier et signer à nouveau' : 'Signer et envoyer au client'}
                </Bouton>
              )}
              {c.etat === 'Demandé' && (
                <Bouton
                  type="button"
                  variante="danger"
                  onClick={() => {
                    const motif = prompt(
                      'Motif du refus (montré au client) :',
                      'Merci de nous contacter pour en discuter.',
                    )
                    if (motif !== null) void refuser(motif.slice(0, 300))
                  }}
                >
                  Refuser la demande
                </Bouton>
              )}
            </div>
            {manque && !c.etat?.match(/Validé|Signé/) && (
              <p className="mt-2 text-sm text-muet">Pour valider : {manque}</p>
            )}
            {c.signatureAdmin && (
              <p className="mt-2 text-sm text-muet">
                Signé pour Cyberlink Afrique par {c.signatureAdmin.nom} le {dateFr(c.signatureAdmin.le.slice(0, 10))}
                {c.etat === 'Validé' && ' · en attente de la signature du client'}
              </p>
            )}
            {signeParClient && c.signatureClient && (
              <p className="mt-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                ✓ Signé par le client ({c.signatureClient.nom}) le {dateFr(c.signatureClient.le.slice(0, 10))} à{' '}
                {c.signatureClient.le.slice(11, 16)}. Le contrat ne peut plus être modifié.
              </p>
            )}
            {signer && (
              <div className="mt-3 rounded-xl border-2 border-marque/40 p-3">
                <p className="font-bold">Signature de Cyberlink Afrique</p>
                <p className="mb-2 text-sm text-muet">
                  Relisez l’aperçu, puis signez : le contrat est envoyé au client, qui le signe à son tour dans son
                  espace.
                </p>
                <div className="grid gap-x-3 sm:grid-cols-2">
                  <Champ label="Signataire">
                    <input
                      className={inputCls}
                      value={nomSignataire}
                      onChange={(e) => setNomSignataire(e.target.value)}
                    />
                  </Champ>
                  <Champ label="Qualité">
                    <input
                      className={inputCls}
                      value={qualiteSignataire}
                      onChange={(e) => setQualiteSignataire(e.target.value)}
                    />
                  </Champ>
                </div>
                <ZoneSignature changer={setImage} />
                <div className="mt-2 flex flex-wrap gap-2">
                  <Bouton type="button" disabled={!image} onClick={() => void valider()}>
                    Signer et envoyer au client
                  </Bouton>
                  <Bouton type="button" variante="doux" onClick={() => setSigner(false)}>
                    Annuler
                  </Bouton>
                </div>
              </div>
            )}
          </fieldset>
          <label className="mb-3 flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={c.actif}
              onChange={(e) => setC({ ...c, actif: e.target.checked })}
            />
            Contrat actif (rappels activés)
          </label>
          <p className="mb-3 text-sm text-muet">
            Quand l'intervention de maintenance est marquée « terminée », la prochaine date est recalculée toute seule.
          </p>
          <div className="flex flex-wrap gap-2">
            <Bouton>Enregistrer</Bouton>
            {c.id !== undefined && (
              <>
                <Bouton type="button" variante="doux" onClick={() => aller('maintenance')}>
                  Nouveau contrat
                </Bouton>
                <Bouton
                  type="button"
                  variante="danger"
                  onClick={() =>
                    demander('Supprimer ce contrat de maintenance ?', async () => {
                      await db.contrats.delete(c.id!)
                      aller('maintenance')
                    })
                  }
                >
                  Supprimer
                </Bouton>
              </>
            )}
          </div>
        </form>
      </Carte>
      {apercu && client && (
        <ContratImprimable
          contrat={
            {
              ...c,
              clientId: c.clientId as number,
              id: c.id ?? 0,
              numero: c.numero ?? 'à attribuer',
            } as ContratMaintenance
          }
          client={{ ...client, adresse: client.adresse }}
          fermer={() => setApercu(false)}
        />
      )}
      {dialogue}
      {toast}
    </div>
  )
}
