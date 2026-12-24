/** Paramètre après la page dans l'adresse : « #gestion/devis/42 » -> "42". */
export function paramHash(): string {
  return decodeURIComponent(location.hash.slice(1).split('/')[2] ?? '')
}

/** Ouvre une page de l'espace de gestion, éventuellement sur une fiche précise. */
export function aller(page: string, param?: string | number) {
  location.hash = `gestion/${page}${param !== undefined ? `/${param}` : ''}`
  scrollTo(0, 0)
}
