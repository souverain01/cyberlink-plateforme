import type { ReactNode } from 'react'
import { Bouton } from './ui'
import { PageDocument, TitreDocument } from './Document'
import { dateFr, jour } from '../lib/format'
import type { Evaluation } from '../lib/db'

/** Personne ayant réalisé le travail, telle qu'imprimée sur le rapport. */
export interface IntervenantRapport {
  nom: string
  poste?: string
  telephone?: string
}

export interface DonneesRapport {
  /** Numéro imprimé en tampon (ex. RFT-2026-0042). */
  numero: string
  client: { nom: string; telephone?: string; adresse?: string; email?: string }
  /** Objet : titre de l'intervention, du projet ou de la demande. */
  objet: string
  /** Nature : Installation, Projet, Demande de maintenance… */
  nature?: string
  lieu?: string
  intervenants: IntervenantRapport[]
  /** Dates AAAA-MM-JJ ou AAAA-MM-JJTHH:MM. */
  datePrevue?: string
  debut?: string
  fin?: string
  statut: string
  /** Description de la demande ou du projet. */
  description?: string
  /** Travaux réalisés (compte rendu du technicien). */
  travaux?: string
  evaluation?: Evaluation
  /** Lignes supplémentaires (ex. montant du projet). */
  autres?: [string, ReactNode][]
  /** Qui signe pour l'entreprise (« Le technicien » par défaut). */
  signataire?: string
}

const quand = (x?: string) => (x ? `${dateFr(x.slice(0, 10))}${x.length > 10 ? ` à ${x.slice(11, 16)}` : ''}` : '—')

const LIBELLES_NOTE = ['Très décevant', 'Décevant', 'Correct', 'Bien', 'Excellent']

