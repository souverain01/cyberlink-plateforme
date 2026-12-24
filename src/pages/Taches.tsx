import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { PRIORITES, STATUTS_TACHE, db, type Employe, type Tache } from '../lib/db'
import { dateFr, decaler, jour, maintenant, quandTexte } from '../lib/format'
import { EnvoiAnnonce } from '../components/EnvoiAnnonce'
import type { Destinataire } from '../lib/annonce'
import { Badge, Bouton, Carte, Champ, Kpi, Vide } from '../components/ui'
import { useConfirmation, useToast } from '../components/hooks'
import { aller, paramHash } from '../components/navigation'
import { inputCls } from '../lib/styles'
import { tonTache } from '../lib/statuts'

type Brouillon = Omit<Tache, 'id' | 'employeId'> & { id?: number; employeId: number | '' }

/** Lundi de la semaine qui contient la date. */
function lundi(d: string): string {
  const j = new Date(`${d}T12:00`).getDay() // 0 = dimanche
  return decaler(d, { jours: -((j + 6) % 7) })
}

const COULEUR_PRIORITE = { Normale: 'border-l-sky-400', Haute: 'border-l-amber-400', Urgente: 'border-l-rose-500' }

/** Tâches de l'équipe et planning de la semaine (tâches, interventions et rendez-vous de chacun). */
export default function Taches() {
  const [semaine, setSemaine] = useState(() => lundi(jour()))
  const param = paramHash()
  const employes = useLiveQuery(() => db.employes.orderBy('nom').toArray(), []) ?? []
  const fin = decaler(semaine, { jours: 6 })
  const taches = useLiveQuery(() => db.taches.toArray(), [])
  const interventions =
    useLiveQuery(() => db.interventions.where('date').between(semaine, fin, true, true).toArray(), [semaine, fin]) ?? []
  const rdvs =
    useLiveQuery(() => db.rendezvous.where('date').between(semaine, fin, true, true).toArray(), [semaine, fin]) ?? []
  if (!taches) return null

  const jours = Array.from({ length: 7 }, (_, i) => decaler(semaine, { jours: i }))
  const ouvertes = taches.filter((t) => !['Terminée', 'Annulée'].includes(t.statut))
  const enRetard = ouvertes.filter((t) => t.date && t.date < jour())
  const existant = taches.find((t) => t.id === Number(param))
  const initial: Brouillon = existant ?? {
    titre: '',
    description: '',
    // « nouvelle-<employé>-<date> » : clic sur « + tâche » dans le planning.
    employeId: param.startsWith('nouvelle-') ? Number(param.split('-')[1]) : '',
    date: param.startsWith('nouvelle-') ? param.split('-').slice(2).join('-') : jour(),
    heure: '',
    lieu: '',
    priorite: 'Normale',
    statut: 'À faire',
    compteRendu: '',
    creeLe: jour(),
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        <Kpi label="Tâches en cours ou à faire" valeur={String(ouvertes.length)} />
        <Kpi label="En retard" valeur={String(enRetard.length)} alerte={enRetard.length > 0} />
        <Kpi
          label="Terminées cette semaine"
          valeur={String(taches.filter((t) => t.statut === 'Terminée' && t.date >= semaine && t.date <= fin).length)}
        />
        <Kpi label="Membres de l'équipe" valeur={String(employes.length)} />
      </div>

      <Carte>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-titre text-xl">
            Planning du {dateFr(semaine)} au {dateFr(fin)}
          </h2>
          <div className="flex gap-1">
            <Bouton
              variante="doux"
              aria-label="Semaine précédente"
              onClick={() => setSemaine(decaler(semaine, { jours: -7 }))}
            >
              <ChevronLeft className="size-5" />
            </Bouton>
            <Bouton variante="doux" onClick={() => setSemaine(lundi(jour()))}>
              Cette semaine
            </Bouton>
            <Bouton
              variante="doux"
              aria-label="Semaine suivante"
              onClick={() => setSemaine(decaler(semaine, { jours: 7 }))}
            >
              <ChevronRight className="size-5" />
            </Bouton>
          </div>
        </div>
        {employes.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] table-fixed border-separate border-spacing-1 text-sm">
              <thead>
                <tr>
                  <th className="w-36 text-left text-muet">Équipe</th>
                  {jours.map((d) => (
                    <th
                      key={d}
                      className={`rounded-lg py-1 font-semibold capitalize ${d === jour() ? 'bg-marque text-white' : 'text-muet'}`}
                    >
                      {new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {employes.map((e) => (
                  <tr key={e.id}>
                    <td className="align-top">
                      <b className="block truncate">{e.nom}</b>
                      <small className="text-muet">{e.poste}</small>
                    </td>
                    {jours.map((d) => {
                      const ts = taches.filter((t) => t.employeId === e.id && t.date === d)
                      const is = interventions.filter((i) => i.date === d && i.technicienIds.includes(e.id))
                      const rs = rdvs.filter((r) => r.date === d && r.technicienId === e.id)
                      return (
                        <td key={d} className="group h-20 rounded-lg bg-carte p-1 align-top">
                          <div className="space-y-1">
                            {ts.map((t) => (
                              <motion.a
                                key={`t${t.id}`}
                                href={`#gestion/taches/${t.id}`}
                                layout
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className={`block truncate rounded-md border-l-4 bg-fond px-1.5 py-1 text-xs shadow-sm ${COULEUR_PRIORITE[t.priorite]} ${t.statut === 'Terminée' ? 'text-muet line-through' : ''}`}
                                title={`${t.titre} — ${t.statut}`}
                              >
                                {t.heure && <b>{t.heure} </b>}
                                {t.titre}
                              </motion.a>
                            ))}
                            {is.map((i) => (
                              <a
                                key={`i${i.id}`}
                                href={`#gestion/interventions/${i.id}`}
                                className="block truncate rounded-md bg-violet-500/15 px-1.5 py-1 text-xs text-violet-700 dark:text-violet-300"
                                title={`Intervention : ${i.titre}`}
                              >
                                🔧 {i.heure && `${i.heure} `}
                                {i.titre}
                              </a>
                            ))}
                            {rs.map((r) => (
                              <a
                                key={`r${r.id}`}
                                href={`#gestion/rendezvous/${r.id}`}
                                className="block truncate rounded-md bg-emerald-500/15 px-1.5 py-1 text-xs text-emerald-700 dark:text-emerald-300"
                                title={`Rendez-vous : ${r.objet}`}
                              >
                                📅 {r.heure && `${r.heure} `}
                                {r.objet}
                              </a>
                            ))}
                            <a
                              href={`#gestion/taches/nouvelle-${e.id}-${d}`}
                              className="block rounded-md text-center text-xs text-muet opacity-0 group-hover:opacity-100 hover:bg-fond focus:opacity-100"
                            >
                              + tâche
                            </a>
                          </div>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 flex flex-wrap gap-4 text-xs text-muet">
              <span>Bord de couleur : priorité normale, haute, urgente</span>
              <span className="text-violet-600">🔧 intervention</span>
              <span className="text-emerald-600">📅 rendez-vous</span>
            </p>
          </div>
        ) : (
          <Vide>Ajoutez d'abord les membres de l'équipe dans « Employés et techniciens ».</Vide>
        )}
      </Carte>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <EditeurTache
          key={existant ? `fiche-${existant.id}` : `nouveau-${param}`}
          initial={initial}
          employes={employes}
        />
        <Carte titre={`Tâches à suivre (${ouvertes.length})`}>
          {ouvertes.length ? (
            <ul className="divide-y divide-ligne">
              {[...ouvertes]
                .sort((a, b) => (a.date || '9').localeCompare(b.date || '9'))
                .map((t) => (
                  <li key={t.id}>
                    <a href={`#gestion/taches/${t.id}`} className="flex items-start justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <b className="block truncate">{t.titre}</b>
                        <small className="text-muet">
                          {t.employeId ? (employes.find((e) => e.id === t.employeId)?.nom ?? '—') : 'Disponible'} ·{' '}
                          {t.date ? dateFr(t.date) : 'sans date'}
                          {t.priorite && t.priorite !== 'Normale' && ` · ${t.priorite}`}
                        </small>
                      </span>
                      <Badge ton={tonTache(t)}>{t.date && t.date < jour() ? 'En retard' : t.statut}</Badge>
                    </a>
                  </li>
                ))}
            </ul>
          ) : (
            <Vide>Aucune tâche en cours. 👍</Vide>
          )}
        </Carte>
      </div>
    </div>
  )
}

function EditeurTache({ initial, employes }: { initial: Brouillon; employes: Employe[] }) {
  const [t, setT] = useState<Brouillon>(initial)
  const clients = useLiveQuery(() => db.clients.orderBy('nom').toArray(), []) ?? []
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()
  const maj = (c: Partial<Brouillon>) => setT({ ...t, ...c })

  async function enregistrer(maj: Partial<Brouillon> = {}): Promise<Tache | undefined> {
    const v = { ...t, ...maj }
    if (v.employeId === '') {
      afficher('Choisissez à qui confier la tâche, ou laissez-la disponible')
      return
    }
    const donnees = { ...v } as Tache
    if (v.id !== undefined) await db.taches.put(donnees)
    else {
      donnees.id = await db.taches.add(donnees)
      aller('taches', donnees.id)
    }
    setT(donnees)
    afficher('Tâche enregistrée')
    return donnees
  }

  /** Envoi au membre : alerte dans son espace membre, puis message WhatsApp prêt. */
  async function envoyerAnnonce(): Promise<Destinataire[] | undefined> {
    const v = await enregistrer({ annonceLe: maintenant() })
    if (!v) return
    const e = employes.find((x) => x.id === v.employeId)
    const client = v.clientId ? await db.clients.get(v.clientId) : undefined
    if (!e?.telephone) return []
    return [
      {
        nom: `${e.poste || 'Membre'} : ${e.nom}`,
        telephone: e.telephone,
        message: [
          `Bonjour ${e.prenom || e.nom}, tâche confiée${v.priorite !== 'Normale' ? ` (priorité ${v.priorite.toLowerCase()})` : ''} :`,
          `• ${v.titre}`,
          ...(v.date ? [`• Quand : ${quandTexte(v.date, v.heure)}`] : []),
          ...(v.lieu ? [`• Lieu : ${v.lieu}`] : []),
          ...(client ? [`• Client : ${client.nom}${client.telephone ? ` — ${client.telephone}` : ''}`] : []),
          ...(v.description ? [`• Consignes : ${v.description}`] : []),
          `Compte rendu dans votre espace membre : ${location.origin}${location.pathname}#/membre`,
        ].join('\n'),
      },
    ]
  }

  return (
    <div>
      <Carte titre={t.id !== undefined ? 'Tâche' : 'Nouvelle tâche'}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void enregistrer()
          }}
        >
          <Champ label="Tâche">
            <input
              required
              className={inputCls}
              value={t.titre}
              placeholder="ex. Poser 4 caméras chez M. Kouassi"
              onChange={(e) => maj({ titre: e.target.value })}
            />
          </Champ>
          <Champ label="Confiée à">
            <select
              required
              className={inputCls}
              value={t.employeId}
              onChange={(e) => maj({ employeId: Number(e.target.value) })}
            >
              <option value="" disabled>
                Choisir un membre de l'équipe
              </option>
              <option value={0}>Personne : tâche disponible, un technicien la prendra</option>
              {employes.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nom}
                </option>
              ))}
            </select>
          </Champ>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Champ label="Date">
              <input type="date" className={inputCls} value={t.date} onChange={(e) => maj({ date: e.target.value })} />
            </Champ>
            <Champ label="Heure (facultatif)">
              <input
                type="time"
                className={inputCls}
                value={t.heure}
                onChange={(e) => maj({ heure: e.target.value })}
              />
            </Champ>
            <Champ label="Priorité">
              <select
                className={inputCls}
                value={t.priorite}
                onChange={(e) => maj({ priorite: e.target.value as Tache['priorite'] })}
              >
                {PRIORITES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </Champ>
            <Champ label="Statut">
              <select
                className={inputCls}
                value={t.statut}
                onChange={(e) => maj({ statut: e.target.value as Tache['statut'] })}
              >
                {STATUTS_TACHE.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Champ>
          </div>
          <Champ label="Lieu (facultatif)">
            <input className={inputCls} value={t.lieu} onChange={(e) => maj({ lieu: e.target.value })} />
          </Champ>
          <Champ label="Client concerné (facultatif)">
            <select
              className={inputCls}
              value={t.clientId ?? ''}
              onChange={(e) => maj({ clientId: e.target.value ? Number(e.target.value) : undefined })}
            >
              <option value="">Aucun</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                </option>
              ))}
            </select>
          </Champ>
          <Champ label="Consignes">
            <textarea
              rows={3}
              className={inputCls}
              value={t.description}
              onChange={(e) => maj({ description: e.target.value })}
            />
          </Champ>
          {t.compteRendu && (
            <div className="mb-3 rounded-xl bg-marque-doux p-3 text-sm">
              <b className="block text-marque">Compte rendu du membre</b>
              <p className="whitespace-pre-line">{t.compteRendu}</p>
            </div>
          )}
          {!['Terminée', 'Annulée'].includes(t.statut) && t.employeId !== 0 && (
            <EnvoiAnnonce
              libelle={`Envoyer à ${employes.find((e) => e.id === t.employeId)?.nom ?? 'la personne'}`}
              dejaEnvoyeLe={t.annonceLe}
              envoyer={envoyerAnnonce}
              destinataires={1}
              manque={
                t.employeId === '' ? 'Choisissez à qui confier la tâche.' : !t.titre.trim() ? 'Écrivez la tâche.' : ''
              }
            />
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Bouton>Enregistrer</Bouton>
            {t.id !== undefined && (
              <>
                <Bouton type="button" variante="doux" onClick={() => aller('taches')}>
                  Nouvelle tâche
                </Bouton>
                <Bouton
                  type="button"
                  variante="danger"
                  onClick={() =>
                    demander('Supprimer cette tâche ?', async () => {
                      await db.taches.delete(t.id!)
                      aller('taches')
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
