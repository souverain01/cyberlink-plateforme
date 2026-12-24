import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Mail, Phone, UserPlus, X } from 'lucide-react'
import { db, type Inscription } from '../lib/db'
import { dateFr, jour } from '../lib/format'
import { supabase } from '../lib/enLigne'
import { Badge, Bouton, Carte, Champ, Vide } from '../components/ui'
import { useConfirmation, useToast } from '../components/hooks'
import { aller } from '../components/navigation'
import { inputCls } from '../lib/styles'
import { doublonEmploye } from '../lib/unicite'

const TON = { 'En attente': 'alerte', Acceptée: 'ok', Refusée: 'danger' } as const

/**
 * Relie le compte en ligne à la fiche employé : le membre voit alors ses tâches et son planning.
 * Un compte qui existe déjà (administrateur, vendeur…) garde son rôle et ses droits.
 */
async function relierCompte(i: Inscription, employeId: number): Promise<string | null> {
  if (!supabase) return null
  const { data: existant, error } = await supabase.from('membres').select('email').ilike('email', i.email).maybeSingle()
  if (error) return error.message
  const r = existant
    ? await supabase
        .from('membres')
        .update({ employe: String(employeId) })
        .ilike('email', i.email)
    : await supabase.from('membres').insert({
        email: i.email,
        nom: i.nom,
        role: 'membre',
        droits: [],
        actif: true,
        employe: String(employeId),
      })
  return r.error?.message ?? null
}

