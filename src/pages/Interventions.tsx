import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  INFOS_VITRINE_DEFAUT,
  STATUTS_INTERVENTION,
  TYPES_INTERVENTION,
  db,
  type Client,
  type Employe,
  type Intervention,
} from '../lib/db'
import { dateFr, jour, lienWhatsapp, maintenant, numeroCompteRendu, numeroRapport } from '../lib/format'
import { EnvoiAnnonce } from '../components/EnvoiAnnonce'
import { messagesAnnonce, type Destinataire } from '../lib/annonce'
import { Etoiles } from '../components/Etoiles'
import { RapportFinImprimable } from '../components/RapportFin'
import { CompteRenduImprimable } from '../components/CompteRenduImprimable'
import { tonIntervention } from '../lib/statuts'
import { lienAvis, terminerIntervention } from '../lib/interventions'
import { Badge, Bouton, Carte, Champ, Vide } from '../components/ui'
import { ChoixClient } from '../components/ChoixClient'
import { CartePosition } from '../components/Localisation'
import { useConfirmation, useToast } from '../components/hooks'
import { aller, paramHash } from '../components/navigation'
import { inputCls } from '../lib/styles'

type Brouillon = Omit<Intervention, 'id' | 'clientId'> & { id?: number; clientId: number | '' }

const FINIES = new Set(['Terminée', 'Annulée'])