/** Rapport de fin de travaux, prêt à imprimer ou à enregistrer en PDF. */
export function RapportFinImprimable({ r, fermer }: { r: DonneesRapport; fermer: () => void }) {
  const lignes: [string, ReactNode][] = [
    ['Objet', r.objet],
    ...(r.nature ? ([['Nature', r.nature]] as [string, ReactNode][]) : []),
    ...(r.lieu ? ([['Lieu', r.lieu]] as [string, ReactNode][]) : []),
    ...(r.datePrevue ? ([['Date prévue', quand(r.datePrevue)]] as [string, ReactNode][]) : []),
    ['Début des travaux', quand(r.debut)],
    ['Fin des travaux', quand(r.fin)],
    ['Statut', r.statut],
    ...(r.autres ?? []),
  ]
  return (
    <div className="zone-impression fixed inset-0 z-50 overflow-y-auto bg-black/60 p-4 print:bg-white print:p-0">
      <div className="mx-auto mb-3 flex max-w-3xl justify-end gap-2 print:hidden">
        <Bouton onClick={() => print()}>Imprimer / Enregistrer en PDF</Bouton>
        <Bouton variante="doux" className="bg-fond" onClick={fermer}>
          Fermer
        </Bouton>
      </div>
      <PageDocument
        numero={r.numero}
        className="mx-auto max-w-3xl rounded-xl p-6 sm:p-8 print:max-w-none print:rounded-none print:p-0"
      >
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-lg font-bold">
            <span className="underline">Client</span> : {r.client.nom.toUpperCase()}
          </p>
          <p className="font-bold">Date : {dateFr(jour())}</p>
        </div>
        {(r.client.adresse || r.client.telephone || r.client.email) && (
          <p className="-mt-2 mb-2 text-sm text-[#5d6670]">
            {[r.client.adresse, r.client.telephone, r.client.email].filter(Boolean).join(' · ')}
          </p>
        )}

        <TitreDocument>Rapport de fin de travaux</TitreDocument>

        <table className="w-full border-collapse text-sm">
          <tbody>
            {lignes.map(([k, v]) => (
              <tr key={k} className="border border-[#9aa5b1]">
                <th className="w-44 bg-[#eef3fb] px-3 py-1 print:py-0.5 text-left font-bold">{k}</th>
                <td className="px-3 py-1 print:py-0.5">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {r.intervenants.length > 0 && (
          <h3 className="mt-4 mb-1 font-bold print:mt-3 text-[#1b8cc0] uppercase">Intervenant(s)</h3>
        )}
        {r.intervenants.length > 0 && (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-[#4472c4] text-white">
                <th className="border border-[#4472c4] px-3 py-1 print:py-0.5 text-left">Nom</th>
                <th className="border border-[#4472c4] px-3 py-1 print:py-0.5 text-left">Qualité</th>
                <th className="border border-[#4472c4] px-3 py-1 print:py-0.5 text-left">Contact</th>
              </tr>
            </thead>
            <tbody>
              {r.intervenants.map((p, k) => (
                <tr key={k}>
                  <td className="border border-[#9aa5b1] px-3 py-1 print:py-0.5 font-semibold">{p.nom}</td>
                  <td className="border border-[#9aa5b1] px-3 py-1 print:py-0.5">{p.poste || '—'}</td>
                  <td className="border border-[#9aa5b1] px-3 py-1 print:py-0.5">{p.telephone || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {r.description && (
          <>
            <h3 className="mt-4 mb-1 font-bold print:mt-3 text-[#1b8cc0] uppercase">Demande du client</h3>
            <p className="rounded border border-[#9aa5b1] px-3 py-2 text-sm whitespace-pre-line">{r.description}</p>
          </>
        )}

        <h3 className="mt-4 mb-1 font-bold print:mt-3 text-[#1b8cc0] uppercase">Travaux réalisés</h3>
        <p className="min-h-20 rounded print:min-h-16 border border-[#9aa5b1] px-3 py-2 text-sm whitespace-pre-line">
          {r.travaux?.trim() || ' '}
        </p>

        <h3 className="mt-4 mb-1 font-bold print:mt-3 text-[#1b8cc0] uppercase">Appréciation du client</h3>
        {r.evaluation ? (
          <div className="rounded border border-[#9aa5b1] px-3 py-2 text-sm">
            <p>
              <span className="text-lg tracking-wider text-[#e0a100]">
                {'★'.repeat(r.evaluation.note)}
                <span className="text-[#c7ccd3]">{'★'.repeat(5 - r.evaluation.note)}</span>
              </span>{' '}
              <b>
                {r.evaluation.note}/5 — {LIBELLES_NOTE[r.evaluation.note - 1]}
              </b>{' '}
              <span className="text-[#5d6670]">(le {quand(r.evaluation.le)})</span>
            </p>
            {r.evaluation.commentaire && <p className="mt-1 italic">« {r.evaluation.commentaire} »</p>}
          </div>
        ) : (
          <p className="rounded border border-[#9aa5b1] px-3 py-2 text-sm">
            ☐ Très satisfait &nbsp;&nbsp; ☐ Satisfait &nbsp;&nbsp; ☐ Peu satisfait &nbsp;&nbsp; ☐ Pas satisfait
          </p>
        )}

        <p className="mt-4 text-sm print:mt-3">
          Le client reconnaît que les travaux décrits ci-dessus ont été réalisés et réceptionnés.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-8 text-sm break-inside-avoid">
          <div>
            <p className="font-bold underline">{r.signataire ?? 'Le technicien'}</p>
            <p className="mt-1 text-[#5d6670]">{r.intervenants.map((p) => p.nom).join(', ')}</p>
            <div className="mt-10 border-t print:mt-8 border-dashed border-[#14161a] pt-1 text-xs text-[#5d6670]">
              Signature
            </div>
          </div>
          <div>
            <p className="font-bold underline">Le client (bon pour réception)</p>
            <p className="mt-1 text-[#5d6670]">{r.client.nom}</p>
            <div className="mt-10 border-t print:mt-8 border-dashed border-[#14161a] pt-1 text-xs text-[#5d6670]">
              Signature et date
            </div>
          </div>
        </div>
      </PageDocument>
    </div>
  )
}
