import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { INFOS_VITRINE_DEFAUT, STATUTS_RDV, db, type Client, type RendezVous as Rdv } from '../lib/db'
import { dateFr, decaler, jour, lienWhatsapp, nomDuJour } from '../lib/format'
import { tonRdv } from '../lib/statuts'
import { Badge, Bouton, Carte, Champ, Kpi, Vide } from '../components/ui'
import { ChoixClient } from '../components/ChoixClient'
import { useConfirmation, useToast } from '../components/hooks'
import { aller, paramHash } from '../components/navigation'
import { inputCls } from '../lib/styles'

type Brouillon = Omit<Rdv, 'id' | 'clientId'> & { id?: number; clientId: number | '' }

/** Message WhatsApp de rappel envoyé au client. */
async function rappeler(r: Rdv, c: Client) {
  const infos = { ...INFOS_VITRINE_DEFAUT, ...(await db.vitrine.get('site')) }
  const quand = `${nomDuJour(r.date).toLowerCase()}${r.heure ? ` à ${r.heure}` : ''}`
  open(
    lienWhatsapp(
      c.telephone,
      `Bonjour ${c.nom}, nous vous rappelons notre rendez-vous ${quand}${r.lieu ? ` (${r.lieu})` : ''} : ${r.objet}. Merci de nous confirmer votre présence.\n${infos.nom}`,
    ),
    '_blank',
  )
}

/** Agenda des rendez-vous avec les clients. */
export default function RendezVous() {
  const rdvs = useLiveQuery(() => db.rendezvous.orderBy('date').toArray(), [])
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? []
  const employes = useLiveQuery(() => db.employes.orderBy('nom').toArray(), []) ?? []
  const [historique, setHistorique] = useState(false)
  const param = paramHash()
  if (!rdvs) return null

  const client = (id: number) => clients.find((c) => c.id === id)
  const aujourdhui = jour()
  const aVenir = rdvs
    .filter((r) => r.date >= aujourdhui && !['Annulé', 'Effectué'].includes(r.statut))
    .sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure))
  const passes = rdvs
    .filter((r) => !aVenir.includes(r))
    .sort((a, b) => (b.date + b.heure).localeCompare(a.date + a.heure))
  const visibles = historique ? passes : aVenir
  const jours = [...new Set(visibles.map((r) => r.date))]

  const existant = rdvs.find((r) => r.id === Number(param))
  const initial: Brouillon = existant ?? {
    clientId: param.startsWith('client-') ? Number(param.slice(7)) : '',
    objet: '',
    date: aujourdhui,
    heure: '09:00',
    lieu: '',
    statut: 'Confirmé',
    note: '',
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-4">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
          <Kpi label="Aujourd'hui" valeur={String(aVenir.filter((r) => r.date === aujourdhui).length)} />
          <Kpi
            label="Cette semaine"
            valeur={String(aVenir.filter((r) => r.date <= decaler(aujourdhui, { jours: 7 })).length)}
          />
          <Kpi
            label="À confirmer"
            valeur={String(aVenir.filter((r) => r.statut === 'À confirmer').length)}
            alerte={aVenir.some((r) => r.statut === 'À confirmer')}
          />
        </div>
        <Carte titre={historique ? 'Rendez-vous passés ou annulés' : 'Prochains rendez-vous'}>
          <button
            className="mb-2 min-h-11 cursor-pointer text-sm font-semibold text-marque underline"
            onClick={() => setHistorique(!historique)}
          >
            {historique ? 'Voir les prochains rendez-vous' : `Voir l'historique (${passes.length})`}
          </button>
          {jours.length ? (
            jours.map((d) => (
              <div key={d} className="mb-3">
                <h3 className="mb-1 text-sm font-bold tracking-wide text-marque uppercase first-letter:uppercase">
                  {nomDuJour(d)}
                  {d !== aujourdhui && d !== decaler(aujourdhui, { jours: 1 }) ? '' : ` · ${dateFr(d)}`}
                </h3>
                <ul className="divide-y divide-ligne rounded-xl border border-ligne">
                  {visibles
                    .filter((r) => r.date === d)
                    .map((r) => {
                      const c = client(r.clientId)
                      return (
                        <li key={r.id} className={`p-3 ${r.id === existant?.id ? 'bg-marque-doux' : ''}`}>
                          <a href={`#gestion/rendezvous/${r.id}`} className="flex items-start justify-between gap-3">
                            <span className="flex min-w-0 gap-3">
                              <b className="w-12 flex-none font-titre text-lg tabular-nums">{r.heure || '—'}</b>
                              <span className="min-w-0">
                                <b className="block">{r.objet}</b>
                                <small className="block text-muet">
                                  {c?.nom ?? 'Client supprimé'}
                                  {r.lieu && ` · ${r.lieu}`}
                                  {r.technicienId && ` · ${employes.find((e) => e.id === r.technicienId)?.nom ?? ''}`}
                                </small>
                              </span>
                            </span>
                            <Badge ton={tonRdv(r.statut)}>{r.statut}</Badge>
                          </a>
                          {!historique && (
                            <div className="mt-2 flex flex-wrap gap-2 pl-15">
                              {r.statut === 'À confirmer' && (
                                <Bouton
                                  variante="doux"
                                  onClick={() => void db.rendezvous.update(r.id, { statut: 'Confirmé' })}
                                >
                                  Confirmer
                                </Bouton>
                              )}
                              {c?.telephone && (
                                <Bouton variante="doux" onClick={() => void rappeler(r, c)}>
                                  Rappel WhatsApp
                                </Bouton>
                              )}
                              {r.date <= aujourdhui && (
                                <Bouton
                                  variante="doux"
                                  onClick={() => void db.rendezvous.update(r.id, { statut: 'Effectué' })}
                                >
                                  Effectué
                                </Bouton>
                              )}
                            </div>
                          )}
                        </li>
                      )
                    })}
                </ul>
              </div>
            ))
          ) : (
            <Vide>{historique ? 'Aucun rendez-vous passé.' : 'Aucun rendez-vous prévu.'}</Vide>
          )}
        </Carte>
      </div>
      <EditeurRdv key={existant ? `fiche-${existant.id}` : `nouveau-${param}`} initial={initial} employes={employes} />
    </div>
  )
}

