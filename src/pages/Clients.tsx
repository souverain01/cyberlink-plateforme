import { useState, type FormEvent, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, totalDevis, type Client } from '../lib/db'
import { dateFr, fcfa, jour, lienWhatsapp, texte } from '../lib/format'
import { Badge, Bouton, Carte, Champ, Etoiles, Vide } from '../components/ui'
import { useConfirmation, useToast } from '../components/hooks'
import { CartePosition } from '../components/Localisation'
import { aller, paramHash } from '../components/navigation'
import { inputCls } from '../lib/styles'
import { tonDevis, tonIntervention, tonProjet, tonRdv } from '../lib/statuts'
import { codeLisible, lienEspace, nouveauCode } from '../lib/espaceClient'
import { Avancement } from './Projets'
import { doublonClient } from '../lib/unicite'

export default function Clients() {
  const clients = useLiveQuery(() => db.clients.orderBy('nom').toArray(), []) ?? []
  const [recherche, setRecherche] = useState('')
  const [enEdition, setEnEdition] = useState<Client | null>(null)
  const [erreur, setErreur] = useState('')
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()
  const ficheId = Number(paramHash()) || null
  const fiche = clients.find((c) => c.id === ficheId)

  async function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const donnees = {
      nom: texte(f.get('nom')),
      telephone: texte(f.get('telephone')),
      email: texte(f.get('email')),
      adresse: texte(f.get('adresse')),
      note: texte(f.get('note')),
    }
    // Une adresse e-mail et un numéro de téléphone ne servent qu'à une seule fiche client.
    const doublon = await doublonClient(donnees.email, donnees.telephone, enEdition?.id)
    setErreur(doublon)
    if (doublon) return
    if (enEdition) await db.clients.update(enEdition.id, donnees)
    else aller('clients', await db.clients.add({ ...donnees, creeLe: jour() }))
    form.reset()
    setEnEdition(null)
    afficher('Client enregistré')
  }

  const q = recherche.toLowerCase()
  const visibles = clients.filter(
    (c) => c.nom.toLowerCase().includes(q) || c.telephone.includes(q) || c.adresse.toLowerCase().includes(q),
  )
  const c = enEdition

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
      <div className="space-y-6">
        <Carte titre={`Clients (${clients.length})`}>
          <input
            className={`${inputCls} mb-3`}
            placeholder="Rechercher par nom, téléphone ou adresse"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
          />
          {visibles.length ? (
            <ul className="divide-y divide-ligne">
              {visibles.map((x) => (
                <li key={x.id}>
                  <a
                    href={`#gestion/clients/${x.id}`}
                    className={`flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 py-2 ${x.id === ficheId ? 'bg-marque-doux' : 'hover:bg-carte'}`}
                  >
                    <span className="min-w-0">
                      <b className="block truncate">{x.nom}</b>
                      <small className="text-muet">{x.telephone || 'Pas de téléphone'}</small>
                    </span>
                    <span className="text-muet">›</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <Vide>{clients.length ? 'Aucun client trouvé.' : 'Aucun client enregistré.'}</Vide>
          )}
        </Carte>
        <Carte titre={c ? 'Modifier le client' : 'Nouveau client'}>
          <form key={c?.id ?? 'nouveau'} onSubmit={enregistrer}>
            <Champ label="Nom ou entreprise">
              <input name="nom" required className={inputCls} defaultValue={c?.nom} />
            </Champ>
            <div className="grid gap-x-3 sm:grid-cols-2">
              <Champ label="Téléphone / WhatsApp">
                <input name="telephone" type="tel" className={inputCls} defaultValue={c?.telephone} />
              </Champ>
              <Champ label="E-mail">
                <input name="email" type="email" className={inputCls} defaultValue={c?.email} />
              </Champ>
            </div>
            <Champ label="Adresse">
              <input name="adresse" className={inputCls} defaultValue={c?.adresse} />
            </Champ>
            <Champ label="Note">
              <textarea name="note" rows={2} className={inputCls} defaultValue={c?.note} />
            </Champ>
            {erreur && (
              <p role="alert" className="mb-3 text-sm text-danger">
                {erreur}
              </p>
            )}
            <div className="flex gap-2">
              {c && (
                <Bouton
                  type="button"
                  variante="doux"
                  className="flex-1"
                  onClick={() => {
                    setEnEdition(null)
                    setErreur('')
                  }}
                >
                  Annuler
                </Bouton>
              )}
              <Bouton className="flex-1">{c ? 'Enregistrer' : 'Ajouter'}</Bouton>
            </div>
          </form>
        </Carte>
      </div>
      <div>
        {fiche ? (
          <FicheClient
            client={fiche}
            modifier={() => {
              setEnEdition(fiche)
              scrollTo(0, document.body.scrollHeight)
            }}
            supprimer={() =>
              demander(`Supprimer le client « ${fiche.nom} » ? Son historique reste enregistré.`, async () => {
                await db.clients.delete(fiche.id)
                aller('clients')
              })
            }
          />
        ) : (
          <Carte titre="Fiche client">
            <Vide>Choisissez un client dans la liste pour voir ses devis, interventions, maintenances et avis.</Vide>
          </Carte>
        )}
      </div>
      {dialogue}
      {toast}
    </div>
  )
}

function FicheClient({ client, modifier, supprimer }: { client: Client; modifier: () => void; supprimer: () => void }) {
  const id = client.id
  const devis = useLiveQuery(() => db.devis.where('clientId').equals(id).reverse().sortBy('date'), [id]) ?? []
  const interventions =
    useLiveQuery(() => db.interventions.where('clientId').equals(id).reverse().sortBy('date'), [id]) ?? []
  const contrats = useLiveQuery(() => db.contrats.where('clientId').equals(id).toArray(), [id]) ?? []
  const retours = useLiveQuery(() => db.retours.where('clientId').equals(id).reverse().sortBy('date'), [id]) ?? []
  const projets = useLiveQuery(() => db.projets.where('clientId').equals(id).toArray(), [id]) ?? []
  const rdvs = useLiveQuery(() => db.rendezvous.where('clientId').equals(id).reverse().sortBy('date'), [id]) ?? []
  const accepte = devis.filter((d) => d.statut === 'Accepté').reduce((s, d) => s + totalDevis(d), 0)

  return (
    <div className="space-y-4">
      <Carte>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-titre text-2xl">{client.nom}</h2>
            <p className="text-muet">
              {[client.telephone, client.email, client.adresse].filter(Boolean).join(' · ') || 'Aucune coordonnée'}
            </p>
            {client.note && <p className="mt-1 text-sm whitespace-pre-line">{client.note}</p>}
            <p className="mt-1 text-sm text-muet">
              Client depuis le {dateFr(client.creeLe)} · Devis acceptés : {fcfa(accepte)}
            </p>
          </div>
          <div className="flex flex-wrap gap-1">
            {client.telephone && (
              <a
                href={lienWhatsapp(client.telephone)}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-11 items-center rounded-lg bg-marque-doux px-4 font-semibold text-marque"
              >
                WhatsApp
              </a>
            )}
            <Bouton variante="doux" onClick={modifier}>
              Modifier
            </Bouton>
            <Bouton variante="danger" onClick={supprimer}>
              Supprimer
            </Bouton>
          </div>
        </div>
        <div className="mt-4">
          {client.position ? (
            <CartePosition position={client.position} nom={client.nom} compacte />
          ) : (
            <p className="text-sm text-muet">
              Pas encore de localisation : le client peut la partager depuis son espace client.
            </p>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Bouton onClick={() => aller('devis', `client-${id}`)}>Nouveau devis</Bouton>
          <Bouton variante="doux" onClick={() => aller('projets', `client-${id}`)}>
            Nouveau projet
          </Bouton>
          <Bouton variante="doux" onClick={() => aller('rendezvous', `client-${id}`)}>
            Rendez-vous
          </Bouton>
          <Bouton variante="doux" onClick={() => aller('interventions', `client-${id}`)}>
            Nouvelle intervention
          </Bouton>
          <Bouton variante="doux" onClick={() => aller('maintenance', `client-${id}`)}>
            Contrat de maintenance
          </Bouton>
          <Bouton variante="doux" onClick={() => aller('retours', `client-${id}`)}>
            Noter un avis
          </Bouton>
        </div>
      </Carte>

      <AccesEspace client={client} />

      <Carte titre={`Projets (${projets.length})`}>
        {projets.length ? (
          <ul className="divide-y divide-ligne">
            {projets.map((p) => (
              <li key={p.id}>
                <a href={`#gestion/projets/${p.id}`} className="block rounded-lg px-1 py-2 hover:bg-carte">
                  <span className="flex items-center justify-between gap-3">
                    <b>{p.titre}</b>
                    <Badge ton={tonProjet(p.statut)}>{p.statut}</Badge>
                  </span>
                  <Avancement valeur={p.avancement} />
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <Vide>Aucun projet.</Vide>
        )}
      </Carte>

      <Carte titre={`Rendez-vous (${rdvs.length})`}>
        {rdvs.length ? (
          <ul className="divide-y divide-ligne">
            {rdvs.map((r) => (
              <Ligne key={r.id} lien={`#gestion/rendezvous/${r.id}`}>
                <span>
                  <b>{r.objet}</b>
                  <small className="block text-muet">
                    {dateFr(r.date)}
                    {r.heure && ` à ${r.heure}`}
                    {r.lieu && ` · ${r.lieu}`}
                  </small>
                </span>
                <Badge ton={tonRdv(r.statut)}>{r.statut}</Badge>
              </Ligne>
            ))}
          </ul>
        ) : (
          <Vide>Aucun rendez-vous.</Vide>
        )}
      </Carte>

      <Carte titre={`Devis (${devis.length})`}>
        {devis.length ? (
          <ul className="divide-y divide-ligne">
            {devis.map((d) => (
              <Ligne key={d.id} lien={`#gestion/devis/${d.id}`}>
                <span>
                  <b>{d.numero}</b> · {d.objet || 'Sans objet'}
                  <small className="block text-muet">{dateFr(d.date)}</small>
                </span>
                <span className="text-right">
                  <span className="block tabular-nums">{fcfa(totalDevis(d))}</span>
                  <Badge ton={tonDevis(d.statut)}>{d.statut}</Badge>
                </span>
              </Ligne>
            ))}
          </ul>
        ) : (
          <Vide>Aucun devis.</Vide>
        )}
      </Carte>

      <Carte titre={`Interventions (${interventions.length})`}>
        {interventions.length ? (
          <ul className="divide-y divide-ligne">
            {interventions.map((i) => (
              <Ligne key={i.id} lien={`#gestion/interventions/${i.id}`}>
                <span>
                  <b>{i.titre}</b>
                  <small className="block text-muet">
                    {i.type} · {i.date ? dateFr(i.date) : 'Date à fixer'}
                  </small>
                </span>
                <Badge ton={tonIntervention(i.statut)}>{i.statut}</Badge>
              </Ligne>
            ))}
          </ul>
        ) : (
          <Vide>Aucune intervention.</Vide>
        )}
      </Carte>

      <Carte titre={`Maintenances (${contrats.length})`}>
        {contrats.length ? (
          <ul className="divide-y divide-ligne">
            {contrats.map((m) => (
              <Ligne key={m.id} lien={`#gestion/maintenance/${m.id}`}>
                <span>
                  <b>{m.equipement}</b>
                  <small className="block text-muet">Tous les {m.frequenceMois} mois</small>
                </span>
                <span className="text-sm">{m.actif ? `Prochaine : ${dateFr(m.prochaineDate)}` : 'Arrêté'}</span>
              </Ligne>
            ))}
          </ul>
        ) : (
          <Vide>Aucun contrat de maintenance.</Vide>
        )}
      </Carte>

      <Carte titre={`Avis (${retours.length})`}>
        {retours.length ? (
          <ul className="divide-y divide-ligne">
            {retours.map((r) => (
              <Ligne key={r.id} lien={`#gestion/retours/${r.id}`}>
                <span>
                  <Etoiles note={r.note} />
                  <small className="block text-muet">{r.commentaire || 'Sans commentaire'}</small>
                </span>
                <span className="text-sm text-muet">{dateFr(r.date)}</span>
              </Ligne>
            ))}
          </ul>
        ) : (
          <Vide>Aucun avis.</Vide>
        )}
      </Carte>
    </div>
  )
}

/** Ouvre ou ferme l'espace client sur le site, et envoie le code au client. */
function AccesEspace({ client }: { client: Client }) {
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()
  const code = client.codeAcces
  const lien = code ? lienEspace(code) : ''

  async function copier() {
    await navigator.clipboard?.writeText(lien).catch(() => undefined)
    afficher('Lien copié')
  }

  return (
    <Carte titre="Espace client sur le site">
      {code ? (
        <>
          <p className="text-sm text-muet">
            Le client suit ses projets, rendez-vous, devis et maintenances, et vous envoie ses demandes, avec ce code :
          </p>
          <p className="my-2 font-mono text-2xl font-bold tracking-widest text-marque">{codeLisible(code)}</p>
          <p className="mb-3 text-sm break-all text-muet">{lien}</p>
          <div className="flex flex-wrap gap-2">
            {client.telephone && (
              <a
                href={lienWhatsapp(
                  client.telephone,
                  `Bonjour ${client.nom}, voici votre espace client pour suivre vos projets, rendez-vous et devis, et nous envoyer vos demandes :\n${lien}\nVotre code personnel : ${codeLisible(code)} (ne le partagez pas).`,
                )}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-11 items-center rounded-xl bg-marque px-4 font-semibold text-white"
              >
                Envoyer sur WhatsApp
              </a>
            )}
            <Bouton variante="doux" onClick={() => void copier()}>
              Copier le lien
            </Bouton>
            <Bouton
              variante="doux"
              onClick={() =>
                demander("Changer le code ? L'ancien code ne marchera plus.", () =>
                  db.clients.update(client.id, { codeAcces: nouveauCode() }),
                )
              }
            >
              Nouveau code
            </Bouton>
            <Bouton
              variante="danger"
              onClick={() =>
                demander("Fermer l'espace client ? Le client ne pourra plus s'y connecter.", () =>
                  db.clients.update(client.id, { codeAcces: undefined }),
                )
              }
            >
              Fermer l'accès
            </Bouton>
          </div>
        </>
      ) : (
        <>
          <p className="mb-3 text-sm text-muet">
            Donnez à ce client un accès à son espace sur le site : il y verra ses projets, rendez-vous, devis et
            maintenances, et pourra demander un devis, une maintenance, un service ou une assistance.
          </p>
          <Bouton onClick={() => void db.clients.update(client.id, { codeAcces: nouveauCode() })}>
            Ouvrir l'espace client
          </Bouton>
        </>
      )}
      {dialogue}
      {toast}
    </Carte>
  )
}

function Ligne({ lien, children }: { lien: string; children: ReactNode }) {
  return (
    <li>
      <a href={lien} className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-1 py-2 hover:bg-carte">
        {children}
      </a>
    </li>
  )
}