export default function Interventions() {
  const interventions = useLiveQuery(() => db.interventions.toArray(), [])
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? []
  const employes = useLiveQuery(() => db.employes.orderBy('nom').toArray(), []) ?? []
  const [technicien, setTechnicien] = useState('')
  const [vue, setVue] = useState<'a-faire' | 'finies'>('a-faire')
  const param = paramHash()

  if (!interventions) return null
  const t = jour()
  const nomClient = (id: number) => clients.find((c) => c.id === id)?.nom ?? 'Client supprimé'
  const noms = (ids: number[]) =>
    ids
      .map((id) => employes.find((e) => e.id === id)?.nom)
      .filter(Boolean)
      .join(', ') || 'Aucun technicien'

  const filtrees = interventions
    .filter((i) => !technicien || i.technicienIds.includes(Number(technicien)))
    .filter((i) => (vue === 'finies' ? FINIES.has(i.statut) : !FINIES.has(i.statut)))
    .sort((a, b) =>
      vue === 'finies'
        ? b.date.localeCompare(a.date)
        : (a.date || '9').localeCompare(b.date || '9') || a.heure.localeCompare(b.heure),
    )

  const groupes =
    vue === 'finies'
      ? [{ titre: 'Terminées et annulées', liste: filtrees }]
      : [
          { titre: 'En retard', liste: filtrees.filter((i) => i.date && i.date < t) },
          { titre: "Aujourd'hui", liste: filtrees.filter((i) => i.date === t) },
          { titre: 'À venir', liste: filtrees.filter((i) => i.date > t) },
          { titre: 'Date à fixer', liste: filtrees.filter((i) => !i.date) },
        ]

  const existante = interventions.find((i) => i.id === Number(param))
  const initial: Brouillon = existante ?? {
    clientId: param.startsWith('client-') ? Number(param.slice(7)) : '',
    titre: '',
    type: TYPES_INTERVENTION[0],
    date: '',
    heure: '',
    technicienIds: [],
    statut: 'À planifier',
    adresse: '',
    rapport: '',
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <select
            className={`${inputCls} w-auto flex-1`}
            value={technicien}
            onChange={(e) => setTechnicien(e.target.value)}
          >
            <option value="">Tous les techniciens</option>
            {employes.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nom}
              </option>
            ))}
          </select>
          <div className="flex rounded-lg border border-ligne p-0.5">
            {(
              [
                ['a-faire', 'À faire'],
                ['finies', 'Terminées'],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                onClick={() => setVue(k)}
                className={`min-h-10 cursor-pointer rounded-md px-3 font-semibold ${vue === k ? 'bg-marque text-white' : 'text-muet'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        {groupes
          .filter((g) => g.liste.length)
          .map((g) => (
            <Carte key={g.titre} titre={`${g.titre} (${g.liste.length})`}>
              <ul className="divide-y divide-ligne">
                {g.liste.map((i) => (
                  <li key={i.id}>
                    <a
                      href={`#gestion/interventions/${i.id}`}
                      className={`flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-2 ${i.id === existante?.id ? 'bg-marque-doux' : 'hover:bg-carte'}`}
                    >
                      <span className="min-w-0">
                        <b className="block truncate">{i.titre}</b>
                        <small className="block text-muet">
                          {nomClient(i.clientId)} · {i.type}
                          {i.date && ` · ${dateFr(i.date)}${i.heure ? ` à ${i.heure}` : ''}`}
                        </small>
                        <small className="block text-muet">👷 {noms(i.technicienIds)}</small>
                        {i.evaluation && (
                          <small className="flex items-center gap-1 text-muet">
                            Note du client : <Etoiles note={i.evaluation.note} taille="size-3.5" />
                          </small>
                        )}
                        {i.arriveeLe && i.statut !== 'Terminée' && (
                          <small className="block font-semibold text-emerald-600">
                            ✓ Arrivée confirmée par le client le {dateFr(i.arriveeLe.slice(0, 10))} à{' '}
                            {i.arriveeLe.slice(11, 16)}
                          </small>
                        )}
                      </span>
                      {i.finSignaleeLe && i.statut !== 'Terminée' ? (
                        <Badge ton="alerte">Fin à valider (client)</Badge>
                      ) : (
                        <Badge ton={g.titre === 'En retard' ? 'danger' : tonIntervention(i.statut)}>{i.statut}</Badge>
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </Carte>
          ))}
        {!filtrees.length && (
          <Carte>
            <Vide>Aucune intervention ici.</Vide>
          </Carte>
        )}
      </div>
      <EditeurIntervention
        key={existante ? `fiche-${existante.id}` : `nouveau-${param}`}
        initial={initial}
        clients={clients}
        employes={employes}
        autres={interventions}
      />
    </div>
  )
}

function EditeurIntervention({
  initial,
  clients,
  employes,
  autres,
}: {
  initial: Brouillon
  clients: Client[]
  employes: Employe[]
  autres: Intervention[]
}) {
  const [i, setI] = useState<Brouillon>(initial)
  const [rapportOuvert, setRapportOuvert] = useState(false)
  const [crOuvert, setCrOuvert] = useState(false)
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()
  const client = clients.find((c) => c.id === i.clientId)

  // Techniciens déjà occupés le même jour sur une autre intervention.
  const occupes = (id: number) =>
    i.date
      ? autres.filter(
          (a) => a.id !== i.id && a.date === i.date && !FINIES.has(a.statut) && a.technicienIds.includes(id),
        )
      : []

  async function enregistrer(maj: Partial<Brouillon> = {}): Promise<Intervention | undefined> {
    const v = { ...i, ...maj }
    if (!v.clientId) {
      afficher('Choisissez un client')
      return
    }
    // Une intervention datée avec au moins un technicien passe automatiquement en « Planifiée ».
    if (v.statut === 'À planifier' && v.date && v.technicienIds.length) v.statut = 'Planifiée'
    const donnees = { ...v, clientId: v.clientId, adresse: v.adresse || client?.adresse || '' } as Intervention
    if (v.id !== undefined) {
      // Ce que le technicien et le client ont envoyé entre-temps (constat, signature, note) n'est jamais écrasé.
      const actuel = await db.interventions.get(v.id)
      for (const k of ['constat', 'compteRendu', 'evaluation', 'arriveeLe'] as const)
        if (actuel?.[k] && !donnees[k]) Object.assign(donnees, { [k]: actuel[k] })
      if (actuel?.statut === 'Terminée' && actuel.compteRendu)
        Object.assign(donnees, { statut: 'Terminée', valideeLe: actuel.valideeLe })
      await db.interventions.put(donnees)
    } else donnees.id = await db.interventions.add(donnees)
    setI(donnees)
    afficher('Intervention enregistrée')
    if (v.id === undefined) aller('interventions', donnees.id)
    return donnees
  }

  async function prevenirTechnicien(e: Employe) {
    const v = await enregistrer()
    if (!v) return
    const texte = [
      `Bonjour ${e.nom}, nouvelle intervention :`,
      `• ${v.titre} (${v.type})`,
      `• Client : ${client?.nom ?? ''}${client?.telephone ? ` — ${client.telephone}` : ''}`,
      `• Date : ${v.date ? dateFr(v.date) : 'à fixer'}${v.heure ? ` à ${v.heure}` : ''}`,
      ...(v.adresse ? [`• Adresse : ${v.adresse}`] : []),
    ].join('\n')
    open(lienWhatsapp(e.telephone, texte), '_blank')
  }

  /** Envoi au client et aux techniciens : alerte sur la plateforme, puis messages WhatsApp prêts. */
  async function envoyerAnnonce(): Promise<Destinataire[] | undefined> {
    const v = await enregistrer({ annonceLe: maintenant() })
    if (!v) return
    const liste = await messagesAnnonce(v, client, employes)
    afficher('Envoyé sur la plateforme')
    return liste
  }

  async function demanderAvis() {
    if (!client?.telephone) return
    const infos = { ...INFOS_VITRINE_DEFAUT, ...(await db.vitrine.get('site')) }
    const texte = `Bonjour ${client.nom}, merci pour votre confiance ! Votre avis sur notre intervention « ${i.titre} » nous aide à nous améliorer : ${lienAvis()}\n${infos.nom}`
    open(lienWhatsapp(client.telephone, texte), '_blank')
  }

  return (
    <div>
      <Carte titre={i.id !== undefined ? 'Intervention' : 'Nouvelle intervention'}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void enregistrer()
          }}
        >
          <Champ label="Client">
            <ChoixClient valeur={i.clientId} changer={(clientId) => setI({ ...i, clientId })} />
          </Champ>
          <Champ label="Travail à faire">
            <input
              required
              className={inputCls}
              value={i.titre}
              placeholder="ex. Entretien climatiseur salon"
              onChange={(e) => setI({ ...i, titre: e.target.value })}
            />
          </Champ>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Champ label="Type">
              <select className={inputCls} value={i.type} onChange={(e) => setI({ ...i, type: e.target.value })}>
                {TYPES_INTERVENTION.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Champ>
            <Champ label="Statut">
              <select
                className={inputCls}
                value={i.statut}
                onChange={(e) => setI({ ...i, statut: e.target.value as Intervention['statut'] })}
              >
                {STATUTS_INTERVENTION.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Champ>
            <Champ label="Date">
              <input
                type="date"
                className={inputCls}
                value={i.date}
                onChange={(e) => setI({ ...i, date: e.target.value })}
              />
            </Champ>
            <Champ label="Heure">
              <input
                type="time"
                className={inputCls}
                value={i.heure}
                onChange={(e) => setI({ ...i, heure: e.target.value })}
              />
            </Champ>
          </div>
          <Champ label="Adresse d'intervention">
            <input
              className={inputCls}
              value={i.adresse}
              placeholder={client?.adresse || 'Adresse du client'}
              onChange={(e) => setI({ ...i, adresse: e.target.value })}
            />
          </Champ>
          {client?.position && (
            <div className="mb-3">
              <p className="mb-1 text-sm text-muet">Localisation partagée par le client</p>
              <CartePosition position={client.position} nom={client.nom} compacte />
            </div>
          )}

          <div className="mb-3 text-sm text-muet">
            Techniciens affectés
            {employes.length ? (
              <div className="mt-1 space-y-1">
                {employes.map((e) => {
                  const coche = i.technicienIds.includes(e.id)
                  const conflit = occupes(e.id)
                  return (
                    <div key={e.id} className="flex flex-wrap items-center gap-2">
                      <label
                        className={`flex min-h-11 flex-1 cursor-pointer items-center gap-2 rounded-lg border px-3 text-base text-encre ${coche ? 'border-marque bg-marque-doux' : 'border-ligne'}`}
                      >
                        <input
                          type="checkbox"
                          className="size-5"
                          checked={coche}
                          onChange={() =>
                            setI({
                              ...i,
                              technicienIds: coche
                                ? i.technicienIds.filter((x) => x !== e.id)
                                : [...i.technicienIds, e.id],
                            })
                          }
                        />
                        <span>
                          {e.nom}
                          <small className="ml-1 text-muet">{e.poste}</small>
                          {conflit.length > 0 && (
                            <small className="block text-amber-700 dark:text-amber-300">
                              Déjà pris ce jour : {conflit.map((c) => c.titre).join(', ')}
                            </small>
                          )}
                        </span>
                      </label>
                      {coche && e.telephone && (
                        <Bouton type="button" variante="doux" onClick={() => void prevenirTechnicien(e)}>
                          Prévenir
                        </Bouton>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="mt-1">
                Ajoutez d'abord vos techniciens dans{' '}
                <a href="#gestion/personnel" className="text-marque underline">
                  Personnel
                </a>
                .
              </p>
            )}
          </div>

          <Champ label="Compte rendu (travail fait, pièces changées…)">
            <textarea
              rows={3}
              className={inputCls}
              value={i.rapport}
              onChange={(e) => setI({ ...i, rapport: e.target.value })}
            />
          </Champ>

          {i.constat && (
            <div className="rounded-lg border border-ligne px-3 py-2 text-sm">
              <b className="block">
                Constat du technicien à l’arrivée · {dateFr(i.constat.le.slice(0, 10))} à {i.constat.le.slice(11, 16)}
              </b>
              <p className="whitespace-pre-line">{i.constat.etat}</p>
              {i.constat.anomalies && <p className="text-muet">Anomalies : {i.constat.anomalies}</p>}
            </div>
          )}
          {i.compteRendu && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm">
              <img src={i.compteRendu.signature} alt="Signature du client" className="h-14 rounded bg-white px-1" />
              <span className="min-w-0 flex-1">
                <b className="block text-emerald-700 dark:text-emerald-300">
                  ✓ Compte rendu signé par {i.compteRendu.signataire} le {dateFr(i.compteRendu.le.slice(0, 10))} à{' '}
                  {i.compteRendu.le.slice(11, 16)}
                </b>
                <span className="text-muet">
                  Technicien : {i.compteRendu.technicien} · État final : {i.compteRendu.etatFinal}
                </span>
              </span>
              <Bouton type="button" onClick={() => setCrOuvert(true)}>
                Imprimer le compte rendu signé
              </Bouton>
            </div>
          )}

          {i.evaluation && (
            <div className="rounded-lg bg-amber-400/10 px-3 py-2 text-sm">
              <b className="flex flex-wrap items-center gap-2">
                Évaluation du client : <Etoiles note={i.evaluation.note} /> {i.evaluation.note}/5
                <small className="font-normal text-muet">le {dateFr(i.evaluation.le.slice(0, 10))}</small>
              </b>
              {i.evaluation.commentaire && <p className="mt-1 whitespace-pre-line">« {i.evaluation.commentaire} »</p>}
            </div>
          )}

          {i.arriveeLe && (
            <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              ✓ Le client a confirmé l’arrivée du technicien le {dateFr(i.arriveeLe.slice(0, 10))} à{' '}
              {i.arriveeLe.slice(11, 16)}.
            </p>
          )}

          {!FINIES.has(i.statut) && (
            <EnvoiAnnonce
              libelle="Envoyer au client et aux techniciens"
              dejaEnvoyeLe={i.annonceLe}
              envoyer={envoyerAnnonce}
              destinataires={(client ? 1 : 0) + i.technicienIds.length}
              manque={
                !i.clientId
                  ? 'Choisissez le client.'
                  : !i.technicienIds.length
                    ? 'Confiez l’intervention à au moins un technicien.'
                    : !i.date
                      ? 'Fixez la date pour pouvoir envoyer.'
                      : ''
              }
            />
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Bouton>Enregistrer</Bouton>
            {i.id !== undefined && !FINIES.has(i.statut) && (
              <Bouton
                type="button"
                variante="doux"
                onClick={async () => {
                  const v = await enregistrer()
                  if (!v) return
                  await terminerIntervention(v)
                  setI({ ...v, statut: 'Terminée', date: v.date || jour() })
                  afficher(
                    v.contratId !== undefined ? 'Terminée : prochaine maintenance recalculée' : 'Intervention terminée',
                  )
                }}
              >
                Marquer terminée
              </Bouton>
            )}
            {i.id !== undefined && (i.statut === 'Terminée' || i.finSignaleeLe) && (
              <Bouton type="button" onClick={() => setRapportOuvert(true)}>
                Imprimer le rapport de fin de travaux
              </Bouton>
            )}
            {i.statut === 'Terminée' && client?.telephone && (
              <Bouton type="button" variante="doux" onClick={() => void demanderAvis()}>
                Demander l'avis du client
              </Bouton>
            )}
            {i.statut === 'Terminée' && i.id !== undefined && (
              <Bouton type="button" variante="doux" onClick={() => aller('retours', `intervention-${i.id}`)}>
                Noter l'avis reçu
              </Bouton>
            )}
            {i.devisId !== undefined && (
              <Bouton type="button" variante="doux" onClick={() => aller('devis', i.devisId)}>
                Voir le devis
              </Bouton>
            )}
            {i.id !== undefined && (
              <Bouton
                type="button"
                variante="danger"
                onClick={() =>
                  demander('Supprimer cette intervention ?', async () => {
                    await db.interventions.delete(i.id!)
                    aller('interventions')
                  })
                }
              >
                Supprimer
              </Bouton>
            )}
            {i.id !== undefined && (
              <Bouton type="button" variante="doux" onClick={() => aller('interventions')}>
                Nouvelle
              </Bouton>
            )}
          </div>
        </form>
      </Carte>
      {crOuvert && client && i.id !== undefined && i.compteRendu && i.constat && (
        <CompteRenduImprimable
          fermer={() => setCrOuvert(false)}
          r={{
            numero: numeroCompteRendu(i.id, i.compteRendu.le),
            client,
            objet: i.titre,
            nature: i.type,
            lieu: i.adresse || client.adresse,
            techniciens: employes
              .filter((e) => i.technicienIds.includes(e.id))
              .map((e) => ({ nom: e.nom, telephone: e.telephone })),
            constat: i.constat,
            compteRendu: i.compteRendu,
          }}
        />
      )}
      {rapportOuvert && client && i.id !== undefined && (
        <RapportFinImprimable
          fermer={() => setRapportOuvert(false)}
          r={{
            numero: numeroRapport(i.id, i.valideeLe ?? i.date),
            client,
            objet: i.titre,
            nature: i.type,
            lieu: i.adresse || client.adresse,
            intervenants: employes
              .filter((e) => i.technicienIds.includes(e.id))
              .map((e) => ({ nom: e.nom, poste: e.poste, telephone: e.telephone })),
            datePrevue: i.date ? `${i.date}${i.heure ? `T${i.heure}` : ''}` : undefined,
            debut: i.arriveeLe,
            fin: i.valideeLe ?? i.finSignaleeLe,
            statut:
              i.statut === 'Terminée' ? 'Terminée et validée' : 'Fin signalée, en attente de validation du client',
            travaux: i.rapport,
            evaluation: i.evaluation,
          }}
        />
      )}
      {dialogue}
      {toast}
    </div>
  )
}
