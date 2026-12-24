import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type EtatPresence } from '../lib/db'
import { jour } from '../lib/format'
import { Carte, Champ, Vide } from '../components/ui'
import { inputCls } from '../lib/styles'

const ETATS: { k: EtatPresence; label: string; actif: string }[] = [
  { k: 'P', label: 'Présent', actif: 'bg-marque text-white' },
  { k: 'R', label: 'Retard', actif: 'bg-amber-600 text-white' },
  { k: 'A', label: 'Absent', actif: 'bg-danger text-white' },
]

export default function Presences() {
  const [date, setDate] = useState(jour())
  const mois = date.slice(0, 7)
  const employes = useLiveQuery(() => db.employes.orderBy('nom').toArray(), []) ?? []
  const duMois = useLiveQuery(() => db.presences.where('date').startsWith(mois).toArray(), [mois]) ?? []
  const etat = (id: number) => duMois.find((p) => p.date === date && p.employeId === id)?.etat
  const compte = (id: number, k: EtatPresence) => duMois.filter((p) => p.employeId === id && p.etat === k).length

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <Carte titre="Appel du jour">
        <div className="max-w-56">
          <Champ label="Date">
            <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value || jour())} />
          </Champ>
        </div>
        {employes.length ? (
          employes.map((e) => (
            <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-ligne py-2">
              <b>{e.nom}</b>
              <div className="flex gap-1">
                {ETATS.map((s) => (
                  <button
                    key={s.k}
                    onClick={() => db.presences.put({ date, employeId: e.id, etat: s.k })}
                    className={`min-h-10 cursor-pointer rounded-md border border-ligne px-3 text-sm font-semibold ${etat(e.id) === s.k ? s.actif : ''}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          ))
        ) : (
          <Vide>Ajoutez d'abord vos employés.</Vide>
        )}
      </Carte>
      <Carte titre="Bilan du mois">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muet">
              <th>Employé</th>
              <th className="text-right">Présent</th>
              <th className="text-right">Retard</th>
              <th className="text-right">Absent</th>
            </tr>
          </thead>
          <tbody>
            {employes.map((e) => (
              <tr key={e.id} className="border-t border-ligne">
                <td className="py-2">{e.nom}</td>
                <td className="text-right">{compte(e.id, 'P')}</td>
                <td className="text-right">{compte(e.id, 'R')}</td>
                <td className={`text-right ${compte(e.id, 'A') ? 'font-semibold text-danger' : ''}`}>
                  {compte(e.id, 'A')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Carte>
    </div>
  )
}
