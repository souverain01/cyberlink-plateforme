import { useEffect, useState } from 'react'
import { BadgeCheck, CheckCircle2, Mail, MapPin, MessageCircle } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  STATUTS_DEMANDE,
  TYPES_DEMANDE,
  db,
  lieuDemande,
  nomEmploye,
  statutDemande,
  type Demande,
  type Employe,
  type Intervention,
  type StatutDemande,
} from '../lib/db'
import { dateFr, decaler, jour, lienWhatsapp, maintenant, numeroRapport } from '../lib/format'
import { inputCls } from '../lib/styles'
import { tonDemande } from '../lib/statuts'
import { Badge, Bouton, Carte, Etoiles, Vide } from '../components/ui'
import { useConfirmation } from '../components/hooks'
import { RapportFinImprimable, type DonneesRapport } from '../components/RapportFin'
import { aller } from '../components/navigation'
import { CartePosition } from '../components/Localisation'
import { BoutonsWhatsapp } from '../components/EnvoiAnnonce'
import { messagesAnnonce, type Destinataire } from '../lib/annonce'
import { reglagesServeur } from '../lib/enLigne'
import { prochainNumero } from '../lib/devis'
import { emailCanonique, telCanonique } from '../lib/unicite'

/** Retrouve le client par son téléphone ou son e-mail, sinon le crée. */
async function clientDe(d: Demande): Promise<number> {
  // Demande envoyée depuis l'espace client : déjà liée à la bonne fiche.
  if (d.clientId && (await db.clients.get(d.clientId))) return d.clientId
  // Un numéro et une adresse e-mail = une seule fiche : on reprend celle qui existe.
  const tel = telCanonique(d.telephone)
  const email = d.email?.trim() ? emailCanonique(d.email) : ''
  const existant = (await db.clients.toArray()).find(
    (c) => (tel && telCanonique(c.telephone) === tel) || (email && emailCanonique(c.email) === email),
  )
  if (existant) return existant.id
  return db.clients.add({
    nom: d.nom,
    telephone: d.telephone,
    email: d.email,
    adresse: adresseDe(d),
    ...(d.position ? { position: d.position } : {}),
    note: 'Venu par le site internet',
    creeLe: jour(),
  })
}

/** « Secteur 22, Bobo-Dioulasso » d'après le lieu indiqué dans la demande. */
const adresseDe = (d: Demande) => [d.quartier, d.ville].filter(Boolean).join(', ')

/** Intervention créée à partir d'une demande (fiche client créée si besoin). */
async function nouvelleIntervention(d: Demande, plus: Partial<Intervention> = {}): Promise<number> {
  const clientId = await clientDe(d)
  const type = {
    maintenance: 'Maintenance',
    assistance: 'Dépannage',
    service: 'Autre',
    devis: 'Autre',
    avis: 'Autre',
    commande: 'Autre',
  }[d.type]
  return db.interventions.add({
    clientId,
    titre: `${TYPES_DEMANDE[d.type as keyof typeof TYPES_DEMANDE] ?? 'Demande'} : ${d.message.split('\n')[0].slice(0, 70)}`,
    type,
    date: '',
    heure: '',
    technicienIds: [],
    statut: 'À planifier',
    adresse: adresseDe(d) || ((await db.clients.get(clientId))?.adresse ?? ''),
    rapport: '',
    ...plus,
  } as Intervention)
}

/** La demande quitte « Reçue » : l'équipe s'en occupe (visible par le client dans son espace). */
function prendreEnCharge(d: Demande, plus: Partial<Demande> = {}) {
  const statut = statutDemande(d) === 'Reçue' ? 'Prise en charge' : statutDemande(d)
  return db.demandes.update(d.id, { traitee: true, statut, ...plus })
}

