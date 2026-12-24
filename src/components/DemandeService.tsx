import { useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CheckCircle2, LocateFixed, MapPin, PhoneCall, Send, UserPlus, X } from 'lucide-react'
import { PAYS, TYPES_DEMANDE, TYPES_ESPACE, VILLES_BURKINA, type Position, type TypeDemandeClient } from '../lib/db'
import { envoyerDemande } from '../lib/vitrineDonnees'
import { allerCreerEspace, envoyerDemandeClient } from '../lib/espaceClient'
import { lirePosition } from '../lib/localisation'
import { jour, lienWhatsapp, texte } from '../lib/format'
import { inputCls } from '../lib/styles'
import { Bouton, Champ } from './ui'

const AIDE: Record<TypeDemandeClient, string> = {
  devis: 'Décrivez votre projet : caméras, réseau, alarme… combien de pièces, quels besoins ?',
  maintenance: 'Quel équipement ? Quel est le problème ou l’entretien souhaité ?',
  service: 'De quel service avez-vous besoin ?',
  assistance: 'Expliquez-nous votre souci : nous vous aidons au plus vite.',
}

const AUTRE_VILLE = 'Autre ville'
const MEMOIRE_LIEU = 'cyberlink-lieu'

type Lieu = { pays: string; ville: string; quartier: string; typeEspace: string }

/** Le dernier lieu saisi sur cet appareil, pour ne pas tout retaper à la demande suivante. */
function lieuRetenu(): Lieu {
  const vide = { pays: 'Burkina Faso', ville: '', quartier: '', typeEspace: '' }
  try {
    return { ...vide, ...(JSON.parse(localStorage.getItem(MEMOIRE_LIEU) ?? '{}') as Partial<Lieu>) }
  } catch {
    return vide
  }
}

const selectCls = `${inputCls} cursor-pointer`

function Titre({ n, children }: { n: number; children: string }) {
  return (
    <h3 className="mt-2 mb-3 flex items-center gap-2 text-sm font-bold tracking-wide text-encre uppercase">
      <span className="grid size-6 place-items-center rounded-full bg-marque text-xs text-white">{n}</span>
      {children}
    </h3>
  )
}

/**
 * Demande de devis, maintenance, service ou assistance : type, besoin, date, lieu (pays, ville,
 * quartier, type d'espace) et localisation GPS. Avec un code client, la demande est liée à sa fiche ;
 * sans espace, le visiteur laisse ses coordonnées et on l'invite à créer son espace.
 */
