import { useState } from 'react'
import { motion } from 'motion/react'
import { Copy, Crosshair, ExternalLink, LocateFixed, MapPin, Navigation } from 'lucide-react'
import type { Position } from '../lib/db'
import { inputCls } from '../lib/styles'
import { Bouton, Champ } from './ui'
import { coord, lienCarte, lienItineraire, lirePosition, quand, urlCarte } from '../lib/localisation'

/**
 * Localisation d'un client : mini-carte, repère, et boutons « Itinéraire » / « Ouvrir la carte ».
 * Utilisée chez le technicien, dans la gestion et dans l'espace client.
 */
export function CartePosition({
  position,
  nom,
  compacte = false,
}: {
  position: Position
  /** Nom du client (titre de la carte, lisible par les lecteurs d'écran). */
  nom?: string
  compacte?: boolean
}) {
  const [copie, setCopie] = useState(false)
  return (
    <div className="overflow-hidden rounded-2xl border border-ligne bg-fond">
      <iframe
        title={`Localisation${nom ? ` de ${nom}` : ''}`}
        src={urlCarte(position)}
        loading="lazy"
        className={`block w-full border-0 ${compacte ? 'h-40' : 'h-56'}`}
      />
      <div className="space-y-2 p-3">
        <p className="flex items-start gap-2 text-sm">
          <MapPin className="mt-0.5 size-4 flex-none text-marque" />
          <span>
            {position.repere ? <b>{position.repere}</b> : <span className="text-muet">Aucun repère indiqué</span>}
            <span className="block text-xs text-muet">
              Partagée le {quand(position.le)}
              {position.precision ? ` · précision ± ${position.precision} m` : ''}
            </span>
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            href={lienItineraire(position)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-marque px-4 text-sm font-semibold text-white"
          >
            <Navigation className="size-4" /> Itinéraire
          </a>
          <a
            href={lienCarte(position)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-marque-doux px-4 text-sm font-semibold text-marque"
          >
            <ExternalLink className="size-4" /> Ouvrir dans Maps
          </a>
          <button
            type="button"
            onClick={() =>
              void navigator.clipboard?.writeText(coord(position)).then(() => {
                setCopie(true)
                setTimeout(() => setCopie(false), 2000)
              })
            }
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-semibold text-muet hover:text-encre"
          >
            <Copy className="size-4" /> {copie ? 'Copié' : 'Copier les coordonnées'}
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * Espace client : « Ma localisation ». Le client partage la position de son téléphone et un repère ;
 * le technicien affecté et l'équipe la reçoivent avec l'itinéraire.
 */
export function PartagePosition({
  position,
  envoyer,
}: {
  position?: Position
  envoyer: (p: Omit<Position, 'le'>) => Promise<string | null>
}) {
  const [brouillon, setBrouillon] = useState<Position | null>(null)
  const [etat, setEtat] = useState<{ attente?: 'gps' | 'envoi'; erreur?: string; fait?: boolean }>({})
  // Position déjà partagée : carte repliée, pour ne pas encombrer l'espace.
  const [voir, setVoir] = useState(false)

  async function localiser() {
    setEtat({ attente: 'gps' })
    const r = await lirePosition()
    if ('erreur' in r) return setEtat({ erreur: r.erreur })
    setBrouillon({ ...r, repere: position?.repere ?? '', le: new Date().toISOString() })
    setEtat({})
  }

  async function valider() {
    if (!brouillon) return
    setEtat({ attente: 'envoi' })
    const { le: _le, ...point } = brouillon
    const erreur = await envoyer({ ...point, repere: point.repere?.trim() || undefined })
    if (erreur) setEtat({ erreur })
    else {
      setBrouillon(null)
      setEtat({ fait: true })
    }
  }

  return (
    <section
      id="localisation"
      className="scroll-mt-4 rounded-3xl bg-fond p-5 shadow-lg shadow-nuit/5 sm:p-6"
      aria-labelledby="titre-localisation"
    >
      <div className="mb-3 flex items-start gap-3">
        <span className="grid size-11 flex-none place-items-center rounded-xl bg-gradient-to-br from-marque to-accent text-white">
          <LocateFixed className="size-5" />
        </span>
        <div>
          <h2 id="titre-localisation" className="font-titre text-lg">
            Ma localisation
          </h2>
          <p className="text-sm text-muet">
            {position
              ? 'Votre technicien et notre équipe voient ce point et peuvent lancer l’itinéraire jusqu’à vous.'
              : 'Partagez la position de votre maison ou de votre bureau : le technicien vous trouvera sans détour.'}
          </p>
        </div>
      </div>

      {brouillon ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <CartePosition position={brouillon} compacte />
          {brouillon.precision && brouillon.precision > 100 && (
            <p className="mt-2 rounded-xl bg-amber-500/10 p-3 text-sm">
              Position peu précise (± {brouillon.precision} m). Activez le GPS du téléphone et réessayez pour plus de
              précision.
            </p>
          )}
          <div className="mt-3">
            <Champ label="Repère pour vous trouver (facultatif)">
              <input
                className={inputCls}
                maxLength={200}
                placeholder="ex. Portail bleu, après la pharmacie du marché"
                value={brouillon.repere ?? ''}
                onChange={(e) => setBrouillon({ ...brouillon, repere: e.target.value })}
              />
            </Champ>
          </div>
          <div className="flex flex-wrap gap-2">
            <Bouton onClick={() => void valider()} disabled={etat.attente === 'envoi'}>
              {etat.attente === 'envoi' ? 'Envoi…' : 'Envoyer ma localisation'}
            </Bouton>
            <Bouton variante="doux" onClick={() => void localiser()} disabled={etat.attente === 'gps'}>
              <Crosshair className="size-4" /> Relocaliser
            </Bouton>
            <Bouton variante="doux" onClick={() => setBrouillon(null)}>
              Annuler
            </Bouton>
          </div>
        </motion.div>
      ) : (
        <>
          {position && (
            <p className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-200">
              <MapPin className="size-4" />
              <span className="font-semibold">Localisation partagée</span>
              {position.repere && <span className="text-encre">· {position.repere}</span>}
              <button
                type="button"
                onClick={() => setVoir(!voir)}
                aria-expanded={voir}
                className="ml-auto min-h-9 cursor-pointer font-semibold text-marque underline-offset-2 hover:underline"
              >
                {voir ? 'Masquer la carte' : 'Voir la carte'}
              </button>
            </p>
          )}
          {position && voir && <CartePosition position={position} compacte />}
          {etat.fait && (
            <p
              role="status"
              className="mt-3 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300"
            >
              ✓ Localisation envoyée. Le technicien affecté et notre équipe l’ont reçue.
            </p>
          )}
          <Bouton
            className="mt-3 w-full sm:w-auto"
            variante={position ? 'doux' : 'plein'}
            onClick={() => void localiser()}
            disabled={etat.attente === 'gps'}
          >
            <LocateFixed className="size-4" />
            {etat.attente === 'gps'
              ? 'Recherche de votre position…'
              : position
                ? 'Mettre à jour ma localisation'
                : 'Partager ma localisation'}
          </Bouton>
          <p className="mt-2 text-xs text-muet">
            Faites-le depuis l’endroit où le technicien doit venir. Votre position n’est partagée qu’avec notre équipe.
          </p>
        </>
      )}
      {etat.erreur && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {etat.erreur}
        </p>
      )}
    </section>
  )
}
