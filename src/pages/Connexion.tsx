import { useEffect, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { MDP_MIN, creerMotDePasse, seConnecter } from '../lib/compte'
import { reglagesServeur } from '../lib/enLigne'
import { FormulaireCode, MotDePasseOublie } from '../components/AccesCompte'
import { texte } from '../lib/format'
import { Bouton, Champ } from '../components/ui'
import { inputCls } from '../lib/styles'
import { BoutonGoogle } from '../components/BoutonGoogle'
import { useGoogle } from '../lib/google'

/** Accès à l'espace de gestion (réservé au personnel autorisé). */
export default function Connexion() {
  const [erreur, setErreur] = useState('')
  const [attente, setAttente] = useState(false)
  // « code » : première connexion ou nouveau mot de passe ; « installation » : tout premier compte.
  const [ecran, setEcran] = useState<'connexion' | 'oubli' | 'code' | 'installation'>('connexion')
  const [emailCode, setEmailCode] = useState('')
  const [installation, setInstallation] = useState(false)
  const google = useGoogle()
  // Avec Google configuré, le mot de passe reste possible en secours (comptes déjà créés).
  const [motDePasse, setMotDePasse] = useState(false)
  const avecMdp = google === '' || motDePasse

  useEffect(() => {
    void reglagesServeur().then((r) => setInstallation(r.installation))
  }, [])

  async function valider(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const email = texte(f.get('email'))
    const mdp = String(f.get('motDePasse') ?? '')
    setAttente(true)
    if (ecran === 'connexion') setErreur((await seConnecter(email, mdp)) ?? '')
    else if (mdp !== String(f.get('confirmation') ?? '')) setErreur('Les deux mots de passe sont différents.')
    else
      setErreur(
        (await creerMotDePasse(email, mdp, undefined, undefined, texte(f.get('codeInstallation')) || undefined)) ?? '',
      )
    setAttente(false)
  }

  const titre = {
    connexion: 'Espace gestion',
    oubli: 'Mot de passe oublié',
    code: 'J’ai un code de connexion',
    installation: 'Compte administrateur',
  }[ecran]
  const aller = (e: typeof ecran) => {
    setErreur('')
    setEcran(e)
  }

  return (
    <div className="relative isolate grid min-h-dvh place-items-center overflow-hidden bg-nuit p-4">
      <motion.div
        aria-hidden
        className="absolute -top-32 -left-32 -z-10 size-[460px] rounded-full bg-marque/50 blur-[110px]"
        animate={{ x: [0, 60, 0], y: [0, 40, 0] }}
        transition={{ duration: 14, repeat: Infinity }}
      />
      <motion.div
        aria-hidden
        className="absolute -right-32 -bottom-32 -z-10 size-[400px] rounded-full bg-accent/25 blur-[110px]"
        animate={{ x: [0, -50, 0] }}
        transition={{ duration: 12, repeat: Infinity }}
      />
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-sm rounded-3xl bg-fond p-7 shadow-2xl"
      >
        <img src="logo.png" alt="Cyberlink Afrique" className="mb-4 h-14 w-auto" />
        <h1 className="font-titre text-2xl">{titre}</h1>
        {ecran === 'oubli' ? (
          <div className="mt-4">
            <MotDePasseOublie
              retour={() => aller('connexion')}
              versCode={(email) => {
                setEmailCode(email)
                aller('code')
              }}
            />
          </div>
        ) : ecran === 'code' ? (
          <div className="mt-4">
            <FormulaireCode email={emailCode} retour={() => aller('connexion')} />
          </div>
        ) : (
          <form onSubmit={valider}>
            <p className="mb-5 text-sm text-muet">
              {ecran === 'installation'
                ? 'Aucun administrateur n’existe encore : le compte de l’adresse prévue (cyberlinkafrique0@gmail.com) le devient.'
                : google
                  ? 'Connectez-vous avec le compte Google que l’administrateur a autorisé.'
                  : 'Connectez-vous pour accéder à la boutique.'}
            </p>
            {google === undefined && <div className="mb-4 h-11 animate-pulse rounded-full bg-carte" />}
            {google && ecran === 'connexion' && (
              <BoutonGoogle
                clientId={google}
                quandErreur={(m) => {
                  setErreur(m)
                }}
              />
            )}
            {google && !motDePasse && erreur && (
              <p role="alert" className="mt-3 text-sm text-danger">
                {erreur}
              </p>
            )}
            {google && ecran === 'connexion' && (
              <button
                type="button"
                className="mt-4 min-h-11 w-full cursor-pointer text-sm font-semibold text-muet hover:text-marque"
                aria-expanded={motDePasse}
                onClick={() => {
                  setMotDePasse(!motDePasse)
                  setErreur('')
                }}
              >
                {motDePasse ? 'Masquer la connexion par mot de passe' : 'Se connecter avec un mot de passe'}
              </button>
            )}
            {(avecMdp || ecran === 'installation') && (
              <>
                {google && <hr className="my-4 border-ligne" />}
                <Champ label="E-mail">
                  <input name="email" type="email" autoComplete="username" required className={inputCls} />
                </Champ>
                <Champ
                  label={ecran === 'installation' ? `Mot de passe (${MDP_MIN} caractères au moins)` : 'Mot de passe'}
                >
                  <input
                    name="motDePasse"
                    type="password"
                    autoComplete={ecran === 'installation' ? 'new-password' : 'current-password'}
                    minLength={ecran === 'installation' ? MDP_MIN : undefined}
                    required
                    className={inputCls}
                  />
                </Champ>
                {ecran === 'installation' && (
                  <Champ label="Retapez le mot de passe">
                    <input
                      name="confirmation"
                      type="password"
                      autoComplete="new-password"
                      required
                      className={inputCls}
                    />
                  </Champ>
                )}
                {ecran === 'installation' && (
                  <Champ label="Code d’installation (site en ligne : noté dans config.local.php)">
                    <input name="codeInstallation" autoComplete="off" className={inputCls} />
                  </Champ>
                )}
                {erreur && (
                  <p role="alert" className="mb-3 text-sm text-danger">
                    {erreur}
                  </p>
                )}
                <Bouton className="w-full" disabled={attente}>
                  {attente
                    ? 'Patientez…'
                    : ecran === 'installation'
                      ? 'Créer le compte administrateur'
                      : 'Se connecter'}
                </Bouton>
                {ecran === 'connexion' && (
                  <button
                    type="button"
                    className="mt-2 min-h-11 w-full cursor-pointer text-sm font-semibold text-muet hover:text-marque"
                    onClick={() => aller('oubli')}
                  >
                    Mot de passe oublié ?
                  </button>
                )}
              </>
            )}
            {ecran === 'connexion' ? (
              <button
                type="button"
                className="min-h-11 w-full cursor-pointer text-sm font-semibold text-marque"
                onClick={() => {
                  setEmailCode('')
                  aller('code')
                }}
              >
                Première connexion ? J’ai un code de connexion
              </button>
            ) : (
              <button
                type="button"
                className="mt-3 min-h-11 w-full cursor-pointer text-sm font-semibold text-marque"
                onClick={() => aller('connexion')}
              >
                Retour à la connexion
              </button>
            )}
            {installation && ecran === 'connexion' && (
              <button
                type="button"
                className="min-h-11 w-full cursor-pointer text-sm text-muet underline"
                onClick={() => aller('installation')}
              >
                Installation : créer le compte administrateur
              </button>
            )}
          </form>
        )}
        <a href="#/" className="mt-4 block text-center text-sm text-muet underline">
          Retour au site
        </a>
      </motion.div>
    </div>
  )
}
