import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { STATUTS_PROJET, db, type Projet } from '../lib/db'
import { dateFr, fcfa, jour, numeroRapport } from '../lib/format'
import { RapportFinImprimable } from '../components/RapportFin'
import { tonProjet } from '../lib/statuts'
import { Badge, Bouton, Carte, Champ, Kpi, Vide } from '../components/ui'
import { ChoixClient } from '../components/ChoixClient'
import { useConfirmation, useToast } from '../components/hooks'
import { aller, paramHash } from '../components/navigation'
import { inputCls } from '../lib/styles'

type Brouillon = Omit<Projet, 'id' | 'clientId'> & { id?: number; clientId: number | '' }

/** Barre d'avancement d'un projet (0 à 100 %). */
export function Avancement({ valeur }: { valeur: number }) {
  const v = Math.max(0, Math.min(100, valeur || 0))
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-carte">
        <div
          className="h-full rounded-full bg-gradient-to-r from-marque to-accent transition-[width] duration-700"
          style={{ width: `${v}%` }}
        />
      </div>
      <span className="w-10 text-right text-sm font-semibold tabular-nums">{v}%</span>
    </div>
  )
}

/** Projets des clients : suivi de l'avancement, visible par chaque client dans son espace. */
export default function Projets() {
  const projets = useLiveQuery(() => db.projets.toArray(), [])
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? []
  const [filtre, setFiltre] = useState<'actifs' | 'tous'>('actifs')
  const param = paramHash()
  if (!projets) return null

  const nomClient = (id: number) => clients.find((c) => c.id === id)?.nom ?? 'Client supprimé'
  const actifs = projets.filter((p) => !['Terminé', 'Annulé'].includes(p.statut))
  const visibles = (filtre === 'actifs' ? actifs : projets).sort(
    (a, b) => a.statut.localeCompare(b.statut) || (b.dateDebut || '').localeCompare(a.dateDebut || ''),
  )
  const enCours = projets.filter((p) => p.statut === 'En cours')
  const enRetard = actifs.filter((p) => p.dateFin && p.dateFin < jour())

  const existant = projets.find((p) => p.id === Number(param))
  const initial: Brouillon = existant ?? {
    clientId: param.startsWith('client-') ? Number(param.slice(7)) : '',
    titre: '',
    description: '',
    statut: 'En étude',
    avancement: 0,
    dateDebut: jour(),
    dateFin: '',
    montant: 0,
    note: '',
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-4">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
          <Kpi label="Projets en cours" valeur={String(enCours.length)} />
          <Kpi label="Projets actifs" valeur={String(actifs.length)} detail="en étude, en cours ou en pause" />
          <Kpi
            label="En retard"
            valeur={String(enRetard.length)}
            alerte={enRetard.length > 0}
            detail="date de fin dépassée"
          />
        </div>
        <Carte titre={filtre === 'actifs' ? 'Projets actifs' : 'Tous les projets'}>
          <button
            className="mb-2 min-h-11 cursor-pointer text-sm font-semibold text-marque underline"
            onClick={() => setFiltre(filtre === 'actifs' ? 'tous' : 'actifs')}
          >
            {filtre === 'actifs' ? `Voir tous les projets (${projets.length})` : 'Voir seulement les projets actifs'}
          </button>
          {visibles.length ? (
            <ul className="divide-y divide-ligne">
              {visibles.map((p) => (
                <li key={p.id}>
                  <a
                    href={`#gestion/projets/${p.id}`}
                    className={`block rounded-lg px-2 py-3 ${p.id === existant?.id ? 'bg-marque-doux' : 'hover:bg-carte'}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <b className="block">{p.titre}</b>
                        <small className="block text-muet">
                          {nomClient(p.clientId)}
                          {p.dateFin && ` · fin prévue le ${dateFr(p.dateFin)}`}
                        </small>
                      </span>
                      <Badge ton={tonProjet(p.statut)}>{p.statut}</Badge>
                    </div>
                    <div className="mt-2">
                      <Avancement valeur={p.avancement} />
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <Vide>{projets.length ? 'Aucun projet actif.' : 'Aucun projet enregistré.'}</Vide>
          )}
        </Carte>
      </div>
      <EditeurProjet key={existant ? `fiche-${existant.id}` : `nouveau-${param}`} initial={initial} />
    </div>
  )
}

function EditeurProjet({ initial }: { initial: Brouillon }) {
  const [p, setP] = useState<Brouillon>(initial)
  const [rapportOuvert, setRapportOuvert] = useState(false)
  const client = useLiveQuery(() => (p.clientId ? db.clients.get(p.clientId) : undefined), [p.clientId])
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()
  const maj = (champs: Partial<Brouillon>) => setP({ ...p, ...champs })

  async function enregistrer() {
    if (!p.clientId) {
      afficher('Choisissez un client')
      return
    }
    // Un projet terminé est forcément à 100 %.
    const donnees = { ...p, avancement: p.statut === 'Terminé' ? 100 : p.avancement } as Projet
    if (p.id !== undefined) await db.projets.put(donnees)
    else aller('projets', await db.projets.add(donnees))
    afficher('Projet enregistré')
  }

  return (
    <div>
      <Carte titre={p.id !== undefined ? 'Projet' : 'Nouveau projet'}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void enregistrer()
          }}
        >
          <Champ label="Client">
            <ChoixClient valeur={p.clientId} changer={(clientId) => maj({ clientId })} />
          </Champ>
          <Champ label="Titre du projet">
            <input
              required
              className={inputCls}
              value={p.titre}
              placeholder="ex. Installation vidéosurveillance du magasin"
              onChange={(e) => maj({ titre: e.target.value })}
            />
          </Champ>
          <Champ label="Description (visible par le client)">
            <textarea
              rows={3}
              className={inputCls}
              value={p.description}
              onChange={(e) => maj({ description: e.target.value })}
            />
          </Champ>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Champ label="Statut">
              <select
                className={inputCls}
                value={p.statut}
                onChange={(e) => maj({ statut: e.target.value as Projet['statut'] })}
              >
                {STATUTS_PROJET.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Champ>
            <Champ label="Montant (F)">
              <input
                type="number"
                min={0}
                className={inputCls}
                value={p.montant || ''}
                onChange={(e) => maj({ montant: Number(e.target.value) || 0 })}
              />
            </Champ>
            <Champ label="Début">
              <input
                type="date"
                className={inputCls}
                value={p.dateDebut}
                onChange={(e) => maj({ dateDebut: e.target.value })}
              />
            </Champ>
            <Champ label="Fin prévue">
              <input
                type="date"
                className={inputCls}
                value={p.dateFin}
                onChange={(e) => maj({ dateFin: e.target.value })}
              />
            </Champ>
          </div>
          <Champ label={`Avancement : ${p.statut === 'Terminé' ? 100 : p.avancement} %`}>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              className="h-11 w-full accent-[var(--color-marque)]"
              value={p.statut === 'Terminé' ? 100 : p.avancement}
              disabled={p.statut === 'Terminé'}
              onChange={(e) => maj({ avancement: Number(e.target.value) })}
            />
          </Champ>
          <Champ label="Note interne (jamais montrée au client)">
            <textarea rows={2} className={inputCls} value={p.note} onChange={(e) => maj({ note: e.target.value })} />
          </Champ>
          {p.montant > 0 && <p className="mb-3 text-sm text-muet">Montant du projet : {fcfa(p.montant)}</p>}
          <div className="flex flex-wrap gap-2">
            <Bouton>Enregistrer</Bouton>
            {p.id !== undefined && (
              <>
                {p.statut === 'Terminé' && (
                  <Bouton type="button" onClick={() => setRapportOuvert(true)}>
                    Imprimer le rapport de fin de travaux
                  </Bouton>
                )}
                <Bouton type="button" variante="doux" onClick={() => aller('projets')}>
                  Nouveau projet
                </Bouton>
                <Bouton
                  type="button"
                  variante="danger"
                  onClick={() =>
                    demander('Supprimer ce projet ?', async () => {
                      await db.projets.delete(p.id!)
                      aller('projets')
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
      {rapportOuvert && client && p.id !== undefined && (
        <RapportFinImprimable
          fermer={() => setRapportOuvert(false)}
          r={{
            numero: numeroRapport(p.id, p.dateFin || p.dateDebut),
            client,
            objet: p.titre,
            nature: 'Projet',
            lieu: client.adresse,
            intervenants: [],
            debut: p.dateDebut || undefined,
            fin: p.dateFin || undefined,
            statut: 'Terminé (100 %)',
            travaux: p.description,
            autres: p.montant > 0 ? [['Montant du projet', fcfa(p.montant)]] : undefined,
            signataire: 'Pour Cyberlink Afrique',
          }}
        />
      )}
      {dialogue}
      {toast}
    </div>
  )
}
