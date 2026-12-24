import { useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { Copy, KeyRound, LogOut, MessageCircle, ShieldCheck, X } from 'lucide-react'
import { MDP_MIN, changerMotDePasse, creerMotDePasse, deconnecterAutres, motDePasseOublie } from '../lib/compte'
import { lienWhatsapp, texte } from '../lib/format'
import { inputCls } from '../lib/styles'
import { Bouton, Champ } from './ui'

function Message({ erreur, info }: { erreur?: string; info?: string }) {
  return (
    <>
      {info && (
        <p role="status" className="mb-3 rounded-xl bg-marque-doux p-3 text-sm text-marque">
          {info}
        </p>
      )}
      {erreur && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {erreur}
        </p>
      )}
    </>
  )
}

/** Champ « nouveau mot de passe » + confirmation. */
function NouveauMotDePasse({ libelle = 'Nouveau mot de passe' }: { libelle?: string }) {
  return (
    <>
      <Champ label={`${libelle} (${MDP_MIN} caractères au moins)`}>
        <input
          name="nouveau"
          type="password"
          autoComplete="new-password"
          minLength={MDP_MIN}
          required
          className={inputCls}
        />
      </Champ>
      <Champ label="Retapez le mot de passe">
        <input name="confirmation" type="password" autoComplete="new-password" required className={inputCls} />
      </Champ>
    </>
  )
}

/**
 * Première connexion ou mot de passe perdu : l'adresse, le code de connexion (donné par
 * l'administrateur ou reçu par e-mail) et le nouveau mot de passe. La session s'ouvre ensuite.
 */
export function FormulaireCode({ email = '', retour }: { email?: string; retour: () => void }) {
  const [erreur, setErreur] = useState('')
  const [attente, setAttente] = useState(false)

  async function valider(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const mdp = String(f.get('nouveau') ?? '')
    if (mdp !== String(f.get('confirmation') ?? '')) return setErreur('Les deux mots de passe sont différents.')
    setAttente(true)
    setErreur(
      (await creerMotDePasse(texte(f.get('email')).toLowerCase(), mdp, texte(f.get('code')).toUpperCase())) ?? '',
    )
    setAttente(false)
  }

  return (
    <form onSubmit={valider}>
      <p className="mb-4 text-sm text-muet">
        Entrez le <b>code de connexion</b> que l’administrateur vous a donné (ou reçu par e-mail), puis choisissez votre
        mot de passe.
      </p>
      <Champ label="E-mail">
        <input name="email" type="email" autoComplete="username" defaultValue={email} required className={inputCls} />
      </Champ>
      <Champ label="Code de connexion">
        <input
          name="code"
          required
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="ABCD-EFGH"
          maxLength={12}
          className={`${inputCls} font-mono tracking-[0.2em] uppercase`}
        />
      </Champ>
      <NouveauMotDePasse />
      <Message erreur={erreur} />
      <Bouton className="w-full" disabled={attente}>
        {attente ? 'Patientez…' : 'Valider et me connecter'}
      </Bouton>
      <button
        type="button"
        onClick={retour}
        className="mt-3 min-h-11 w-full cursor-pointer text-sm font-semibold text-marque"
      >
        Retour à la connexion
      </button>
    </form>
  )
}

/** Mot de passe oublié : code par e-mail si l'envoi est réglé, sinon on oriente vers l'administrateur. */
export function MotDePasseOublie({ retour, versCode }: { retour: () => void; versCode: (email: string) => void }) {
  const [erreur, setErreur] = useState('')
  const [sansEmail, setSansEmail] = useState(false)
  const [attente, setAttente] = useState(false)

  async function valider(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const email = texte(new FormData(e.currentTarget).get('email')).toLowerCase()
    setAttente(true)
    setErreur('')
    const r = await motDePasseOublie(email)
    setAttente(false)
    if ('erreur' in r) setErreur(r.erreur)
    else if (r.email) versCode(email)
    else setSansEmail(true)
  }

  return (
    <form onSubmit={valider}>
      {sansEmail ? (
        <p role="status" className="mb-4 rounded-xl bg-marque-doux p-3 text-sm text-marque">
          Demandez un <b>code de connexion</b> à l’administrateur : il le crée en un clic dans « Comptes et droits » et
          vous l’envoie par WhatsApp. Il est valable 3 jours.
        </p>
      ) : (
        <>
          <p className="mb-4 text-sm text-muet">
            Indiquez votre adresse : si elle a un compte, vous recevez un code par e-mail pour choisir un nouveau mot de
            passe.
          </p>
          <Champ label="E-mail">
            <input name="email" type="email" autoComplete="username" required className={inputCls} />
          </Champ>
          <Message erreur={erreur} />
          <Bouton className="w-full" disabled={attente}>
            {attente ? 'Patientez…' : 'Recevoir un code'}
          </Bouton>
        </>
      )}
      <button
        type="button"
        onClick={() => versCode('')}
        className="mt-3 min-h-11 w-full cursor-pointer text-sm font-semibold text-marque"
      >
        J’ai déjà un code de connexion
      </button>
      <button type="button" onClick={retour} className="min-h-11 w-full cursor-pointer text-sm text-muet">
        Retour à la connexion
      </button>
    </form>
  )
}

