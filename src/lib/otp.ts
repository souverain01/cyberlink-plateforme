import { supabase } from './enLigne'

/**
 * Demande un code OTP (6 chiffres, valable 10 minutes) pour créer un espace client ou membre.
 * `contact` : l'e-mail aujourd'hui ; un numéro de téléphone quand l'API SMS sera branchée.
 * Renvoie l'adresse masquée (ex. « s•••@gmail.com ») ou un message d'erreur.
 */
export async function envoyerOtp(
  contact: string,
  /** 'mdp' : choisir (ou retrouver) le mot de passe de son espace client. */
  objet: 'client' | 'membre' | 'mdp',
): Promise<{ masque: string; canal: 'email' | 'sms' } | { erreur: string }> {
  if (!supabase) return { erreur: 'La base en ligne n’est pas configurée.' }
  if (!navigator.onLine) return { erreur: 'Cette étape demande Internet.' }
  const { data, error } = await supabase.rpc('envoyer_otp', { contact, objet })
  if (error) return { erreur: error.code ? error.message : 'Impossible de joindre le serveur. Réessayez.' }
  return data as { masque: string; canal: 'email' | 'sms' }
}

/** Sans serveur (mode local de démonstration), l'inscription se fait sans code. */
export const otpNecessaire = Boolean(supabase)
