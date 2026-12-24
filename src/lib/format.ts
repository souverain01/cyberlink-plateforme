/** 12500 -> "12 500 F" */
export function fcfa(n: number): string {
  return (
    Math.round(n || 0)
      .toLocaleString('fr-FR')
      .replace(/[  ]/g, ' ') + ' F'
  )
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Date locale AAAA-MM-JJ (jamais toISOString, qui donne l'heure UTC). */
export function jour(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function moisCourant(d = new Date()): string {
  return jour(d).slice(0, 7)
}

export function maintenant(d = new Date()): string {
  return `${jour(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function nombre(v: FormDataEntryValue | null): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

export function texte(v: FormDataEntryValue | null): string {
  return String(v ?? '').trim()
}

/** "2026-12-08" -> "08/12/2026" */
export function dateFr(d: string): string {
  return d ? d.slice(0, 10).split('-').reverse().join('/') : '—'
}

/** Ajoute des jours ou des mois à une date AAAA-MM-JJ. */
export function decaler(d: string, { jours = 0, mois = 0 }: { jours?: number; mois?: number }): string {
  const [a, m, j] = d.split('-').map(Number)
  // 31 janvier + 1 mois = 28 (ou 29) février, pas 3 mars.
  const finDuMois = new Date(a, m + mois, 0).getDate()
  return jour(new Date(a, m - 1 + mois, Math.min(j, finDuMois) + jours))
}

/** Lien WhatsApp vers un numéro (indicatif compris), avec un message prérempli. */
export function lienWhatsapp(numero: string, message = ''): string {
  return `https://wa.me/${numeroInternational(numero)}${message ? `?text=${encodeURIComponent(message)}` : ''}`
}

/** Numéro pour WhatsApp : « 70 12 34 56 » -> « 22670123456 » (indicatif du Burkina ajouté aux numéros à 8 chiffres). */
export function numeroInternational(numero: string, indicatif = '226'): string {
  let n = numero.replace(/\D/g, '')
  if (n.startsWith('00')) n = n.slice(2)
  return n.length === 8 ? indicatif + n : n
}

/** « le lundi 4 janvier 2027 », « demain (04/01/2027) » : pour les messages. */
export function quandTexte(d: string, heure = ''): string {
  const j = nomDuJour(d)
  const base = j === "Aujourd'hui" || j === 'Demain' ? `${j.toLowerCase()} (${dateFr(d)})` : `le ${j} ${d.slice(0, 4)}`
  return `${base}${heure ? ` à ${heure}` : ''}`
}

/** « Aujourd'hui », « Demain » ou « mardi 15 décembre ». */
export function nomDuJour(d: string): string {
  if (d === jour()) return "Aujourd'hui"
  if (d === decaler(jour(), { jours: 1 })) return 'Demain'
  return new Date(`${d}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
}

/** Numéro de rapport de fin de travaux à partir de l'identifiant (ex. RFT-2026-5321). */
export const numeroRapport = (id: number, date?: string) =>
  `RFT-${(date || new Date().toISOString()).slice(0, 4)}-${String(id % 10000).padStart(4, '0')}`

/** Numéro du compte rendu d'intervention signé (ex. CRI-2026-5321). */
export const numeroCompteRendu = (id: number, date?: string) =>
  `CRI-${(date || new Date().toISOString()).slice(0, 4)}-${String(id % 10000).padStart(4, '0')}`
