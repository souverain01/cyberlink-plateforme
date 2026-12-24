import { useState } from 'react'
import { CheckCircle2, MessageCircle, Send } from 'lucide-react'
import { dateFr, lienWhatsapp } from '../lib/format'
import type { Destinataire } from '../lib/annonce'

/**
 * Bouton « Envoyer » d'une intervention ou d'une tâche : l'envoi sur la plateforme est fait par
 * `envoyer` (alerte dans l'espace client et l'espace membre), puis un bouton WhatsApp par personne
 * (les navigateurs n'ouvrent qu'une fenêtre à la fois).
 */
export function EnvoiAnnonce({
  libelle,
  dejaEnvoyeLe,
  envoyer,
  destinataires,
  manque,
}: {
  libelle: string
  /** Date du dernier envoi (AAAA-MM-JJTHH:MM). */
  dejaEnvoyeLe?: string
  /** Enregistre et marque l'envoi ; renvoie les destinataires WhatsApp, ou rien en cas d'échec. */
  envoyer: () => Promise<Destinataire[] | undefined>
  destinataires: number
  /** Ce qui manque pour pouvoir envoyer (ex. « Choisissez la date »), sinon vide. */
  manque: string
}) {
  const [liste, setListe] = useState<Destinataire[] | null>(null)
  const [attente, setAttente] = useState(false)

  return (
    <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
      <button
        type="button"
        disabled={Boolean(manque) || attente}
        onClick={async () => {
          setAttente(true)
          const d = await envoyer()
          setAttente(false)
          if (d) setListe(d)
        }}
        className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Send className="size-5" /> {attente ? 'Envoi…' : libelle}
      </button>
      {manque ? (
        <p className="mt-2 text-center text-sm text-muet">{manque}</p>
      ) : (
        !liste && (
          <p className="mt-2 text-center text-sm text-muet">
            Sur la plateforme et sur WhatsApp ({destinataires} personne{destinataires > 1 ? 's' : ''})
            {dejaEnvoyeLe && ` · dernier envoi le ${dateFr(dejaEnvoyeLe.slice(0, 10))} à ${dejaEnvoyeLe.slice(11, 16)}`}
          </p>
        )
      )}
      {liste && (
        <div className="mt-3 space-y-2">
          <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="size-4" /> Envoyé sur la plateforme : une alerte est arrivée dans leurs espaces.
          </p>
          <BoutonsWhatsapp liste={liste} />
        </div>
      )}
    </div>
  )
}

/** Un bouton WhatsApp par personne, message déjà écrit (les navigateurs n'ouvrent qu'une fenêtre à la fois). */
export function BoutonsWhatsapp({
  liste,
  intro = 'Puis sur WhatsApp, une personne après l’autre :',
}: {
  liste: Destinataire[]
  intro?: string
}) {
  const [faits, setFaits] = useState<Set<number>>(new Set())
  return (
    <>
      {liste.length ? (
        <>
          <p className="text-sm text-muet">{intro}</p>
          {liste.map((d, n) => (
            <a
              key={n}
              href={lienWhatsapp(d.telephone, d.message)}
              target="_blank"
              rel="noreferrer"
              onClick={() => setFaits(new Set([...faits, n]))}
              className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 text-sm font-semibold ${faits.has(n) ? 'border-ligne text-muet' : 'border-emerald-500/40 bg-fond text-encre hover:border-emerald-500'}`}
            >
              <span className="flex items-center gap-2">
                <MessageCircle className="size-4 text-emerald-600" /> {d.nom}
              </span>
              {faits.has(n) ? (
                <span className="flex items-center gap-1 text-emerald-600">
                  <CheckCircle2 className="size-4" /> Ouvert
                </span>
              ) : (
                <span className="text-emerald-700 dark:text-emerald-300">WhatsApp</span>
              )}
            </a>
          ))}
        </>
      ) : (
        <p className="text-sm text-muet">Aucun numéro de téléphone enregistré pour WhatsApp.</p>
      )}
    </>
  )
}
