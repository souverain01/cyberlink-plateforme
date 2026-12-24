/**
 * Réduit une photo (max 1280 px, JPEG) pour qu'elle reste légère
 * à enregistrer, synchroniser et afficher sur la vitrine.
 */
export async function compresserImage(fichier: File, taille = 1280, qualite = 0.78): Promise<string> {
  const bitmap = await createImageBitmap(fichier)
  const echelle = Math.min(1, taille / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * echelle)
  canvas.height = Math.round(bitmap.height * echelle)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', qualite)
}