/** Demandes d'inscription à l'espace membre (techniciens, commerciaux, stagiaires). */
export default function Inscriptions() {
  const inscriptions = useLiveQuery(() => db.inscriptions.toArray(), [])
  const employes = useLiveQuery(() => db.employes.orderBy('nom').toArray(), []) ?? []
  const [ouverte, setOuverte] = useState<string | null>(null)
  const { afficher, toast } = useToast()
  const { demander, dialogue } = useConfirmation()
  if (!inscriptions) return null

  const tri = [...inscriptions].sort(
    (a, b) => Number(b.statut === 'En attente') - Number(a.statut === 'En attente') || b.date.localeCompare(a.date),
  )
  const enAttente = tri.filter((i) => i.statut === 'En attente').length

  async function accepter(i: Inscription, choix: string) {
    let employeId = Number(choix)
    // Un numéro = un seul employé : pas de nouvelle fiche si ce numéro est déjà celui d'un autre employé.
    if (choix === 'nouveau') {
      const doublon = await doublonEmploye(i.telephone, i.email)
      if (doublon) {
        afficher(`${doublon} Reliez l’inscription à cette fiche.`)
        return
      }
    }
    if (choix === 'nouveau') {
      employeId = await db.employes.add({
        nom: i.nom,
        poste: i.poste,
        telephone: i.telephone,
        salaire: 0,
        dateEmbauche: jour(),
        email: i.email,
      })
    } else await db.employes.update(employeId, { email: i.email })
    const erreur = await relierCompte(i, employeId)
    if (erreur) {
      afficher(navigator.onLine ? `Erreur : ${erreur}` : 'Valider un membre demande Internet')
      return
    }
    await db.inscriptions.update(i.email, { statut: 'Acceptée', employeId })
    setOuverte(null)
    afficher(`${i.nom} peut maintenant ouvrir son espace membre`)
  }

  async function retirer(i: Inscription) {
    if (supabase) {
      const { error } = await supabase.from('membres').update({ employe: null }).ilike('email', i.email)
      if (error) return afficher(`Erreur : ${error.message}`)
    }
    await db.inscriptions.update(i.email, { statut: 'Refusée' })
    afficher('Accès à l’espace membre retiré')
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-titre text-2xl">Inscriptions à l’espace membre</h2>
          <p className="text-muet">
            Les techniciens, commerciaux et stagiaires s’inscrivent sur{' '}
            <a href="#/membre" target="_blank" className="font-semibold text-marque underline">
              l’espace membre
            </a>
            . Validez leur demande pour qu’ils reçoivent leurs tâches et leur planning.
          </p>
        </div>
        {enAttente > 0 && <Badge ton="alerte">{enAttente} en attente</Badge>}
      </div>

      {!tri.length ? (
        <Carte>
          <Vide>
            Aucune demande pour l’instant. Partagez le lien « {location.origin + location.pathname}#/membre ».
          </Vide>
        </Carte>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <AnimatePresence initial={false}>
            {tri.map((i) => {
              const employe = employes.find((e) => e.id === i.employeId)
              return (
                <motion.article
                  key={i.email}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`rounded-2xl border bg-fond p-5 shadow-sm ${i.statut === 'En attente' ? 'border-amber-400/60' : 'border-ligne'}`}
                >
                  <div className="flex items-start gap-3">
                    <span className="grid size-12 flex-none place-items-center rounded-2xl bg-gradient-to-br from-marque to-accent text-lg font-bold text-white">
                      {i.nom.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-titre text-lg">{i.nom}</h3>
                        <Badge ton={TON[i.statut]}>{i.statut}</Badge>
                      </div>
                      <p className="font-semibold text-marque">{i.poste}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-muet">
                        <Mail className="size-4" /> {i.email}
                      </p>
                      {i.telephone && (
                        <a href={`tel:${i.telephone}`} className="flex items-center gap-1.5 text-sm text-muet">
                          <Phone className="size-4" /> {i.telephone}
                        </a>
                      )}
                      <p className="mt-1 text-xs text-muet">
                        Demande du {dateFr(i.date.slice(0, 10))}
                        {employe && (
                          <>
                            {' '}
                            · fiche{' '}
                            <button
                              className="cursor-pointer font-semibold text-marque underline"
                              onClick={() => aller('taches', `nouvelle-${employe.id}-${jour()}`)}
                            >
                              {employe.nom} : lui donner une tâche
                            </button>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  {ouverte === i.email ? (
                    <form
                      className="mt-4 rounded-xl bg-carte p-3"
                      onSubmit={(e) => {
                        e.preventDefault()
                        void accepter(i, String(new FormData(e.currentTarget).get('employe')))
                      }}
                    >
                      <Champ label="Fiche employé">
                        <select name="employe" className={inputCls} defaultValue="nouveau">
                          <option value="nouveau">Créer une nouvelle fiche « {i.nom} »</option>
                          {employes.map((e) => (
                            <option key={e.id} value={e.id}>
                              Relier à {e.nom} ({e.poste})
                            </option>
                          ))}
                        </select>
                      </Champ>
                      <div className="flex gap-2">
                        <Bouton className="flex-1">Valider l’inscription</Bouton>
                        <Bouton type="button" variante="doux" onClick={() => setOuverte(null)}>
                          Annuler
                        </Bouton>
                      </div>
                    </form>
                  ) : (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {i.statut !== 'Acceptée' && (
                        <Bouton className="flex items-center gap-1.5" onClick={() => setOuverte(i.email)}>
                          <Check className="size-4" /> Accepter
                        </Bouton>
                      )}
                      {i.statut === 'En attente' && (
                        <Bouton
                          variante="danger"
                          className="flex items-center gap-1.5"
                          onClick={() => void db.inscriptions.update(i.email, { statut: 'Refusée' })}
                        >
                          <X className="size-4" /> Refuser
                        </Bouton>
                      )}
                      {i.statut === 'Acceptée' && (
                        <Bouton
                          variante="danger"
                          onClick={() =>
                            demander(`Retirer l’accès à l’espace membre de ${i.nom} ?`, () => void retirer(i))
                          }
                        >
                          Retirer l’accès
                        </Bouton>
                      )}
                      {i.statut === 'Refusée' && (
                        <Bouton
                          variante="danger"
                          onClick={() =>
                            demander(`Supprimer la demande de ${i.nom} ?`, () => void db.inscriptions.delete(i.email))
                          }
                        >
                          Supprimer
                        </Bouton>
                      )}
                    </div>
                  )}
                </motion.article>
              )
            })}
          </AnimatePresence>
        </div>
      )}

      <Carte className="bg-marque-doux/40">
        <h3 className="flex items-center gap-2 font-titre text-lg">
          <UserPlus className="size-5 text-marque" /> Comment ça marche ?
        </h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muet">
          <li>La personne crée son compte sur l’espace membre (nom, téléphone, poste).</li>
          <li>Vous acceptez sa demande ici : sa fiche employé est créée ou reliée.</li>
          <li>Dans « Tâches et planning », vous lui donnez des tâches : elle les voit sur son téléphone.</li>
          <li>Elle indique l’avancement et son compte rendu ; vous suivez tout dans le planning.</li>
        </ol>
      </Carte>
      {toast}
      {dialogue}
    </div>
  )
}