function EditeurRdv({ initial, employes }: { initial: Brouillon; employes: { id: number; nom: string }[] }) {
  const [r, setR] = useState<Brouillon>(initial)
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()
  const maj = (champs: Partial<Brouillon>) => setR({ ...r, ...champs })

  async function enregistrer() {
    if (!r.clientId) {
      afficher('Choisissez un client')
      return
    }
    const donnees = { ...r } as Rdv
    if (r.id !== undefined) await db.rendezvous.put(donnees)
    else aller('rendezvous', await db.rendezvous.add(donnees))
    afficher('Rendez-vous enregistré')
  }

  return (
    <div>
      <Carte titre={r.id !== undefined ? 'Rendez-vous' : 'Nouveau rendez-vous'}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void enregistrer()
          }}
        >
          <Champ label="Client">
            <ChoixClient valeur={r.clientId} changer={(clientId) => maj({ clientId })} />
          </Champ>
          <Champ label="Objet">
            <input
              required
              className={inputCls}
              value={r.objet}
              placeholder="ex. Visite technique, présentation du devis…"
              onChange={(e) => maj({ objet: e.target.value })}
            />
          </Champ>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Champ label="Date">
              <input
                type="date"
                required
                className={inputCls}
                value={r.date}
                onChange={(e) => maj({ date: e.target.value })}
              />
            </Champ>
            <Champ label="Heure">
              <input
                type="time"
                className={inputCls}
                value={r.heure}
                onChange={(e) => maj({ heure: e.target.value })}
              />
            </Champ>
          </div>
          <Champ label="Lieu">
            <input
              className={inputCls}
              value={r.lieu}
              placeholder="Chez le client, à nos bureaux, en visio…"
              onChange={(e) => maj({ lieu: e.target.value })}
            />
          </Champ>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Champ label="Statut">
              <select
                className={inputCls}
                value={r.statut}
                onChange={(e) => maj({ statut: e.target.value as Rdv['statut'] })}
              >
                {STATUTS_RDV.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Champ>
            <Champ label="Avec (facultatif)">
              <select
                className={inputCls}
                value={r.technicienId ?? ''}
                onChange={(e) => maj({ technicienId: e.target.value ? Number(e.target.value) : undefined })}
              >
                <option value="">Personne en particulier</option>
                {employes.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nom}
                  </option>
                ))}
              </select>
            </Champ>
          </div>
          <Champ label="Note interne (jamais montrée au client)">
            <textarea rows={2} className={inputCls} value={r.note} onChange={(e) => maj({ note: e.target.value })} />
          </Champ>
          <div className="flex flex-wrap gap-2">
            <Bouton>Enregistrer</Bouton>
            {r.id !== undefined && (
              <>
                <Bouton type="button" variante="doux" onClick={() => aller('rendezvous')}>
                  Nouveau rendez-vous
                </Bouton>
                <Bouton
                  type="button"
                  variante="danger"
                  onClick={() =>
                    demander('Supprimer ce rendez-vous ?', async () => {
                      await db.rendezvous.delete(r.id!)
                      aller('rendezvous')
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
      {dialogue}
      {toast}
    </div>
  )
}
