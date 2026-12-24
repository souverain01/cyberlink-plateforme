import { TYPES_PIECE, db, type TypePiece } from './db'
import { jour } from './format'

/** Numéro légal suivant pour l'année : FAC-2026-001, FAC-2026-002… (sans trou ni doublon sur cet appareil). */
export async function prochainNumeroFacture(): Promise<string> {
  const prefixe = `FAC-${jour().slice(0, 4)}-`
  const nums = (await db.factures.toArray())
    .map((f) => f.numero)
    .filter((n) => n?.startsWith(prefixe))
    .map((n) => Number(n.slice(prefixe.length)) || 0)
  return prefixe + String(Math.max(0, ...nums) + 1).padStart(3, '0')
}

/** Numéro suivant pour l'année et le type : PRO-2026-001, DEV-2026-001, BC-2026-001, BL-2026-001… */
export async function prochainNumero(type: TypePiece = 'proforma'): Promise<string> {
  const prefixe = `${TYPES_PIECE[type].prefixe}-${jour().slice(0, 4)}-`
  const nums = (await db.devis.toArray())
    .map((d) => d.numero)
    .filter((n) => n?.startsWith(prefixe))
    .map((n) => Number(n.slice(prefixe.length)) || 0)
  return prefixe + String(Math.max(0, ...nums) + 1).padStart(3, '0')
}
