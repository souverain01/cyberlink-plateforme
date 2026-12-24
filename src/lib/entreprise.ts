/** Identité légale de l'entreprise, imprimée sur tous les documents (reçus, proformas, devis…). */
export const ENTREPRISE = {
  raisonSociale: 'CYBERLINK AFRIQUE SARL',
  activite: 'Solutions Numériques & Services Informatiques',
  siege: 'Bobo 2010, Burkina Faso',
  ville: 'Bobo 2010',
  ifu: '00290512Z',
  rccm: 'BF-OHG-01-2025-B12-00469',
  contacts: '(+226) 05 54 65 44 / 03 90 64 60 / 79 72 11 43',
  /** Les mêmes numéros, un par un (site vitrine : chacun s'appelle d'un toucher). */
  telephones: ['+226 05 54 65 44', '+226 03 90 64 60', '+226 79 72 11 43'],
  /** Numéro WhatsApp par défaut du site (modifiable dans Gestion > Site internet). */
  whatsapp: '+226 05 54 65 44',
  email: 'cyberlinkafrique0@gmail.com',
  devise: 'Partenaire d’une Afrique connectée et sécurisée',
  responsable: 'Nanama Seydou',
}

const UNITES = [
  'zéro',
  'un',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
  'treize',
  'quatorze',
  'quinze',
  'seize',
  'dix-sept',
  'dix-huit',
  'dix-neuf',
]
const DIZAINES = [
  '',
  '',
  'vingt',
  'trente',
  'quarante',
  'cinquante',
  'soixante',
  'soixante',
  'quatre-vingt',
  'quatre-vingt',
]

/** 0 à 99. */
function moinsDeCent(n: number): string {
  if (n < 20) return UNITES[n]
  const d = Math.floor(n / 10)
  let u = n % 10
  if (d === 7 || d === 9) u += 10 // soixante-dix, quatre-vingt-dix…
  const base = DIZAINES[d]
  if (u === 0) return d === 8 ? 'quatre-vingts' : base
  if ((u === 1 || u === 11) && d !== 8 && d !== 9) return `${base} et ${UNITES[u]}`
  return `${base}-${UNITES[u]}`
}

/** 0 à 999 ; `final` : le nombre termine l'expression (accord de « cents »). */
function moinsDeMille(n: number, final: boolean): string {
  const c = Math.floor(n / 100)
  const r = n % 100
  const centaine = c === 0 ? '' : c === 1 ? 'cent' : `${UNITES[c]} cent${r === 0 && final ? 's' : ''}`
  if (!r) return centaine
  return centaine ? `${centaine} ${moinsDeCent(r)}` : moinsDeCent(r)
}

/** Montant en toutes lettres : 1931000 → « un million neuf cent trente et un mille ». */
export function nombreEnLettres(n: number): string {
  n = Math.round(Math.abs(n))
  if (n === 0) return 'zéro'
  const parties: string[] = []
  const milliards = Math.floor(n / 1e9)
  const millions = Math.floor((n % 1e9) / 1e6)
  const milliers = Math.floor((n % 1e6) / 1e3)
  const reste = n % 1e3
  if (milliards) parties.push(`${moinsDeMille(milliards, true)} milliard${milliards > 1 ? 's' : ''}`)
  if (millions) parties.push(`${moinsDeMille(millions, true)} million${millions > 1 ? 's' : ''}`)
  if (milliers) parties.push(milliers === 1 ? 'mille' : `${moinsDeMille(milliers, false)} mille`)
  if (reste) parties.push(moinsDeMille(reste, true))
  return parties.join(' ')
}
