import { useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import { CheckCircle2, Send } from 'lucide-react'
import { envoyerDemande } from '../lib/vitrineDonnees'
import { lienWhatsapp, texte } from '../lib/format'
import { inputCls } from '../lib/styles'
import { Bouton, Champ, Etoiles } from './ui'

/** Formulaire public du site : demande de devis ou avis client. */
export function FormulaireDemande({
  type,
  messageInitial = '',
  whatsapp,
}: {
  type: 'devis' | 'avis'
  messageInitial?: string
  whatsapp: string
}) {
  const [note, setNote] = useState(5)
  const [etat, setEtat] = useState<'saisie' | 'envoi' | 'envoye' | 'erreur'>('saisie')
  const [dernier, setDernier] = useState('')

  async function valider(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const demande = {
      type,
      nom: texte(f.get('nom')).slice(0, 120),
      telephone: texte(f.get('telephone')).slice(0, 40),
      email: texte(f.get('email')).slice(0, 120),
      message: texte(f.get('message')).slice(0, 2000),
      ...(type === 'avis' ? { note } : {}),
    }
    setDernier(demande.message)
    setEtat('envoi')
    setEtat((await envoyerDemande(demande).catch(() => false)) ? 'envoye' : 'erreur')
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
        <b className="mt-4 block font-titre text-2xl">Merci !</b>
        <p className="mt-1">
          {type === 'devis'
            ? 'Votre demande a bien été envoyée. Nous vous recontactons très vite.'
            : 'Votre avis a bien été envoyé. Il nous aide beaucoup à nous améliorer.'}
        </p>
      </motion.div>
    )

  return (
    <form onSubmit={valider} key={messageInitial}>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Champ label="Votre nom">
          <input name="nom" required autoComplete="name" className={inputCls} />
        </Champ>
        <Champ label={type === 'devis' ? 'Téléphone / WhatsApp' : 'Téléphone (facultatif)'}>
          <input name="telephone" type="tel" required={type === 'devis'} autoComplete="tel" className={inputCls} />
        </Champ>
      </div>
      {type === 'devis' && (
        <Champ label="E-mail (facultatif)">
          <input name="email" type="email" autoComplete="email" className={inputCls} />
        </Champ>
      )}
      {type === 'avis' && (
        <div className="mb-3 text-sm text-muet">
          Votre note
          <div>
            <Etoiles note={note} choisir={setNote} />
          </div>
        </div>
      )}
      <Champ label={type === 'devis' ? 'Votre besoin' : 'Votre commentaire'}>
        <textarea
          name="message"
          rows={4}
          required={type === 'devis'}
          defaultValue={messageInitial}
          placeholder={
            type === 'devis' ? 'Décrivez votre projet : quoi, où, quand…' : 'Qu’avez-vous pensé de notre travail ?'
          }
          className={inputCls}
        />
      </Champ>
      {etat === 'erreur' && (
        <p role="alert" className="mb-3 text-sm text-danger">
          L'envoi n'a pas fonctionné (pas de connexion ?). Réessayez
          {whatsapp && (
            <>
              {' '}
              ou{' '}
              <a href={lienWhatsapp(whatsapp, dernier)} target="_blank" rel="noreferrer" className="underline">
                envoyez-le sur WhatsApp
              </a>
            </>
          )}
          .
        </p>
      )}
      <Bouton disabled={etat === 'envoi'} className="flex w-full items-center justify-center gap-2 rounded-full py-3">
        {etat === 'envoi' ? 'Envoi…' : type === 'devis' ? 'Envoyer ma demande de devis' : 'Envoyer mon avis'}
        <Send className="size-4" />
      </Bouton>
    </form>
  )
}
