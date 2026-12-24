import { useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Download, MessageCircle, Store, Truck, X } from 'lucide-react'
import { fcfa, jour, lienWhatsapp, texte } from '../lib/format'
import { inputCls } from '../lib/styles'
import { envoyerDemande } from '../lib/vitrineDonnees'
import { supabase } from '../lib/enLigne'
import type { ProduitBoutique } from '../lib/boutique'
import { Champ } from './ui'
import { ArreteEtSignature, DestinataireDocument, PageDocument, TableauArticles, TitreDocument } from './Document'

type Mode = 'livraison' | 'retrait'

export interface Recu {
  numero: string
  date: string
  nom: string
  telephone: string
  mode: Mode
  lieu: string
  repere: string
  dateSouhaitee: string
  note: string
  lignes: { nom: string; quantite: number; prix: number }[]
  total: number
}

/**
 * Identifiant unique de la commande : CMD-AAMMJJ-XXXXXX (date + 6 caractères tirés au hasard,
 * soit plus d'un milliard de combinaisons par jour ; sans 0/O ni 1/I pour éviter les confusions).
 */
function numeroCommande() {
  const d = new Date()
  const date = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  const lettres = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => lettres[n % lettres.length]).join('')
  return `CMD-${date}-${code}`
}

const dateHeure = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })

/** Message reçu par l'entreprise sur WhatsApp. */
function messageWhatsapp(r: Recu, boutique: string) {
  return [
    `🛒 *Nouvelle commande ${r.numero}*`,
    `Bonjour ${boutique}, je souhaite commander :`,
    '',
    ...r.lignes.map((l) => `• ${l.quantite} × ${l.nom} = ${fcfa(l.prix * l.quantite)}`),
    `*Total : ${fcfa(r.total)}*`,
    '',
    `👤 Nom : ${r.nom}`,
    `📞 Téléphone : ${r.telephone}`,
    r.mode === 'livraison' ? `🚚 Livraison à : ${r.lieu}` : '🏬 Je passe récupérer ma commande en boutique',
    r.mode === 'livraison' && r.repere ? `📍 Repère : ${r.repere}` : '',
    r.dateSouhaitee ? `📅 Date souhaitée : ${new Date(`${r.dateSouhaitee}T12:00`).toLocaleDateString('fr-FR')}` : '',
    r.note ? `📝 Note : ${r.note}` : '',
    '',
    `Paiement ${r.mode === 'livraison' ? 'à la livraison' : 'au retrait'}. Merci de me confirmer la commande.`,
  ]
    .filter((l, i, t) => l !== '' || t[i - 1] !== '')
    .join('\n')
}

/** Mes dernières commandes, gardées sur l'appareil du client. */
function memoriser(r: Recu) {
  try {
    const liste = JSON.parse(localStorage.getItem('mes-commandes') ?? '[]') as Recu[]
    localStorage.setItem('mes-commandes', JSON.stringify([r, ...liste].slice(0, 10)))
  } catch {
    // Mémoire pleine : le reçu reste affiché et imprimable.
  }
}

/**
 * Validation du panier : coordonnées du client, livraison ou retrait en boutique.
 * La commande part sur le WhatsApp de l'entreprise, arrive dans « Demandes », et le client reçoit son reçu.
 */