export function FormulaireDemandeService({
  code,
  typeInitial = 'devis',
  messageInitial = '',
  quandEnvoye,
  position: positionEnregistree,
  whatsapp = '',
}: {
  code?: string
  typeInitial?: TypeDemandeClient
  messageInitial?: string
  quandEnvoye?: () => void
  /** Localisation déjà enregistrée dans l'espace client. */
  position?: Position
  whatsapp?: string
}) {
  const [type, setType] = useState<TypeDemandeClient>(typeInitial)
  const [lieu, setLieu] = useState<Lieu>(lieuRetenu)
  const [autreVille, setAutreVille] = useState(
    () =>
      lieu.pays !== 'Burkina Faso' ||
      (lieu.ville !== '' && !(VILLES_BURKINA as readonly string[]).includes(lieu.ville)),
  )
  const [joindre, setJoindre] = useState(Boolean(positionEnregistree))
  const [gps, setGps] = useState<{ position?: Position; attente?: boolean; erreur?: string }>({})
  const [etat, setEtat] = useState<'saisie' | 'envoi' | 'envoye' | 'erreur'>('saisie')
  const [envoi, setEnvoi] = useState({ telephone: '', message: '' })

  const burkina = lieu.pays === 'Burkina Faso'
  const maj = (m: Partial<Lieu>) => setLieu((l) => ({ ...l, ...m }))

  async function localiser() {
    setGps({ attente: true })
    const r = await lirePosition()
    if ('erreur' in r) setGps({ erreur: r.erreur })
    else setGps({ position: { ...r, le: new Date().toISOString() } })
  }

  async function valider(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const repere = texte(f.get('repere')).slice(0, 200)
    const point = gps.position ?? (joindre ? positionEnregistree : undefined)
    const position = point ? { ...point, ...(repere ? { repere } : {}) } : undefined
    const message = [texte(f.get('message')), !position && repere ? `Repère : ${repere}` : '']
      .filter(Boolean)
      .join('\n')
      .slice(0, 2000)
    const dateSouhaitee = texte(f.get('dateSouhaitee'))
    const l: Lieu = {
      pays: lieu.pays,
      ville: texte(f.get('ville')).slice(0, 120),
      quartier: texte(f.get('quartier')).slice(0, 120),
      typeEspace: lieu.typeEspace,
    }
    try {
      localStorage.setItem(MEMOIRE_LIEU, JSON.stringify(l))
    } catch {
      // stockage plein ou interdit : sans gravité
    }
    const telephone = texte(f.get('telephone')).slice(0, 40)
    setEnvoi({ telephone, message })
    setEtat('envoi')
    const ok = await (
      code
        ? envoyerDemandeClient(code, { type, message, dateSouhaitee, ...l, ...(position ? { position } : {}) })
        : envoyerDemande({
            type,
            nom: texte(f.get('nom')).slice(0, 120),
            telephone,
            email: texte(f.get('email')).slice(0, 120),
            message,
            ...(dateSouhaitee ? { dateSouhaitee } : {}),
            ...Object.fromEntries(Object.entries(l).filter(([, v]) => v)),
            ...(position ? { position } : {}),
          })
    ).catch(() => false)
    setEtat(ok ? 'envoye' : 'erreur')
    if (ok) quandEnvoye?.()
  }

  if (etat === 'envoye')
    return (
      <motion.div
        role="status"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="grid place-items-center rounded-2xl bg-marque-doux px-6 py-10 text-center text-marque"
      >
        <motion.span
          initial={{ scale: 0, rotate: -90 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.15 }}
        >
          <CheckCircle2 className="size-16" />
        </motion.span>
        <b className="mt-4 block font-titre text-2xl">Demande envoyée</b>
        {code ? (
          <p className="mt-1">Suivez son avancement dans « Mes demandes ».</p>
        ) : (
          <>
            <p className="mt-1 flex items-center justify-center gap-2">
              <PhoneCall className="size-4 flex-none" />
              Nous vous rappelons très vite{envoi.telephone ? ` au ${envoi.telephone}` : ''}.
            </p>
            <div className="mt-5 max-w-sm rounded-2xl bg-fond p-4 text-left text-encre shadow">
              <b className="block">Suivez votre demande en ligne</b>
              <p className="mt-1 text-sm text-muet">
                Créez votre espace client gratuit avec votre e-mail : vous y verrez votre devis, le technicien affecté
                et son arrivée.
              </p>
              <Bouton className="mt-3 flex w-full items-center justify-center gap-2" onClick={allerCreerEspace}>
                <UserPlus className="size-4" /> Créer mon espace client
              </Bouton>
            </div>
          </>
        )}
        <Bouton variante="doux" className="mt-4" onClick={() => setEtat('saisie')}>
          Faire une autre demande
        </Bouton>
      </motion.div>
    )

  const positionJointe = gps.position ?? (joindre ? positionEnregistree : undefined)

  return (
    <form onSubmit={(e) => void valider(e)} key={messageInitial}>
      <Titre n={1}>Votre demande</Titre>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Champ label="Type de demande">
          <select
            name="type"
            required
            value={type}
            onChange={(e) => setType(e.target.value as TypeDemandeClient)}
            className={selectCls}
          >
            {(Object.keys(TYPES_DEMANDE) as TypeDemandeClient[]).map((t) => (
              <option key={t} value={t}>
                {TYPES_DEMANDE[t]}
              </option>
            ))}
          </select>
        </Champ>
        <Champ label="Type d’espace">
          <select
            name="typeEspace"
            required
            value={lieu.typeEspace}
            onChange={(e) => maj({ typeEspace: e.target.value })}
            className={selectCls}
          >
            <option value="" disabled>
              Choisir…
            </option>
            {TYPES_ESPACE.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Champ>
      </div>
      <Champ label="Votre besoin">
        <textarea
          name="message"
          rows={4}
          required
          defaultValue={messageInitial}
          placeholder={AIDE[type]}
          className={inputCls}
        />
      </Champ>
      <Champ label="Date souhaitée (facultatif)">
        <input name="dateSouhaitee" type="date" min={jour()} className={inputCls} />
      </Champ>

      <Titre n={2}>Lieu d’intervention</Titre>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Champ label="Pays">
          <select
            name="pays"
            required
            value={lieu.pays}
            onChange={(e) => {
              const pays = e.target.value
              maj({ pays, ville: '' })
              setAutreVille(pays !== 'Burkina Faso')
            }}
            className={selectCls}
          >
            {PAYS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Champ>
        <Champ label="Ville">
          {burkina && !autreVille ? (
            <select
              name="ville"
              required
              value={lieu.ville}
              onChange={(e) => {
                if (e.target.value === AUTRE_VILLE) {
                  setAutreVille(true)
                  maj({ ville: '' })
                } else maj({ ville: e.target.value })
              }}
              className={selectCls}
            >
              <option value="" disabled>
                Choisir…
              </option>
              {VILLES_BURKINA.map((v) => (
                <option key={v}>{v}</option>
              ))}
              <option>{AUTRE_VILLE}</option>
            </select>
          ) : (
            <div className="flex gap-2">
              <input
                name="ville"
                required
                maxLength={120}
                value={lieu.ville}
                onChange={(e) => maj({ ville: e.target.value })}
                placeholder="Nom de la ville"
                className={inputCls}
              />
              {burkina && (
                <button
                  type="button"
                  onClick={() => setAutreVille(false)}
                  className="min-h-11 flex-none cursor-pointer rounded-xl px-3 text-sm font-semibold text-marque"
                >
                  Liste
                </button>
              )}
            </div>
          )}
        </Champ>
      </div>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Champ label="Secteur ou quartier">
          <input
            name="quartier"
            required
            maxLength={120}
            value={lieu.quartier}
            onChange={(e) => maj({ quartier: e.target.value })}
            placeholder="ex. Secteur 22, Ouaga 2000, Sarfalao…"
            className={inputCls}
          />
        </Champ>
        <Champ label="Repère (facultatif)">
          <input
            name="repere"
            maxLength={200}
            defaultValue={positionEnregistree?.repere ?? ''}
            placeholder="ex. Portail bleu après la pharmacie"
            className={inputCls}
          />
        </Champ>
      </div>

      {/* Localisation GPS : celle de l'espace, ou prise à l'instant. */}
      <div className="mb-4 rounded-2xl border border-ligne p-3">
        <AnimatePresence mode="wait" initial={false}>
          {positionJointe ? (
            <motion.div
              key="jointe"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-wrap items-center gap-3 text-sm"
            >
              <span className="grid size-9 flex-none place-items-center rounded-full bg-emerald-500/15 text-emerald-600">
                <MapPin className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <b className="block text-encre">Localisation jointe</b>
                <span className="text-muet">
                  {gps.position ? 'Position de ce téléphone' : 'Celle enregistrée dans votre espace'}
                  {positionJointe.precision ? ` · précision ± ${positionJointe.precision} m` : ''}
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setGps({})
                  setJoindre(false)
                }}
                className="flex min-h-11 cursor-pointer items-center gap-1 rounded-xl px-3 font-semibold text-muet hover:text-encre"
              >
                <X className="size-4" /> Retirer
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="absente"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <p className="text-sm text-muet">
                Vous êtes sur le lieu à équiper ? Joignez votre position : le technicien vous trouvera sans détour.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Bouton
                  type="button"
                  variante="doux"
                  disabled={gps.attente}
                  onClick={() => void localiser()}
                  className="flex items-center gap-2"
                >
                  <LocateFixed className="size-4" />
                  {gps.attente ? 'Localisation…' : 'Joindre ma position actuelle'}
                </Bouton>
                {positionEnregistree && (
                  <Bouton type="button" variante="doux" onClick={() => setJoindre(true)}>
                    Utiliser celle de mon espace
                  </Bouton>
                )}
              </div>
              {gps.erreur && (
                <p role="alert" className="mt-2 text-sm text-danger">
                  {gps.erreur}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {!code && (
        <>
          <Titre n={3}>Vos coordonnées</Titre>
          <div className="grid gap-x-3 sm:grid-cols-2">
            <Champ label="Votre nom">
              <input name="nom" required maxLength={120} autoComplete="name" className={inputCls} />
            </Champ>
            <Champ label="Téléphone / WhatsApp">
              <input
                name="telephone"
                type="tel"
                required
                maxLength={40}
                autoComplete="tel"
                placeholder="ex. 70 12 34 56"
                className={inputCls}
              />
            </Champ>
          </div>
          <Champ label="E-mail (facultatif)">
            <input name="email" type="email" maxLength={120} autoComplete="email" className={inputCls} />
          </Champ>
          <div className="mb-4 flex items-start gap-3 rounded-2xl bg-marque-doux p-3 text-sm text-encre">
            <PhoneCall className="mt-0.5 size-5 flex-none text-marque" />
            <p>
              <b>Nous vous rappelons</b> sur ce numéro pour préciser votre besoin. Vous n’avez pas encore d’espace
              client ?{' '}
              <button
                type="button"
                onClick={allerCreerEspace}
                className="cursor-pointer font-semibold text-marque underline underline-offset-2"
              >
                Créez-le gratuitement
              </button>{' '}
              pour suivre votre demande, votre devis et l’arrivée du technicien.
            </p>
          </div>
        </>
      )}

      {etat === 'erreur' && (
        <p role="alert" className="mb-3 text-sm text-danger">
          L'envoi n'a pas fonctionné (pas de connexion ?). Réessayez dans un instant
          {whatsapp && (
            <>
              {' '}
              ou{' '}
              <a href={lienWhatsapp(whatsapp, envoi.message)} target="_blank" rel="noreferrer" className="underline">
                envoyez-la sur WhatsApp
              </a>
            </>
          )}
          .
        </p>
      )}
      <Bouton disabled={etat === 'envoi'} className="flex w-full items-center justify-center gap-2 rounded-full py-3">
        {etat === 'envoi'
          ? 'Envoi…'
          : `Envoyer ma demande ${type === 'assistance' ? 'd’' : 'de '}${TYPES_DEMANDE[type].toLowerCase()}`}
        <Send className="size-4" />
      </Bouton>
    </form>
  )
}
