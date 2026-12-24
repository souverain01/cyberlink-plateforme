import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Retour } from '../lib/db'
import { dateFr, jour, lienWhatsapp } from '../lib/format'
import { Badge, Bouton, Carte, Champ, Etoiles, Kpi, Vide } from '../components/ui'
import { ChoixClient } from '../components/ChoixClient'
import { useConfirmation, useToast } from '../components/hooks'
import { aller, paramHash } from '../components/navigation'
import { inputCls } from '../lib/styles'

type Brouillon = Omit<Retour, 'id'> & { id?: number }

export default function Retours() {
  const retours = useLiveQuery(() => db.retours.orderBy('date').reverse().toArray(), [])
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? []
  const interventions = useLiveQuery(() => db.interventions.toArray(), []) ?? []
  const [vue, setVue] = useState<'a-traiter' | 'tous'>('a-traiter')
  const param = paramHash()

  if (!retours) return null
  const moyenne = retours.length ? retours.reduce((s, r) => s + r.note, 0) / retours.length : 0
  const aTraiter = retours.filter((r) => !r.traite)
  const visibles = vue === 'tous' ? retours : aTraiter
  const repartition = [5, 4, 3, 2, 1].map((n) => ({ n, nb: retours.filter((r) => r.note === n).length }))

  const existant = retours.find((r) => r.id === Number(param))
  const intervention = param.startsWith('intervention-')
    ? interventions.find((i) => i.id === Number(param.slice(13)))
    : undefined
  const clientParam = param.startsWith('client-') ? Number(param.slice(7)) : intervention?.clientId
  const initial: Brouillon = existant ?? {
    clientId: clientParam,
    nom: clients.find((c) => c.id === clientParam)?.nom ?? '',
    note: 5,
    commentaire: '',
    date: jour(),
    interventionId: intervention?.id,
    source: 'Saisie',
    traite: false,
    publie: false,
    reponse: '',
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-4">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
          <Kpi
            label="Satisfaction moyenne"
            valeur={retours.length ? `${moyenne.toFixed(1)} / 5` : '—'}
            detail={`${retours.length} avis`}
          />
          <Kpi label="À traiter" valeur={String(aTraiter.length)} alerte={aTraiter.some((r) => r.note <= 2)} />
          <div className="rounded-xl border border-ligne bg-carte px-4 py-3 text-sm">
            {repartition.map(({ n, nb }) => (
              <div key={n} className="grid grid-cols-[28px_1fr_24px] items-center gap-2">
                <span>{n}★</span>
                <span
                  className="block h-2 min-w-0.5 rounded bg-amber-500"
                  style={{ width: `${retours.length ? (nb / retours.length) * 100 : 0}%` }}
                />
                <span className="text-right text-muet">{nb}</span>
              </div>
            ))}
          </div>
        </div>
        <Carte titre={vue === 'tous' ? 'Tous les avis' : 'Avis à traiter'}>
          <button
            className="mb-2 min-h-11 cursor-pointer text-sm font-semibold text-marque underline"
            onClick={() => setVue(vue === 'tous' ? 'a-traiter' : 'tous')}
          >
            {vue === 'tous' ? 'Voir seulement les avis à traiter' : `Voir tous les avis (${retours.length})`}
          </button>
          {visibles.length ? (
            <ul className="divide-y divide-ligne">
              {visibles.map((r) => (
                <li key={r.id}>
                  <a
                    href={`#gestion/retours/${r.id}`}
                    className={`block rounded-lg px-2 py-2.5 ${r.id === existant?.id ? 'bg-marque-doux' : 'hover:bg-carte'}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <b>{r.nom || 'Anonyme'}</b> <Etoiles note={r.note} />
                      </span>
                      <span className="flex gap-1">
                        {r.note <= 2 && !r.traite && <Badge ton="danger">Mécontent</Badge>}
                        {r.publie && <Badge ton="ok">Sur la vitrine</Badge>}
                        <Badge>{r.source === 'Site' ? 'Site' : 'Saisi'}</Badge>
                      </span>
                    </div>
                    {r.commentaire && <p className="mt-1 line-clamp-2 text-sm">{r.commentaire}</p>}
                    <small className="text-muet">{dateFr(r.date)}</small>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <Vide>{vue === 'tous' ? 'Aucun avis pour le moment.' : 'Tous les avis ont été traités. 👍'}</Vide>
          )}
        </Carte>
      </div>
      <EditeurRetour key={existant ? `fiche-${existant.id}` : `nouveau-${param}`} initial={initial} />
    </div>
  )
}

function EditeurRetour({ initial }: { initial: Brouillon }) {
  const [r, setR] = useState<Brouillon>(initial)
  const client = useLiveQuery(() => (r.clientId ? db.clients.get(r.clientId) : undefined), [r.clientId])
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()

  async function enregistrer() {
    const donnees = { ...r, nom: r.nom || client?.nom || '' } as Retour
    if (r.id !== undefined) await db.retours.put(donnees)
    else aller('retours', await db.retours.add(donnees))
    afficher('Avis enregistré')
  }

  return (
    <div>
      <Carte titre={r.id !== undefined ? 'Avis client' : 'Noter un avis'}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void enregistrer()
          }}
        >
          <Champ label="Client (facultatif)">
            <ChoixClient valeur={r.clientId ?? ''} changer={(clientId) => setR({ ...r, clientId })} />
          </Champ>
          <Champ label="Nom affiché">
            <input
              className={inputCls}
              value={r.nom}
              placeholder={client?.nom ?? 'Nom du client'}
              onChange={(e) => setR({ ...r, nom: e.target.value })}
            />
          </Champ>
          <div className="mb-3 text-sm text-muet">
            Note
            <div>
              <Etoiles note={r.note} choisir={(note) => setR({ ...r, note })} />
            </div>
          </div>
          <Champ label="Commentaire du client">
            <textarea
              rows={3}
              className={inputCls}
              value={r.commentaire}
              onChange={(e) => setR({ ...r, commentaire: e.target.value })}
            />
          </Champ>
          <Champ label="Date">
            <input
              type="date"
              className={inputCls}
              value={r.date}
              onChange={(e) => setR({ ...r, date: e.target.value })}
            />
          </Champ>
          <Champ label="Réponse ou action menée">
            <textarea
              rows={2}
              className={inputCls}
              value={r.reponse}
              placeholder="ex. Rappelé le client, technicien renvoyé gratuitement"
              onChange={(e) => setR({ ...r, reponse: e.target.value })}
            />
          </Champ>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={r.traite}
              onChange={(e) => setR({ ...r, traite: e.target.checked })}
            />
            Traité
          </label>
          <label className="mb-3 flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={r.publie}
              onChange={(e) => setR({ ...r, publie: e.target.checked })}
            />
            Afficher comme témoignage sur la vitrine
          </label>
          <div className="flex flex-wrap gap-2">
            <Bouton>Enregistrer</Bouton>
            {client?.telephone && (
              <a
                href={lienWhatsapp(client.telephone, `Bonjour ${client.nom}, merci pour votre retour. `)}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-11 items-center rounded-lg bg-marque-doux px-4 font-semibold text-marque"
              >
                Répondre sur WhatsApp
              </a>
            )}
            {r.interventionId !== undefined && (
              <Bouton type="button" variante="doux" onClick={() => aller('interventions', r.interventionId)}>
                Voir l'intervention
              </Bouton>
            )}
            {r.id !== undefined && (
              <>
                <Bouton type="button" variante="doux" onClick={() => aller('retours')}>
                  Nouvel avis
                </Bouton>
                <Bouton
                  type="button"
                  variante="danger"
                  onClick={() =>
                    demander('Supprimer cet avis ?', async () => {
                      await db.retours.delete(r.id!)
                      aller('retours')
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
