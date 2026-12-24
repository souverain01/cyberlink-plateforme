import type { Position } from './db'

export const coord = (p: Pick<Position, 'lat' | 'lng'>) => `${p.lat},${p.lng}`

/** Itinéraire Google Maps depuis la position du téléphone jusqu'au client. */
export const lienItineraire = (p: Pick<Position, 'lat' | 'lng'>) =>
  `https://www.google.com/maps/dir/?api=1&destination=${coord(p)}`

export const lienCarte = (p: Pick<Position, 'lat' | 'lng'>) =>
  `https://www.google.com/maps/search/?api=1&query=${coord(p)}`

/** Carte OpenStreetMap intégrée (sans clé), centrée sur le point. */
export function urlCarte(p: Pick<Position, 'lat' | 'lng'>) {
  const d = 0.004
  const bbox = [p.lng - d, p.lat - d, p.lng + d, p.lat + d].map((x) => x.toFixed(6)).join(',')
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${coord(p)}`
}

export function quand(iso: string) {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
}

/** Position actuelle du téléphone (GPS), avec des messages clairs en cas de refus ou d'échec. */
export function lirePosition(): Promise<Pick<Position, 'lat' | 'lng' | 'precision'> | { erreur: string }> {
  if (!('geolocation' in navigator)) return Promise.resolve({ erreur: 'Cet appareil ne permet pas la localisation.' })
  if (!isSecureContext)
    return Promise.resolve({ erreur: 'La localisation demande une connexion sécurisée (adresse en https://).' })
  return new Promise((ok) =>
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, precision: Math.round(p.coords.accuracy) }),
      (e) =>
        ok({
          erreur:
            e.code === e.PERMISSION_DENIED
              ? 'Vous avez refusé la localisation. Autorisez-la pour ce site dans les réglages du navigateur (icône à gauche de l’adresse), puis réessayez.'
              : e.code === e.TIMEOUT
                ? 'La position met trop de temps à arriver. Activez le GPS (localisation) du téléphone et réessayez, si possible à l’extérieur.'
                : 'Position introuvable. Activez le GPS (localisation) du téléphone et réessayez.',
        }),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    ),
  )
}