/** Avancement, personne assignée et message : ce que le client voit dans son espace. */
function SuiviDemande({
  d,
  employes,
  garder,
}: {
  d: Demande
  employes: Employe[]
  /** Garde la demande à l'écran après validation (sinon elle quitte « Nouvelles demandes »). */
  garder: () => void
}) {
  const statut = statutDemande(d)
  const maj = (champs: Partial<Demande>) => db.demandes.update(d.id, champs)
  const [rapport, setRapport] = useState<DonneesRapport | null>(null)
  const inter = useLiveQuery(
    () => (d.interventionId ? db.interventions.get(d.interventionId) : undefined),
    [d.interventionId],
  )
  const fini = statut === 'Terminée' || inter?.statut === 'Terminée'
  const [envoi, setEnvoi] = useState(false)
  // Messages WhatsApp prêts à envoyer (après validation, ou à la demande).
  const [whatsapp, setWhatsapp] = useState<Destinataire[] | null>(null)
  const [auto, setAuto] = useState({ email: false, whatsapp: false })
  useEffect(() => {
    void reglagesServeur().then((r) => setAuto({ email: r.email, whatsapp: r.whatsapp }))
  }, [])
  const pec = d.priseEnCharge

  async function preparerWhatsapp(interventionId = d.interventionId) {
    const i = interventionId ? await db.interventions.get(interventionId) : undefined
    if (!i) return
    setWhatsapp(await messagesAnnonce(i, await db.clients.get(i.clientId), employes))
  }
  const technicien = employes.find((e) => e.id === d.employeId)
  // Rien n'a changé depuis la dernière validation : pas besoin de prévenir à nouveau.
  const aJour =
    pec &&
    pec.employeId === d.employeId &&
    (pec.date ?? '') === (d.datePrevue ?? '') &&
    (pec.heure ?? '') === (d.heurePrevue ?? '') &&
    Boolean(inter)

  /**
   * Valide la prise en charge : l'intervention liée est confiée au technicien choisi (créée si besoin),
   * avec la date et l'heure prévues. Le technicien la reçoit dans son espace membre et le client
   * voit son technicien et la date dans son espace : leurs alertes se déclenchent.
   */
  async function validerPriseEnCharge() {
    if (!d.employeId) return
    garder()
    setEnvoi(true)
    const le = maintenant()
    const date = d.datePrevue ?? ''
    const heure = d.heurePrevue ?? ''
    let interventionId = inter?.id
    if (inter) {
      const autres = inter.technicienIds.filter((id) => id !== pec?.employeId && id !== d.employeId)
      await db.interventions.update(inter.id, {
        technicienIds: [d.employeId, ...autres],
        date,
        heure,
        statut: ['En cours', 'Terminée', 'Annulée'].includes(inter.statut)
          ? inter.statut
          : date
            ? 'Planifiée'
            : 'À planifier',
        annonceLe: le,
      })
    } else
      interventionId = await nouvelleIntervention(d, {
        technicienIds: [d.employeId],
        date,
        heure,
        statut: date ? 'Planifiée' : 'À planifier',
        annonceLe: le,
      })
    await maj({
      interventionId,
      traitee: true,
      statut: statut === 'En cours' || statut === 'Terminée' ? statut : date ? 'Planifiée' : 'Prise en charge',
      priseEnCharge: { le, employeId: d.employeId, ...(date ? { date } : {}), ...(heure ? { heure } : {}) },
    })
    await preparerWhatsapp(interventionId)
    setEnvoi(false)
  }

  async function ouvrirRapport() {
    const client = d.clientId ? await db.clients.get(d.clientId) : undefined
    const ids = [...new Set([d.employeId, ...(inter?.technicienIds ?? [])].filter((x): x is number => x != null))]
    setRapport({
      numero: numeroRapport(d.id, d.finLe ?? d.date),
      client: client ?? { nom: d.nom, telephone: d.telephone, email: d.email },
      objet: inter?.titre ?? (d.type === 'commande' ? 'Commande boutique' : `Demande de ${d.type}`),
      nature: inter?.type,
      lieu: inter?.adresse || client?.adresse,
      intervenants: ids.flatMap((id) => {
        const e = employes.find((x) => x.id === id)
        return e ? [{ nom: e.nom, poste: e.poste, telephone: e.telephone }] : []
      }),
      datePrevue: d.datePrevue || inter?.date || undefined,
      debut: inter?.arriveeLe ?? d.debutLe,
      fin: inter?.valideeLe ?? d.finLe,
      statut: 'Terminée',
      description: d.message,
      travaux: inter?.rapport || d.reponse,
      evaluation: inter?.evaluation ?? d.evaluation,
    })
  }

  return (
    <div className="mt-3 grid gap-2 rounded-xl border border-ligne bg-carte p-3 sm:grid-cols-4">
      <p className="text-xs font-bold text-muet sm:col-span-4">
        {d.clientId
          ? 'Suivi montré au client dans son espace'
          : 'Suivi interne (demande envoyée sans espace client : prévenez le client par WhatsApp)'}
        {d.interventionId && ' · le client voit l’avancement de l’intervention liée et ses techniciens'}
      </p>
      {fini && (
        <div className="sm:col-span-4">
          <Bouton type="button" onClick={() => void ouvrirRapport()}>
            Imprimer le rapport de fin de travaux
          </Bouton>
          {rapport && <RapportFinImprimable r={rapport} fermer={() => setRapport(null)} />}
        </div>
      )}
      {(d.debutLe || d.finLe || d.evaluation) && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-emerald-700 sm:col-span-4 dark:text-emerald-300">
          {d.debutLe && (
            <span>
              ✓ Début confirmé par le client le {dateFr(d.debutLe.slice(0, 10))} à {d.debutLe.slice(11, 16)}
            </span>
          )}
          {d.finLe && (
            <span>
              ✓ Fin confirmée le {dateFr(d.finLe.slice(0, 10))} à {d.finLe.slice(11, 16)}
            </span>
          )}
          {d.evaluation && (
            <span className="inline-flex items-center gap-1 text-encre">
              Avis du client : <Etoiles note={d.evaluation.note} />
              {d.evaluation.commentaire && (
                <span className="font-normal text-muet">« {d.evaluation.commentaire} »</span>
              )}
            </span>
          )}
        </p>
      )}
      <label className="text-sm">
        <span className="mb-1 block text-muet">Avancement</span>
        <select
          className={inputCls}
          value={statut}
          onChange={(e) => {
            const s = e.target.value as StatutDemande
            void maj({ statut: s, traitee: s !== 'Reçue' })
          }}
        >
          {STATUTS_DEMANDE.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-muet">Confiée à</span>
        <select
          className={inputCls}
          value={d.employeId ?? ''}
          onChange={(e) => void maj({ employeId: e.target.value ? Number(e.target.value) : undefined })}
        >
          <option value="">Personne pour l’instant</option>
          {employes.map((e) => (
            <option key={e.id} value={e.id}>
              {nomEmploye(e)}
              {e.poste && ` — ${e.poste}`}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-muet">Date prévue</span>
        <input
          type="date"
          className={inputCls}
          value={d.datePrevue ?? ''}
          onChange={(e) => void maj({ datePrevue: e.target.value || undefined })}
        />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-muet">Heure</span>
        <input
          type="time"
          className={inputCls}
          value={d.heurePrevue ?? ''}
          onChange={(e) => void maj({ heurePrevue: e.target.value || undefined })}
        />
      </label>
      <label className="text-sm sm:col-span-4">
        <span className="mb-1 block text-muet">Message au client (facultatif)</span>
        <textarea
          rows={2}
          className={inputCls}
          defaultValue={d.reponse}
          placeholder="ex. Notre technicien passe jeudi matin, merci de prévoir l’accès au local."
          onBlur={(e) => e.target.value !== (d.reponse ?? '') && void maj({ reponse: e.target.value.slice(0, 1000) })}
        />
      </label>
      {d.type !== 'avis' && !fini && (
        <div className="flex flex-wrap items-center gap-3 border-t border-ligne pt-3 sm:col-span-4">
          {aJour ? (
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-5 flex-none" />
              Prise en charge validée le {dateFr(pec.le.slice(0, 10))} à {pec.le.slice(11, 16)} :{' '}
              {technicien ? nomEmploye(technicien) : 'le technicien'} l’a reçue dans son espace
              {d.clientId ? ', le client est prévenu dans le sien.' : '.'}
            </p>
          ) : (
            <>
              <Bouton
                type="button"
                disabled={!d.employeId || envoi}
                onClick={() => void validerPriseEnCharge()}
                className="flex items-center gap-2"
              >
                <BadgeCheck className="size-5" />
                {envoi ? 'Validation…' : pec ? 'Mettre à jour et prévenir' : 'Valider la prise en charge'}
              </Bouton>
              <p className="min-w-0 flex-1 text-sm text-muet">
                {!d.employeId
                  ? 'Choisissez d’abord le technicien dans « Confiée à ».'
                  : `${technicien ? nomEmploye(technicien) : 'Le technicien'} recevra l’intervention dans son espace${
                      d.datePrevue ? '' : ' (date à fixer)'
                    }${d.clientId ? ' et le client sera alerté dans son espace client.' : '.'}`}
              </p>
            </>
          )}
          {aJour && (
            <div className="w-full space-y-2">
              <p className="flex items-start gap-2 text-sm text-muet">
                <Mail className="mt-0.5 size-4 flex-none text-marque" />
                {auto.email
                  ? `E-mail automatique envoyé ${d.email ? `au client (${d.email}) et ` : ''}au technicien (si son adresse est connue).`
                  : 'E-mails automatiques pas encore réglés sur ce serveur.'}
              </p>
              {auto.whatsapp && (
                <p className="flex items-start gap-2 text-sm text-muet">
                  <MessageCircle className="mt-0.5 size-4 flex-none text-emerald-600" />
                  Message WhatsApp automatique envoyé au client et au technicien.
                </p>
              )}
              {whatsapp ? (
                <BoutonsWhatsapp
                  liste={whatsapp}
                  intro={
                    auto.whatsapp
                      ? 'Renvoyer sur WhatsApp si besoin (message déjà écrit) :'
                      : 'Envoyez aussi le message sur WhatsApp (déjà écrit), une personne après l’autre :'
                  }
                />
              ) : (
                <button
                  type="button"
                  onClick={() => void preparerWhatsapp()}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-1 text-sm font-semibold text-emerald-700 dark:text-emerald-300"
                >
                  <MessageCircle className="size-4" /> Prévenir sur WhatsApp
                </button>
              )}
            </div>
          )}
          {!d.clientId && (
            <p className="w-full text-xs text-muet">
              Demande sans espace client : appelez le client ou écrivez-lui sur WhatsApp pour lui annoncer le passage.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

/** Demandes de devis et avis envoyés par les visiteurs du site vitrine. */
export default function Demandes() {
  const demandes = useLiveQuery(() => db.demandes.orderBy('date').reverse().toArray(), []) ?? []
  const employes = useLiveQuery(() => db.employes.orderBy('nom').toArray(), []) ?? []
  const [toutes, setToutes] = useState(false)
  const { demander, dialogue } = useConfirmation()
  const nouvelles = demandes.filter((d) => !d.traitee)
  // Demandes validées à l'instant : elles restent affichées pour voir la confirmation.
  const [gardees, setGardees] = useState<number[]>([])
  const visibles = toutes ? demandes : demandes.filter((d) => !d.traitee || gardees.includes(d.id))

  async function creerDevis(d: Demande) {
    const clientId = await clientDe(d)
    const id = await db.devis.add({
      numero: await prochainNumero(),
      clientId,
      date: jour(),
      validite: decaler(jour(), { jours: 30 }),
      objet: d.message.split('\n')[0].slice(0, 90),
      lignes: [{ designation: '', quantite: 1, prixUnitaire: 0 }],
      remise: 0,
      statut: 'Brouillon',
      note: '',
    })
    await prendreEnCharge(d)
    aller('devis', id)
  }

  /** Maintenance, service ou assistance : on crée l'intervention à planifier. */
  async function creerIntervention(d: Demande) {
    const id = await nouvelleIntervention(d, { date: d.dateSouhaitee ?? '' })
    await prendreEnCharge(d, { interventionId: id })
    aller('interventions', id)
  }

  /** Fixe un rendez-vous avec le client pour en parler. */
  async function creerRendezVous(d: Demande) {
    const clientId = await clientDe(d)
    const id = await db.rendezvous.add({
      clientId,
      objet: `${TYPES_DEMANDE[d.type as keyof typeof TYPES_DEMANDE] ?? 'Demande'} : ${d.message.split('\n')[0].slice(0, 70)}`,
      date: d.dateSouhaitee && d.dateSouhaitee >= jour() ? d.dateSouhaitee : jour(),
      heure: '09:00',
      lieu: adresseDe(d),
      statut: 'À confirmer',
      note: '',
    })
    await prendreEnCharge(d, { statut: 'Planifiée', datePrevue: d.dateSouhaitee })
    aller('rendezvous', id)
  }

  async function ajouterAuxRetours(d: Demande) {
    const clientId = d.telephone || d.email ? await clientDe(d) : undefined
    const id = await db.retours.add({
      clientId,
      nom: d.nom,
      note: d.note ?? 5,
      commentaire: d.message,
      date: d.date.slice(0, 10),
      source: 'Site',
      traite: false,
      publie: false,
      reponse: '',
    })
    await db.demandes.update(d.id, { traitee: true })
    aller('retours', id)
  }

  return (
    <div className="max-w-3xl">
      <Carte titre={toutes ? 'Toutes les demandes' : `Nouvelles demandes (${nouvelles.length})`}>
        <p className="mb-2 text-sm text-muet">
          Les visiteurs du site et les clients (depuis leur espace) demandent un devis, une maintenance, un service ou
          une assistance, ou laissent un avis. Leurs messages arrivent ici.
        </p>
        <button
          className="mb-2 min-h-11 cursor-pointer text-sm font-semibold text-marque underline"
          onClick={() => setToutes(!toutes)}
        >
          {toutes ? 'Voir seulement les nouvelles' : `Voir toutes les demandes (${demandes.length})`}
        </button>
        {visibles.length ? (
          <ul className="divide-y divide-ligne">
            {visibles.map((d) => (
              <li key={d.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <Badge ton={d.type === 'avis' ? 'alerte' : d.type === 'commande' ? 'ok' : 'marque'}>
                      {d.type === 'avis'
                        ? 'Avis'
                        : d.type === 'commande'
                          ? '🛒 Commande boutique'
                          : `Demande : ${TYPES_DEMANDE[d.type] ?? d.type}`}
                    </Badge>{' '}
                    <b>{d.nom}</b>
                    {d.clientId && (
                      <>
                        {' '}
                        <Badge ton="ok">Espace client</Badge>
                      </>
                    )}
                  </span>
                  <small className="flex items-center gap-2 text-muet">
                    {dateFr(d.date)} à {d.date.slice(11, 16)}
                    {d.type !== 'avis' && <Badge ton={tonDemande(statutDemande(d))}>{statutDemande(d)}</Badge>}
                  </small>
                </div>
                <p className="text-sm text-muet">{[d.telephone, d.email].filter(Boolean).join(' · ')}</p>
                {d.note !== undefined && <Etoiles note={d.note} />}
                {lieuDemande(d) && (
                  <p className="flex items-center gap-1.5 text-sm font-semibold">
                    <MapPin className="size-4 flex-none text-marque" /> {lieuDemande(d)}
                  </p>
                )}
                {d.dateSouhaitee && <p className="text-sm">Date souhaitée : {dateFr(d.dateSouhaitee)}</p>}
                {d.message && <p className="mt-1 whitespace-pre-line">{d.message}</p>}
                {d.position && (
                  <div className="mt-2">
                    <CartePosition position={d.position} nom={d.nom} compacte />
                  </div>
                )}
                {d.type !== 'avis' && (
                  <SuiviDemande d={d} employes={employes} garder={() => setGardees((g) => [...g, d.id])} />
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  {!d.traitee && d.type === 'devis' && (
                    <Bouton onClick={() => void creerDevis(d)}>
                      {d.clientId ? 'Créer le devis' : 'Créer le client et le devis'}
                    </Bouton>
                  )}
                  {!d.traitee && ['maintenance', 'service', 'assistance'].includes(d.type) && (
                    <Bouton onClick={() => void creerIntervention(d)}>Créer l'intervention</Bouton>
                  )}
                  {!d.traitee && d.type !== 'avis' && (
                    <Bouton variante="doux" onClick={() => void creerRendezVous(d)}>
                      Fixer un rendez-vous
                    </Bouton>
                  )}
                  {!d.traitee && d.type === 'avis' && (
                    <Bouton onClick={() => void ajouterAuxRetours(d)}>Ajouter aux avis clients</Bouton>
                  )}
                  {d.telephone && (
                    <a
                      href={lienWhatsapp(d.telephone, `Bonjour ${d.nom}, merci pour votre message. `)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-h-11 items-center rounded-lg bg-marque-doux px-4 font-semibold text-marque"
                    >
                      Répondre sur WhatsApp
                    </a>
                  )}
                  {!d.traitee && (
                    <Bouton variante="doux" onClick={() => void prendreEnCharge(d)}>
                      Marquer traitée
                    </Bouton>
                  )}
                  <Bouton
                    variante="danger"
                    onClick={() => demander('Supprimer cette demande ?', () => db.demandes.delete(d.id))}
                  >
                    Supprimer
                  </Bouton>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Vide>{toutes ? 'Aucune demande reçue pour le moment.' : 'Aucune nouvelle demande.'}</Vide>
        )}
      </Carte>
      {dialogue}
    </div>
  )
}
