import type { ReactNode } from 'react'
import { Bouton } from './ui'
import { PageDocument, TitreDocument } from './Document'
import { dateFr } from '../lib/format'
import type { CompteRendu, ConstatArrivee } from '../lib/db'

export interface DonneesCompteRendu {
  numero: string
  client: { nom: string; telephone?: string; adresse?: string }
  objet: string
  nature?: string
  lieu?: string
  /** Techniciens intervenus : nom et contact. */
  techniciens: { nom: string; telephone?: string }[]
  constat: ConstatArrivee
  compteRendu: CompteRendu
}

const quand = (x: string) => `${dateFr(x.slice(0, 10))} à ${x.slice(11, 16)}`

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="mt-3 break-inside-avoid print:mt-2">
      <h3 className="mb-1 font-bold text-[#1b8cc0] uppercase">{titre}</h3>
      <div className="rounded border border-[#9aa5b1] px-3 py-2 whitespace-pre-line print:py-1.5">{children}</div>
    </section>
  )
}

/** Durée entre deux horodatages AAAA-MM-JJTHH:MM, en « 2 h 15 ». */
function duree(de: string, a: string) {
  const m = Math.round((new Date(a).getTime() - new Date(de).getTime()) / 60000)
  if (!(m > 0)) return '—'
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`
}

/**
 * Compte rendu d'intervention : constat à l'arrivée, travaux réalisés, état final
 * et signature du client recueillie sur l'écran, qui atteste et valide les travaux.
 */
export function CompteRenduImprimable({ r, fermer }: { r: DonneesCompteRendu; fermer: () => void }) {
  const cr = r.compteRendu
  const lignes: [string, ReactNode][] = [
    ['Objet', r.objet],
    ...(r.nature ? ([['Nature', r.nature]] as [string, ReactNode][]) : []),
    ['Lieu', r.lieu || r.client.adresse || '—'],
    [
      'Technicien(s)',
      r.techniciens.map((t) => `${t.nom}${t.telephone ? ` (${t.telephone})` : ''}`).join(', ') || cr.technicien,
    ],
    ['Arrivée et constat', quand(r.constat.le)],
    ['Fin et signature', quand(cr.le)],
    ['Durée sur place', duree(r.constat.le, cr.le)],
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
        className="mx-auto max-w-3xl rounded-xl p-6 text-sm sm:p-8 print:max-w-none print:rounded-none print:p-0 print:text-[12px]"
      >
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-lg font-bold">
            <span className="underline">Client</span> : {r.client.nom.toUpperCase()}
          </p>
          <p className="font-bold">Date : {dateFr(cr.le.slice(0, 10))}</p>
        </div>
        {(r.client.adresse || r.client.telephone) && (
          <p className="-mt-1 text-[#5d6670]">{[r.client.adresse, r.client.telephone].filter(Boolean).join(' · ')}</p>
        )}

        <TitreDocument>Compte rendu d’intervention</TitreDocument>

        <table className="w-full border-collapse">
          <tbody>
            {lignes.map(([k, v]) => (
              <tr key={k} className="border border-[#9aa5b1]">
                <th className="w-44 bg-[#eef3fb] px-3 py-1 text-left font-bold print:py-0.5">{k}</th>
                <td className="px-3 py-1 print:py-0.5">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <Bloc titre="1. Constat à l’arrivée du technicien">
          {r.constat.etat}
          {r.constat.anomalies && (
            <>
              {'\n'}
              <b>Anomalies constatées :</b> {r.constat.anomalies}
            </>
          )}
        </Bloc>
        <Bloc titre="2. Travaux réalisés">{cr.travaux}</Bloc>
        {cr.pieces && <Bloc titre="3. Pièces et matériel utilisés">{cr.pieces}</Bloc>}
        {cr.recommandations && <Bloc titre="Recommandations">{cr.recommandations}</Bloc>}

        <p className="mt-3">
          <b>État de l’installation à la fin de l’intervention :</b>{' '}
          <span
            className={`rounded px-2 py-0.5 font-bold ${
              cr.etatFinal === 'Fonctionnel'
                ? 'bg-[#e3f5ea] text-[#17703c]'
                : cr.etatFinal === 'Non fonctionnel'
                  ? 'bg-[#fde8e8] text-[#a11d1d]'
                  : 'bg-[#fff3d6] text-[#8a5a00]'
            }`}
          >
            {cr.etatFinal}
          </span>
        </p>

        <section className="mt-4 break-inside-avoid rounded border-2 border-[#4472c4] px-3 py-2">
          <p className="text-justify">
            Je soussigné(e) <b>{cr.signataire}</b>, agissant pour le compte de <b>{r.client.nom}</b>, atteste que{' '}
            {cr.technicien || 'le technicien'} de CYBERLINK AFRIQUE SARL est intervenu(e) sur le site le{' '}
            {quand(r.constat.le)}, que le constat initial et les travaux décrits ci-dessus sont exacts, et je valide les
            travaux réalisés.
          </p>
          <div className="mt-2 grid grid-cols-2 gap-6">
            <div>
              <p className="font-bold underline">Le technicien</p>
              <p>{cr.technicien}</p>
              <p className="text-xs text-[#5d6670]">CYBERLINK AFRIQUE SARL</p>
            </div>
            <div>
              <p className="font-bold underline">Le client</p>
              <p>{cr.signataire}</p>
              <img src={cr.signature} alt={`Signature de ${cr.signataire}`} className="mt-1 h-16 w-auto max-w-full" />
              <p className="text-xs text-[#5d6670]">Signé sur l’écran le {quand(cr.le)}</p>
            </div>
          </div>
        </section>
      </PageDocument>
    </div>
  )
}