/** Fenêtre « Mon compte » : changer son mot de passe, fermer les sessions des autres appareils. */
export function MonCompte({ email, fermer }: { email: string; fermer: () => void }) {
  const [erreur, setErreur] = useState('')
  const [info, setInfo] = useState('')
  const [attente, setAttente] = useState(false)

  async function changer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formulaire = e.currentTarget
    const f = new FormData(formulaire)
    const nouveau = String(f.get('nouveau') ?? '')
    setInfo('')
    if (nouveau !== String(f.get('confirmation') ?? '')) return setErreur('Les deux mots de passe sont différents.')
    setAttente(true)
    const r = await changerMotDePasse(String(f.get('actuel') ?? ''), nouveau)
    setAttente(false)
    setErreur(r ?? '')
    if (!r) {
      formulaire.reset()
      setInfo('Mot de passe changé. Vos autres appareils ont été déconnectés.')
    }
  }

  async function autres() {
    setErreur('')
    setInfo('')
    const r = await deconnecterAutres()
    if (typeof r === 'string') setErreur(r)
    else setInfo(r ? `${r} autre(s) appareil(s) déconnecté(s).` : 'Aucun autre appareil n’était connecté.')
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titre-mon-compte"
      className="fixed inset-0 z-[70] grid place-items-center bg-nuit/60 p-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && fermer()}
      onKeyDown={(e) => e.key === 'Escape' && fermer()}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-fond p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="titre-mon-compte" className="flex items-center gap-2 font-titre text-xl">
              <ShieldCheck className="size-5 text-marque" /> Mon compte
            </h2>
            <p className="text-sm break-all text-muet">{email}</p>
          </div>
          <button
            onClick={fermer}
            aria-label="Fermer"
            className="grid size-11 flex-none cursor-pointer place-items-center rounded-full hover:bg-carte"
          >
            <X className="size-5" />
          </button>
        </div>
        <form onSubmit={changer}>
          <h3 className="mb-2 flex items-center gap-2 font-semibold">
            <KeyRound className="size-4 text-marque" /> Changer mon mot de passe
          </h3>
          <Champ label="Mot de passe actuel">
            <input name="actuel" type="password" autoComplete="current-password" required className={inputCls} />
          </Champ>
          <NouveauMotDePasse />
          <Message erreur={erreur} info={info} />
          <Bouton className="w-full" disabled={attente}>
            {attente ? 'Patientez…' : 'Changer le mot de passe'}
          </Bouton>
        </form>
        <hr className="my-5 border-ligne" />
        <h3 className="mb-1 flex items-center gap-2 font-semibold">
          <LogOut className="size-4 text-marque" /> Téléphone perdu ou prêté ?
        </h3>
        <p className="mb-3 text-sm text-muet">
          Fermez la session sur tous vos autres appareils. Celui-ci reste connecté.
        </p>
        <Bouton variante="doux" className="w-full" onClick={() => void autres()}>
          Déconnecter mes autres appareils
        </Bouton>
      </motion.div>
    </div>
  )
}

/** Code de connexion créé par l'administrateur, à transmettre à la personne. */
export function CodeAffiche({
  email,
  nom,
  code,
  heures,
  espace,
  telephone = '',
  parEmail = false,
  fermer,
}: {
  email: string
  nom: string
  code: string
  heures: number
  /** Adresse à ouvrir : la gestion ou l'espace membre. */
  espace: 'gestion' | 'membre'
  /** Téléphone de la fiche employé, pour ouvrir WhatsApp directement sur sa conversation. */
  telephone?: string
  /** Le code est aussi parti par e-mail à la personne. */
  parEmail?: boolean
  fermer: () => void
}) {
  const [copie, setCopie] = useState(false)
  const adresse = `${location.origin}${location.pathname}${espace === 'gestion' ? '#gestion' : '#/membre'}`
  const message =
    `Bonjour${nom ? ` ${nom}` : ''}, voici votre accès Cyberlink Afrique.\n` +
    `1. Ouvrez ${adresse}\n` +
    `2. Touchez « J’ai un code de connexion »\n` +
    `3. Adresse : ${email}\n   Code : ${code}\n` +
    `4. Choisissez votre mot de passe.\n` +
    `Le code est valable ${heures} heures et ne sert qu’une fois. Ne le transmettez à personne.`

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-4 rounded-2xl border-2 border-dashed border-marque/40 bg-marque-doux p-4"
    >
      <p className="text-sm font-semibold text-marque">Code de connexion pour {email}</p>
      <p className="my-2 font-mono text-3xl font-bold tracking-[0.18em] text-encre select-all">{code}</p>
      <p className="mb-3 text-xs text-muet">
        Valable {heures} h, utilisable une seule fois. Il sert à la première connexion ou à choisir un nouveau mot de
        passe. Il ne sera plus affiché ensuite.
      </p>
      {parEmail && (
        <p className="mb-3 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          ✓ Envoyé aussi par e-mail à {email}.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <a
          href={lienWhatsapp(telephone, message)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-4 font-semibold text-white"
        >
          <MessageCircle className="size-4" /> Envoyer par WhatsApp
        </a>
        <Bouton
          variante="doux"
          onClick={() =>
            void navigator.clipboard.writeText(message).then(() => {
              setCopie(true)
              setTimeout(() => setCopie(false), 2000)
            })
          }
        >
          <Copy className="size-4" /> {copie ? 'Copié' : 'Copier le message'}
        </Bouton>
        <Bouton variante="doux" onClick={fermer}>
          Fermer
        </Bouton>
      </div>
    </motion.div>
  )
}
