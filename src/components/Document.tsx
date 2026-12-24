import type { ReactNode } from 'react'
import { ENTREPRISE, nombreEnLettres } from '../lib/entreprise'
import { fcfa } from '../lib/format'

/**
 * Mise en page commune à tous les documents imprimés (reçus, factures proforma, devis…),
 * reprise de l'en-tête et du pied de page officiels de Cyberlink Afrique.
 * À l'impression, l'en-tête et le pied de page se répètent sur chaque page.
 */
export function PageDocument({
  numero,
  children,
  className = '',
}: {
  /** Numéro du document, affiché en tampon dans l'en-tête. */
  numero?: string
  children: ReactNode
  className?: string
}) {
  return (
    <article
      className={`bg-white text-[#14161a] [print-color-adjust:exact] [-webkit-print-color-adjust:exact] ${className}`}
    >
      {/* thead / tfoot : le navigateur les répète en haut et en bas de chaque page imprimée. */}
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <td className="p-0">
              <EnTeteDocument numero={numero} />
            </td>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="p-0 align-top">{children}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td className="p-0">
              <PiedDocument />
            </td>
          </tr>
        </tfoot>
      </table>
    </article>
  )
}

export function EnTeteDocument({ numero }: { numero?: string }) {
  const e = ENTREPRISE
  return (
    <header className="flex items-start justify-between gap-4 pb-5">
      <div className="min-w-0">
        <img src="logo.png" alt="Cyberlink Afrique" className="h-12 w-auto sm:h-14" />
        <dl className="mt-3 space-y-0.5 pl-1 text-[11px] leading-snug sm:pl-6 sm:text-xs">
          <div>
            <dt className="inline font-bold text-[#4472c4]">Siège Social : </dt>
            <dd className="inline">{e.siege}</dd>
          </div>
          <div>
            <dt className="inline font-bold text-[#4472c4]">IFU : </dt>
            <dd className="inline">{e.ifu}</dd>
            <span className="text-[#4472c4]"> | </span>
            <dt className="inline font-bold text-[#4472c4]">RCCM : </dt>
            <dd className="inline">{e.rccm}</dd>
          </div>
          <div>
            <dt className="inline font-bold text-[#4472c4]">Contacts : </dt>
            <dd className="inline">{e.contacts}</dd>
          </div>
          <div>
            <dt className="inline font-bold text-[#4472c4]">E-mail : </dt>
            <dd className="inline">{e.email}</dd>
          </div>
        </dl>
      </div>
      <div className="flex flex-none flex-col items-end text-right">
        <p className="font-titre text-base font-bold tracking-tight text-[#1b8cc0] sm:text-xl">{e.raisonSociale}</p>
        <p className="text-[11px] text-[#2e75b6] italic sm:text-sm">{e.activite}</p>
        {numero && (
          <p className="mt-9 mr-2 -rotate-[32deg] font-titre text-[11px] font-bold whitespace-nowrap text-[#0070c0] sm:mt-10 sm:mr-6 sm:text-sm">
            N° : {numero}
          </p>
        )}
      </div>
    </header>
  )
}

export function PiedDocument() {
  const e = ENTREPRISE
  return (
    <footer className="mt-8 border-t border-[#dfe3e6] pt-3 text-center text-[11px] leading-relaxed sm:text-xs">
      <p>
        <b className="text-[#0070c0]">{e.raisonSociale}</b> — {e.ville} — <b className="text-[#0070c0]">IFU</b> :{' '}
        {e.ifu} — <b className="text-[#0070c0]">RCCM</b> : {e.rccm} — <b className="text-[#0070c0]">Contact</b> :{' '}
        {e.contacts} — <b className="text-[#0070c0]">Email</b> : {e.email}
      </p>
      <p className="mt-2 font-bold italic">{e.devise}</p>
    </footer>
  )
}

/** Ligne « Doit : … » / « Date : … » et objet, comme sur les proformas. */
export function DestinataireDocument({ nom, date, objet }: { nom: string; date: string; objet?: string }) {
  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-lg font-bold">
          <span className="underline">Doit</span> : {nom.toUpperCase()}
        </p>
        <p className="font-bold">Date : {date}</p>
      </div>
      {objet && (
        <p className="mt-3 font-semibold">
          OBJET : <span className="font-normal uppercase">{objet}</span>
        </p>
      )}
    </div>
  )
}

