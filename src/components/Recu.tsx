import { useEffect } from 'react'
import { motion } from 'motion/react'
import { MessageCircle, Plus, Printer, X } from 'lucide-react'
import { numeroRecu, type Vente } from '../lib/db'
import { dateFr, fcfa, lienWhatsapp } from '../lib/format'
import { Bouton } from './ui'
import { ENTREPRISE } from '../lib/entreprise'

/** Texte du reçu pour WhatsApp. */
function texteRecu(v: Vente): string {
  const sousTotal = v.lignes.reduce((s, l) => s + l.prixVente * l.quantite, 0)
  return [
    `*${ENTREPRISE.raisonSociale}*`,
    `IFU ${ENTREPRISE.ifu} · RCCM ${ENTREPRISE.rccm}`,
    `Reçu ${numeroRecu(v)} du ${dateFr(v.date)} à ${v.date.slice(11, 16)}`,
    '',
    ...v.lignes.map((l) => `${l.quantite} × ${l.nom} : ${fcfa(l.prixVente * l.quantite)}`),
    ...(v.remise ? [`Sous-total : ${fcfa(sousTotal)}`, `Remise : -${fcfa(v.remise)}`] : []),
    `*Total : ${fcfa(v.total)}*`,
    `Paiement : ${v.paiement}`,
    '',
    'Merci de votre confiance !',
    ENTREPRISE.devise,
  ].join('\n')
}

/** Reçu de vente prêt à imprimer (imprimante ticket 80 mm ou A4) ou à envoyer par WhatsApp. */
export function Recu({
  vente: v,
  fermer,
  nouvelleVente,
}: {
  vente: Vente
  fermer: () => void
  nouvelleVente?: () => void
}) {
  const sousTotal = v.lignes.reduce((s, l) => s + l.prixVente * l.quantite, 0)
  const monnaie = v.montantRecu ? v.montantRecu - v.total : 0
  const telClient = v.client?.replace(/\D/g, '') ?? ''

  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => e.key === 'Escape' && fermer()
    addEventListener('keydown', surTouche)
    return () => removeEventListener('keydown', surTouche)
  }, [fermer])

  return (
    <motion.div
      className="zone-impression fixed inset-0 z-50 overflow-y-auto bg-black/60 p-4 backdrop-blur-sm print:bg-white print:p-0"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      role="dialog"
      aria-modal="true"
      aria-label={`Reçu ${numeroRecu(v)}`}
    >
      <motion.div
        initial={{ y: 40, scale: 0.95 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        className="mx-auto w-full max-w-[210mm] print:max-w-none"
      >
        <div className="mb-3 flex flex-wrap justify-center gap-2 print:hidden">
          <Bouton onClick={() => print()} className="flex items-center gap-2">
            <Printer className="size-4" /> Imprimer
          </Bouton>
          <a
            href={lienWhatsapp(telClient.length >= 8 ? telClient : '', texteRecu(v))}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 items-center gap-2 rounded-xl bg-[#25d366] px-4 font-semibold text-white"
          >
            <MessageCircle className="size-4" /> WhatsApp
          </a>
          {nouvelleVente && (
            <Bouton variante="doux" className="flex items-center gap-2 bg-fond" onClick={nouvelleVente}>
              <Plus className="size-4" /> Nouvelle vente
            </Bouton>
          )}
          <Bouton variante="doux" className="bg-fond" onClick={fermer} aria-label="Fermer">
            <X className="size-4" />
          </Bouton>
        </div>

        {/* La page A4 : couleurs fixes (noir sur blanc), même en mode sombre. */}
        <article className="page-recu-a4 mx-auto aspect-[210/297] w-full bg-white p-5 font-mono text-[12px] leading-snug text-black shadow-2xl print:aspect-auto print:min-h-[277mm] print:w-full print:p-[8mm] print:text-[11px] print:shadow-none">
          {/* En-tête officiel (même identité que les proformas), version ticket. */}
          <header className="text-center text-[10px] leading-tight">
            <img src="logo.png" alt="" className="mx-auto mb-0.5 h-7 w-auto" />
            <div className="font-sans text-[11px] font-extrabold">{ENTREPRISE.raisonSociale}</div>
            <div className="font-sans italic">{ENTREPRISE.activite}</div>
            <div className="mt-0.5">Siège : {ENTREPRISE.siege}</div>
            <div>IFU : {ENTREPRISE.ifu}</div>
            <div>RCCM : {ENTREPRISE.rccm}</div>
            <div>Tél. : {ENTREPRISE.contacts}</div>
            <div>{ENTREPRISE.email}</div>
          </header>
          <div className="mt-3 text-center font-sans text-sm font-extrabold tracking-wide print:text-xs">
            REÇU DE VENTE
          </div>
          <div className="my-3 border-t border-dashed border-black print:my-2" />
          <div className="flex justify-between">
            <span>Reçu</span>
            <b>{numeroRecu(v)}</b>
          </div>
          <div className="flex justify-between">
            <span>Date</span>
            <span>
              {dateFr(v.date)} {v.date.slice(11, 16)}
            </span>
          </div>
          {v.vendeurNom && (
            <div className="flex justify-between">
              <span>Vendeur</span>
              <span>{v.vendeurNom}</span>
            </div>
          )}
          {v.client && (
            <div className="flex justify-between">
              <span>Client</span>
              <span>{v.client}</span>
            </div>
          )}
          <div className="my-3 border-t border-dashed border-black print:my-2" />
          {v.lignes.map((l, i) => (
            <div key={i} className="mb-1.5 print:mb-1">
              <div className="font-bold">{l.nom}</div>
              <div className="flex justify-between">
                <span>
                  {l.quantite} × {fcfa(l.prixVente)}
                </span>
                <span>{fcfa(l.quantite * l.prixVente)}</span>
              </div>
            </div>
          ))}
          <div className="my-3 border-t border-dashed border-black print:my-2" />
          {!!v.remise && (
            <>
              <div className="flex justify-between">
                <span>Sous-total</span>
                <span>{fcfa(sousTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Remise</span>
                <span>-{fcfa(v.remise)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between text-base font-extrabold print:text-sm">
            <span>TOTAL</span>
            <span>{fcfa(v.total)}</span>
          </div>
          <div className="flex justify-between">
            <span>Paiement</span>
            <span>{v.paiement}</span>
          </div>
          {!!v.montantRecu && (
            <>
              <div className="flex justify-between">
                <span>Reçu</span>
                <span>{fcfa(v.montantRecu)}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>Rendu</span>
                <span>{fcfa(Math.max(0, monnaie))}</span>
              </div>
            </>
          )}
          <div className="my-3 border-t border-dashed border-black print:my-2" />
          <p className="text-center">Merci de votre visite !</p>
          <p className="mt-1 text-center font-sans text-[11px] font-bold italic">{ENTREPRISE.devise}</p>
          <p className="mt-1 text-center text-[10px]">
            {ENTREPRISE.raisonSociale} — IFU {ENTREPRISE.ifu} — RCCM {ENTREPRISE.rccm}
          </p>
        </article>
      </motion.div>
    </motion.div>
  )
}
