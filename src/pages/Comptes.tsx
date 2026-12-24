import { useCallback, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { motion } from 'motion/react'
import { KeyRound, ShieldCheck, UserPlus } from 'lucide-react'
import { supabase } from '../lib/enLigne'
import { DROITS, MODELES, useDroits, type Droit, type Profil } from '../lib/droits'
import { Badge, Bouton, Carte, Champ, Vide } from '../components/ui'
import { useConfirmation, useToast } from '../components/hooks'
import { inputCls } from '../lib/styles'
import { db } from '../lib/db'
import { codeConnexion } from '../lib/compte'
import { CodeAffiche } from '../components/AccesCompte'

const VIDE: Profil = { email: '', nom: '', role: 'membre', droits: ['vendre'], actif: true }

/** L'administrateur principal crée les comptes et choisit leurs droits. */
export default function Comptes() {
  const { profil: moi } = useDroits()
  const [comptes, setComptes] = useState<Profil[] | null>(null)
  const [erreur, setErreur] = useState('')
  const [c, setC] = useState<Profil & { existant?: boolean }>(VIDE)
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()
  const employes = useLiveQuery(() => db.employes.orderBy('nom').toArray(), []) ?? []
  // Dernier code de connexion créé (affiché une seule fois, à transmettre à la personne).
  const [code, setCode] = useState<{
    email: string
    nom: string
    code: string
    heures: number
    membre: boolean
    telephone: string
    parEmail: boolean
  } | null>(null)

  async function nouveauCode(m: Profil) {
    const r = await codeConnexion(m.email)
    if ('erreur' in r) return afficher(navigator.onLine ? `Erreur : ${r.erreur}` : 'Pas de connexion Internet')
    // Technicien sans autre droit : il se connecte à l'espace membre ; sinon à la gestion.
    const membre = m.role !== 'admin' && m.droits.length === 1 && m.droits[0] === 'technicien'
    const telephone = employes.find((e) => e.id === m.employe)?.telephone ?? ''
    setCode({ ...r, email: m.email, nom: m.nom, membre, telephone, parEmail: Boolean(r.email) })
  }

  const charger = useCallback(async () => {
    if (!supabase) return
    const { data, error } = await supabase
      .from('membres')
      .select('email, nom, role, droits, actif, employe')
      .order('nom')
    if (error) setErreur(navigator.onLine ? error.message : 'La gestion des comptes demande Internet.')
    else {
      setErreur('')
      setComptes(
        ((data ?? []) as Profil[]).map(
          (m) =>
            ({
              ...m,
              email: String(m.email).toLowerCase(),
              droits: m.droits ?? [],
              employe: m.employe ? Number(m.employe) : undefined,
            }) as Profil,
        ),
      )
    }
  }, [])

  useEffect(() => {
    // Lecture initiale depuis la base en ligne.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void charger()
  }, [charger])

  if (!supabase)
    return (
      <Carte titre="Comptes et droits" className="max-w-2xl">
        <p>
          Les comptes vendeurs demandent la base en ligne (Laragon + MySQL). Renseignez l’adresse de l’API dans le
          fichier .env.local (VITE_API_URL=api/), recompilez le site, puis revenez ici.
        </p>
      </Carte>
    )

  async function enregistrer() {
    const email = c.email.trim().toLowerCase()
    if (!email.includes('@')) {
      afficher('Adresse e-mail invalide')
      return
    }
    const { error } = await supabase!.from('membres').upsert({
      email,
      nom: c.nom.trim(),
      role: c.role,
      droits: c.role === 'admin' ? [] : c.droits,
      actif: c.actif,
      employe: c.employe ?? null,
    })
    if (error) {
      afficher(navigator.onLine ? `Erreur : ${error.message}` : 'Pas de connexion Internet')
      return
    }
    afficher(c.existant ? 'Compte mis à jour' : 'Compte autorisé')
    // Nouveau compte : son code de connexion est créé tout de suite, prêt à envoyer.
    if (!c.existant) await nouveauCode({ ...c, email })
    setC(VIDE)
    void charger()
  }

  const basculer = (d: Droit) =>
    setC({ ...c, droits: c.droits.includes(d) ? c.droits.filter((x) => x !== d) : [...c.droits, d] })
  const estMoi = c.existant && c.email === moi.email

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-6">
        <Carte titre="Comptes autorisés">
          {erreur && <p className="mb-3 text-danger">{erreur}</p>}
          {comptes === null && !erreur && <Vide>Chargement…</Vide>}
          {comptes?.length === 0 && <Vide>Aucun compte.</Vide>}
          <ul className="divide-y divide-ligne">
            {comptes?.map((m, i) => (
              <motion.li
                key={m.email}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
              >
                <button
                  className={`w-full cursor-pointer rounded-xl px-2 py-3 text-left hover:bg-carte ${c.email === m.email ? 'bg-marque-doux' : ''}`}
                  onClick={() => setC({ ...m, existant: true })}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        className={`grid size-10 flex-none place-items-center rounded-full font-bold text-white ${m.role === 'admin' ? 'bg-accent text-nuit' : 'bg-marque'}`}
                      >
                        {(m.nom || m.email).charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0">
                        <b className="block truncate">
                          {m.nom || '(sans nom)'} {m.email === moi.email && <small className="text-muet">(vous)</small>}
                        </b>
                        <small className="block truncate text-muet">{m.email}</small>
                      </span>
                    </span>
                    <span className="flex flex-wrap gap-1">
                      {!m.actif && <Badge ton="danger">Bloqué</Badge>}
                      {m.droits.includes('technicien') && <Badge ton="ok">Technicien</Badge>}
                      {m.role === 'admin' ? (
                        <Badge ton="alerte">Administrateur</Badge>
                      ) : (
                        <Badge ton="marque">{m.droits.length} droit(s)</Badge>
                      )}
                    </span>
                  </div>
                  {m.role !== 'admin' && (
                    <p className="mt-1 pl-13 text-xs text-muet">
                      {DROITS.filter((d) => m.droits.includes(d.id))
                        .map((d) => d.label.split(' (')[0])
                        .join(' · ') || 'Aucun droit'}
                    </p>
                  )}
                </button>
              </motion.li>
            ))}
          </ul>
        </Carte>
        <Carte>
          <h2 className="mb-2 flex items-center gap-2 font-titre text-xl">
            <KeyRound className="size-5 text-marque" /> Comment la personne se connecte
          </h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Vous autorisez son adresse e-mail ici, avec ses droits.</li>
            <li>
              Un <b>code de connexion</b> s'affiche : envoyez-le-lui par WhatsApp (bouton prévu). Il est valable 3 jours
              et ne sert qu'une fois.
            </li>
            <li>
              Elle ouvre le site, touche <b>« J'ai un code de connexion »</b>, entre son adresse, le code, puis choisit
              son mot de passe.
            </li>
            <li>Ses droits s'appliquent tout de suite, et se mettent à jour si vous les changez.</li>
          </ol>
          <p className="mt-2 text-sm text-muet">
            Mot de passe oublié ? Ouvrez son compte et touchez « Créer un code de connexion ». Sans ce code, personne ne
            peut créer de mot de passe à la place de la personne. Pour retirer l'accès, décochez « Compte actif ».
          </p>
        </Carte>
      </div>

      <div>
        <Carte className="lg:sticky lg:top-4">
          <h2 className="mb-3 flex items-center gap-2 font-titre text-xl">
            {c.existant ? <ShieldCheck className="size-5 text-marque" /> : <UserPlus className="size-5 text-marque" />}
            {c.existant ? 'Modifier le compte' : 'Autoriser un nouveau compte'}
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void enregistrer()
            }}
          >
            <Champ label="Adresse e-mail">
              <input
                type="email"
                required
                disabled={c.existant}
                className={inputCls}
                value={c.email}
                onChange={(e) => setC({ ...c, email: e.target.value })}
              />
            </Champ>
            <Champ label="Nom affiché (sur les reçus)">
              <input className={inputCls} value={c.nom} onChange={(e) => setC({ ...c, nom: e.target.value })} />
            </Champ>
            <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-carte p-1">
              {(
                [
                  ['membre', 'Compte limité'],
                  ['admin', 'Administrateur'],
                ] as const
              ).map(([r, l]) => (
                <button
                  key={r}
                  type="button"
                  disabled={estMoi}
                  onClick={() => setC({ ...c, role: r })}
                  className={`min-h-10 cursor-pointer rounded-lg text-sm font-semibold disabled:cursor-not-allowed ${c.role === r ? 'bg-fond text-marque shadow' : 'text-muet'}`}
                >
                  {l}
                </button>
              ))}
            </div>
            {c.role === 'admin' ? (
              <p className="mb-3 rounded-xl bg-amber-500/10 p-3 text-sm">
                Un administrateur a <b>tous les droits</b>, y compris créer d'autres comptes. Réservez-le au
                responsable.
              </p>
            ) : (
              <>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  <span className="self-center text-sm text-muet">Modèles :</span>
                  {Object.entries(MODELES).map(([nom, droits]) => (
                    <button
                      key={nom}
                      type="button"
                      onClick={() => setC({ ...c, droits })}
                      className="min-h-9 cursor-pointer rounded-full border border-ligne px-3 text-sm font-semibold hover:border-marque hover:text-marque"
                    >
                      {nom}
                    </button>
                  ))}
                </div>
                <fieldset className="mb-3 space-y-1">
                  <legend className="sr-only">Droits</legend>
                  {DROITS.map((d) => (
                    <label
                      key={d.id}
                      className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 ${c.droits.includes(d.id) ? 'border-marque bg-marque-doux' : 'border-ligne'}`}
                    >
                      <input
                        type="checkbox"
                        className="size-5 flex-none"
                        checked={c.droits.includes(d.id)}
                        onChange={() => basculer(d.id)}
                      />
                      <span className="text-sm">{d.label}</span>
                    </label>
                  ))}
                </fieldset>
              </>
            )}
            <Champ label="Fiche employé reliée (pour l'espace technicien et l'espace membre)">
              <select
                className={inputCls}
                value={c.employe ?? ''}
                onChange={(e) => setC({ ...c, employe: e.target.value ? Number(e.target.value) : undefined })}
              >
                <option value="">Aucune</option>
                {employes.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nom}
                    {e.poste ? ` (${e.poste})` : ''}
                  </option>
                ))}
              </select>
            </Champ>
            {c.droits.includes('technicien') && c.role !== 'admin' && !c.employe && (
              <p className="mb-3 rounded-xl bg-amber-500/10 p-3 text-sm">
                Reliez ce compte à sa fiche employé : sans elle, le technicien ne voit pas les travaux qui lui sont
                confiés.
              </p>
            )}
            <label className="mb-4 flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="size-5"
                disabled={estMoi}
                checked={c.actif}
                onChange={(e) => setC({ ...c, actif: e.target.checked })}
              />
              Compte actif
            </label>
            <div className="flex flex-wrap gap-2">
              <Bouton>{c.existant ? 'Enregistrer' : 'Autoriser ce compte'}</Bouton>
              {c.existant && !estMoi && c.actif && (
                <Bouton type="button" variante="doux" onClick={() => void nouveauCode(c)}>
                  <KeyRound className="size-4" /> Créer un code de connexion
                </Bouton>
              )}
              {c.existant && (
                <Bouton type="button" variante="doux" onClick={() => setC(VIDE)}>
                  Nouveau compte
                </Bouton>
              )}
              {c.existant && !estMoi && (
                <Bouton
                  type="button"
                  variante="danger"
                  onClick={() =>
                    demander(`Retirer définitivement l'accès de ${c.email} ?`, async () => {
                      const { error } = await supabase!.from('membres').delete().eq('email', c.email)
                      afficher(error ? `Erreur : ${error.message}` : 'Accès retiré')
                      setC(VIDE)
                      void charger()
                    })
                  }
                >
                  Retirer l'accès
                </Bouton>
              )}
            </div>
          </form>
          {code && (
            <CodeAffiche
              key={code.code}
              email={code.email}
              nom={code.nom}
              code={code.code}
              heures={code.heures}
              espace={code.membre ? 'membre' : 'gestion'}
              telephone={code.telephone}
              parEmail={code.parEmail}
              fermer={() => setCode(null)}
            />
          )}
        </Carte>
      </div>
      {dialogue}
      {toast}
    </div>
  )
}