/** Titre centré et souligné (« FACTURE PROFORMA », « REÇU DE COMMANDE »…). */
export function TitreDocument({ children }: { children: ReactNode }) {
  return (
    <h2 className="my-4 text-center font-titre text-lg font-extrabold uppercase underline sm:text-xl">{children}</h2>
  )
}

/** Tableau des articles au format officiel (DÉSIGNATION, QUANTITÉ, P. UNITAIRE, P. TOTALE). */
export function TableauArticles({
  lignes,
  total,
  autresTotaux,
  sansPrix,
}: {
  lignes: { designation: ReactNode; quantite: number; prix: number }[]
  /** Bon de livraison : désignations et quantités seulement. */
  sansPrix?: boolean
  total: number
  /** Lignes avant le total (sous-total, remise, livraison…). */
  autresTotaux?: [string, string][]
}) {
  const cellule = 'border border-black px-2 py-1.5'
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[13px] sm:text-sm">
        <thead>
          <tr className="text-left font-bold">
            <th className={cellule}>DÉSIGNATION</th>
            <th className={`${cellule} text-center`}>QTÉ</th>
            {!sansPrix && <th className={`${cellule} text-right`}>P. UNITAIRE</th>}
            {!sansPrix && <th className={`${cellule} text-right`}>P. TOTALE</th>}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l, i) => (
            <tr key={i} className="break-inside-avoid">
              <td className={cellule}>{l.designation}</td>
              <td className={`${cellule} text-center font-bold tabular-nums`}>{l.quantite}</td>
              {!sansPrix && (
                <>
                  <td className={`${cellule} text-right whitespace-nowrap tabular-nums`}>{fcfa(l.prix)}</td>
                  <td className={`${cellule} text-right font-bold whitespace-nowrap tabular-nums`}>
                    {fcfa(l.prix * l.quantite)}
                  </td>
                </>
              )}
            </tr>
          ))}
          {!sansPrix &&
            autresTotaux?.map(([libelle, valeur]) => (
              <tr key={libelle}>
                <td colSpan={2} />
                <td className={`${cellule} text-right`}>{libelle}</td>
                <td className={`${cellule} text-right whitespace-nowrap tabular-nums`}>{valeur}</td>
              </tr>
            ))}
          {sansPrix ? (
            <tr>
              <td className={`${cellule} text-right font-bold`}>Nombre d’articles</td>
              <td className={`${cellule} text-center font-bold tabular-nums`}>
                {lignes.reduce((s, l) => s + l.quantite, 0)}
              </td>
            </tr>
          ) : (
            <tr className="break-inside-avoid">
              <td colSpan={2} className="border-0" />
              <td className="bg-[#c00000] px-2 py-2 text-lg text-white">TOTAL</td>
              <td className="bg-[#0070c0] px-2 py-2 text-right text-lg font-bold whitespace-nowrap text-white tabular-nums">
                {fcfa(total)}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

/** « Arrêté la présente … à la somme de … » puis la signature du responsable. */
export function ArreteEtSignature({
  document,
  montant,
  signataire = 'Responsable',
  accordClient,
}: {
  /** Avec l'article : « la présente facture proforma », « le présent devis ». */
  document: string
  montant: number
  signataire?: string
  /** Ajoute une case pour le client : « Bon pour accord » (true) ou un autre intitulé. */
  accordClient?: boolean | string
}) {
  const entier = Math.round(montant)
  const enLettres = nombreEnLettres(entier)
  return (
    <div className="mt-6 break-inside-avoid">
      {document && (
        <p>
          Arrêté {document} à la somme {/^[aeiouyhé]/i.test(enLettres) ? 'd’' : 'de '}
          <b>{enLettres}</b> francs CFA ({entier.toLocaleString('fr-FR').replace(/\s/g, '.')} FCFA).
        </p>
      )}
      <div className={`mt-8 grid gap-8 text-sm ${accordClient ? 'grid-cols-2' : ''}`}>
        {accordClient && (
          <div>
            <p className="font-bold underline">{accordClient === true ? 'Bon pour accord' : accordClient}</p>
            <p className="text-[#5d6670]">Date et signature du client</p>
          </div>
        )}
        <div className="text-right sm:pr-10">
          <p className="font-bold underline">{signataire}</p>
          <p className="mt-1">{ENTREPRISE.responsable}</p>
        </div>
      </div>
    </div>
  )
}