export function CommandeBoutique({
  articles,
  panier,
  boutique,
  whatsapp,
  alerteActive,
  adresse,
  fermer,
  vider,
}: {
  articles: ProduitBoutique[]
  panier: Record<number, number>
  boutique: string
  whatsapp: string
  /** Alerte WhatsApp active : le serveur transmet seul la commande au WhatsApp de l'entreprise. */
  alerteActive: boolean
  adresse: string
  fermer: () => void
  vider: () => void
}) {
  const [mode, setMode] = useState<Mode>('livraison')
  const [recu, setRecu] = useState<Recu | null>(null)
  const [enregistree, setEnregistree] = useState<boolean | null>(null)
  // Sans base en ligne (mode local), personne ne peut transmettre la commande à notre place.
  const automatique = Boolean(whatsapp && alerteActive && supabase)
  const lignes = articles.map((p) => ({ nom: p.nom, quantite: panier[p.id], prix: p.prixVente }))
  const total = lignes.reduce((s, l) => s + l.prix * l.quantite, 0)

  function valider(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const r: Recu = {
      numero: numeroCommande(),
      date: new Date().toISOString(),
      nom: texte(f.get('nom')).slice(0, 120),
      telephone: texte(f.get('telephone')).slice(0, 40),
      mode,
      lieu: mode === 'livraison' ? texte(f.get('lieu')).slice(0, 200) : adresse || 'En boutique',
      repere: mode === 'livraison' ? texte(f.get('repere')).slice(0, 300) : '',
      dateSouhaitee: texte(f.get('dateSouhaitee')),
      note: texte(f.get('note')).slice(0, 500),
      lignes,
      total,
    }
    const message = messageWhatsapp(r, boutique)
    // Alerte automatique : le serveur prévient l'entreprise sur WhatsApp dès que la commande est enregistrée.
    if (!automatique && whatsapp) {
      // Ouvert tout de suite (dans le clic) pour que le navigateur ne bloque pas la fenêtre WhatsApp.
      window.open(lienWhatsapp(whatsapp, message), '_blank', 'noopener')
    }
    memoriser(r)
    setRecu(r)
    vider()
    void envoyerDemande({
      type: 'commande',
      nom: r.nom,
      telephone: r.telephone,
      email: '',
      message: message.replace(/\*/g, ''),
      ...(r.dateSouhaitee ? { dateSouhaitee: r.dateSouhaitee } : {}),
    })
      .catch(() => false)
      .then(setEnregistree)
  }

  return (
    <motion.div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-nuit/60 backdrop-blur-sm sm:items-center sm:p-4 print:static print:block print:bg-transparent print:p-0 print:backdrop-blur-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={fermer}
      role="dialog"
      aria-modal="true"
      aria-label={recu ? 'Reçu de commande' : 'Finaliser ma commande'}
    >
      <motion.div
        data-lenis-prevent
        onClick={(e) => e.stopPropagation()}
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 60, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
        className="relative max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-fond p-4 shadow-2xl sm:rounded-3xl sm:p-6 print:static print:max-h-none print:max-w-none print:overflow-visible print:p-0 print:shadow-none"
      >
        <button
          onClick={fermer}
          aria-label="Fermer"
          className="absolute top-3 right-3 grid size-11 cursor-pointer place-items-center rounded-full text-muet hover:bg-carte print:hidden"
        >
          <X className="size-5" />
        </button>
        <AnimatePresence mode="wait">
          {recu ? (
            <motion.div key="recu" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
              <RecuCommande recu={recu} />
              <div className="mt-4 rounded-2xl bg-carte p-3 text-sm print:hidden">
                {automatique ? (
                  enregistree === false ? (
                    <p className="text-danger">
                      Envoi sur WhatsApp impossible (connexion). Appuyez sur « Envoyer sur WhatsApp » ci-dessous.
                    </p>
                  ) : (
                    <p>
                      <b>✅ Commande transmise</b> à {boutique} sur WhatsApp. Nous vous appelons au {recu.telephone}{' '}
                      pour confirmer {recu.mode === 'livraison' ? 'la livraison' : 'le retrait'}.
                    </p>
                  )
                ) : whatsapp ? (
                  <p>
                    <b>Dernière étape :</b> WhatsApp s’est ouvert avec votre commande. Appuyez sur <b>Envoyer</b> pour
                    nous la transmettre.
                  </p>
                ) : (
                  <p>Votre commande nous a été transmise : nous vous appelons pour la confirmer.</p>
                )}
                {enregistree === false && (
                  <p className="mt-1 text-danger">
                    Connexion instable : gardez ce reçu et envoyez-le-nous par WhatsApp ou téléphone.
                  </p>
                )}
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2 print:hidden">
                <button
                  onClick={() => {
                    // Nom du fichier PDF proposé : « Reçu de commande CMD-… ».
                    const titre = document.title
                    document.title = `Reçu de commande ${recu.numero}`
                    window.print()
                    document.title = titre
                  }}
                  className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-marque px-4 font-bold text-white"
                >
                  <Download className="size-5" /> Télécharger le reçu
                </button>
                {whatsapp ? (
                  <a
                    href={lienWhatsapp(whatsapp, messageWhatsapp(recu, boutique))}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#159b62] px-4 font-bold text-white"
                  >
                    <MessageCircle className="size-5" />{' '}
                    {automatique ? 'Envoyer sur WhatsApp' : 'Renvoyer sur WhatsApp'}
                  </a>
                ) : (
                  <button
                    onClick={fermer}
                    className="min-h-12 cursor-pointer rounded-xl bg-marque-doux px-4 font-bold text-marque"
                  >
                    Fermer
                  </button>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.form key="form" onSubmit={valider} exit={{ opacity: 0, x: -20 }}>
              <h2 className="pr-10 font-titre text-2xl font-bold">Finaliser ma commande</h2>
              <p className="mt-1 mb-4 text-sm text-muet">
                {lignes.reduce((s, l) => s + l.quantite, 0)} article(s) · <b className="text-encre">{fcfa(total)}</b> ·
                paiement à la réception
              </p>
              <div className="grid gap-x-3 sm:grid-cols-2">
                <Champ label="Nom et prénom">
                  <input name="nom" required maxLength={120} autoComplete="name" className={inputCls} />
                </Champ>
                <Champ label="Téléphone / WhatsApp">
                  <input name="telephone" type="tel" required maxLength={40} autoComplete="tel" className={inputCls} />
                </Champ>
              </div>

              <p className="mb-2 text-sm font-semibold text-muet">Comment recevoir votre commande ?</p>
              <div role="radiogroup" className="mb-4 grid grid-cols-2 gap-2">
                {(
                  [
                    ['livraison', Truck, 'Livraison', 'Chez moi ou au bureau'],
                    ['retrait', Store, 'Retrait', 'Je passe récupérer'],
                  ] as const
                ).map(([m, Icone, titre, detail]) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={mode === m}
                    onClick={() => setMode(m)}
                    className={`relative flex min-h-20 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 p-2 text-center transition ${mode === m ? 'border-marque text-white' : 'border-ligne text-muet hover:border-marque/40'}`}
                  >
                    {mode === m && (
                      <motion.span layoutId="mode-commande" className="absolute inset-0 rounded-[14px] bg-marque" />
                    )}
                    <Icone className="relative size-6" />
                    <span className="relative font-bold">{titre}</span>
                    <span className={`relative text-xs ${mode === m ? 'text-white/80' : ''}`}>{detail}</span>
                  </button>
                ))}
              </div>

              <AnimatePresence initial={false} mode="wait">
                {mode === 'livraison' ? (
                  <motion.div
                    key="livraison"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <Champ label="Lieu de livraison (commune, quartier)">
                      <input
                        name="lieu"
                        required
                        maxLength={200}
                        placeholder="ex. Bobo 2010, secteur 22"
                        autoComplete="street-address"
                        className={inputCls}
                      />
                    </Champ>
                    <Champ label="Repère pour le livreur (facultatif)">
                      <input
                        name="repere"
                        maxLength={300}
                        placeholder="ex. Près de la pharmacie, portail bleu"
                        className={inputCls}
                      />
                    </Champ>
                  </motion.div>
                ) : (
                  <motion.p
                    key="retrait"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="mb-4 rounded-2xl bg-marque-doux p-3 text-sm text-marque"
                  >
                    Retrait en boutique{adresse ? ` : ${adresse}` : ''}. Nous vous prévenons dès que votre commande est
                    prête.
                  </motion.p>
                )}
              </AnimatePresence>

              <div className="grid gap-x-3 sm:grid-cols-2">
                <Champ label={mode === 'livraison' ? 'Date souhaitée (facultatif)' : 'Date de passage (facultatif)'}>
                  <input name="dateSouhaitee" type="date" min={jour()} className={inputCls} />
                </Champ>
                <Champ label="Note (facultatif)">
                  <input name="note" maxLength={500} placeholder="ex. Appeler avant" className={inputCls} />
                </Champ>
              </div>

              <button className="mt-1 flex min-h-13 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#159b62] px-4 py-3 text-lg font-bold text-white shadow-lg shadow-emerald-700/20 transition hover:brightness-110 active:scale-[0.98]">
                <MessageCircle className="size-6" />
                {whatsapp && !automatique ? 'Valider et envoyer sur WhatsApp' : 'Valider ma commande'}
              </button>
              <p className="mt-2 text-center text-xs text-muet">Vous recevez votre reçu juste après.</p>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  )
}

/** Reçu imprimable (ou enregistrable en PDF), au format officiel de l'entreprise, avec l'identifiant unique. */
function RecuCommande({ recu: r }: { recu: Recu }) {
  return (
    <PageDocument
      numero={r.numero}
      className="zone-impression rounded-2xl border border-slate-200 p-4 shadow-sm sm:p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none"
    >
      <DestinataireDocument
        nom={r.nom}
        date={new Date(r.date).toLocaleDateString('fr-FR')}
        objet={`Commande boutique en ligne · ${r.mode === 'livraison' ? 'livraison' : 'retrait en boutique'}`}
      />
      <TitreDocument>Reçu de commande</TitreDocument>

      {/* Identifiant unique, bien visible */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#2b3990] px-4 py-2.5">
        <div>
          <p className="text-[11px] font-bold tracking-widest text-[#2b3990]/70 uppercase">Identifiant de commande</p>
          <p className="font-mono text-xl font-bold tracking-wider text-[#2b3990] select-all sm:text-2xl">{r.numero}</p>
          <p className="text-xs text-slate-500">{dateHeure(r.date)}</p>
        </div>
        <span className="rounded-full border-2 border-amber-500 px-3 py-1 text-xs font-bold tracking-wide text-amber-600 uppercase">
          En attente de confirmation
        </span>
      </div>

      <div className="mb-4 grid gap-3 text-sm sm:grid-cols-2">
        <section className="rounded-xl border border-slate-300 p-3">
          <h3 className="text-[11px] font-bold tracking-widest text-slate-500 uppercase">Client</h3>
          <p className="mt-1 font-semibold">{r.nom}</p>
          <p>{r.telephone}</p>
        </section>
        <section className="rounded-xl border border-slate-300 p-3">
          <h3 className="text-[11px] font-bold tracking-widest text-slate-500 uppercase">
            {r.mode === 'livraison' ? 'Lieu de livraison' : 'Retrait en boutique'}
          </h3>
          <p className="mt-1 font-semibold">{r.lieu}</p>
          {r.repere && <p>Repère : {r.repere}</p>}
          {r.dateSouhaitee && <p>Souhaité le {new Date(`${r.dateSouhaitee}T12:00`).toLocaleDateString('fr-FR')}</p>}
        </section>
      </div>

      <TableauArticles
        lignes={r.lignes.map((l) => ({ designation: l.nom, quantite: l.quantite, prix: l.prix }))}
        total={r.total}
        autresTotaux={[
          [r.mode === 'livraison' ? 'Livraison' : 'Retrait', r.mode === 'livraison' ? 'à confirmer' : 'gratuit'],
        ]}
      />

      <p className="mt-3 text-sm">
        <b>Paiement :</b> {r.mode === 'livraison' ? 'à la livraison' : 'au retrait en boutique'} (espèces ou Mobile
        Money).{r.note ? ` Note : ${r.note}.` : ''}
      </p>
      <ArreteEtSignature document="la présente commande" montant={r.total} />
      <p className="mt-6 text-center text-xs text-slate-500">
        Conservez ce reçu : l’identifiant <b className="font-mono text-slate-700">{r.numero}</b> vous sera demandé à la{' '}
        {r.mode === 'livraison' ? 'livraison' : 'remise de votre commande'}. Prix confirmés par téléphone avant{' '}
        {r.mode === 'livraison' ? 'la livraison' : 'le retrait'}.
      </p>
    </PageDocument>
  )
}
