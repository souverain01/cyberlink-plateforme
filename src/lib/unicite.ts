import { db } from './db'

/**
 * Règle « une adresse e-mail = un seul compte, un numéro de téléphone = un seul compte ».
 * Même calcul que email_canonique() et tel_canonique() côté serveur (public/api/noyau.php).
 */

/** Adresse comparée en minuscules, sans « +étiquette », et sans les points pour Gmail (même boîte). */
export function emailCanonique(email: string | undefined): string {
  const e = (email ?? '').trim().toLowerCase()
  const at = e.indexOf('@')
  if (at < 0) return e
  let nom = e.slice(0, at).split('+')[0]
  let domaine = e.slice(at + 1)
  if (domaine === 'gmail.com' || domaine === 'googlemail.com') {
    nom = nom.replaceAll('.', '')
    domaine = 'gmail.com'
  }
  return `${nom}@${domaine}`
}

/** Numéro comparé sur ses 8 derniers chiffres (« +226 70 12 34 56 » = « 70123456 ») ; '' s'il est trop court. */
export function telCanonique(tel: string | undefined): string {
  const chiffres = (tel ?? '').replace(/\D/g, '')
  return chiffres.length >= 8 ? chiffres.slice(-8) : ''
}

/** Message d'erreur si l'e-mail ou le téléphone appartient déjà à une autre fiche client, sinon ''. */
export async function doublonClient(email: string, telephone: string, saufId?: number): Promise<string> {
  const e = email.trim() ? emailCanonique(email) : ''
  const t = telCanonique(telephone)
  for (const c of await db.clients.toArray()) {
    if (c.id === saufId) continue
    if (e && emailCanonique(c.email) === e) return `Cette adresse e-mail est déjà celle du client « ${c.nom} ».`
    if (t && telCanonique(c.telephone) === t) return `Ce numéro de téléphone est déjà celui du client « ${c.nom} ».`
  }
  return ''
}

/** Message d'erreur si le téléphone ou l'e-mail appartient déjà à un autre employé, sinon ''. */
export async function doublonEmploye(telephone: string, email: string | undefined, saufId?: number): Promise<string> {
  const t = telCanonique(telephone)
  const e = email?.trim() ? emailCanonique(email) : ''
  for (const x of await db.employes.toArray()) {
    if (x.id === saufId) continue
    if (t && telCanonique(x.telephone) === t) return `Ce numéro de téléphone est déjà celui de ${x.nom}.`
    if (e && emailCanonique(x.email) === e) return `Cette adresse e-mail est déjà celle de ${x.nom}.`
  }
  return ''
}
