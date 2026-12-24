/** Photos de nos équipes sur le terrain (dossier public/terrain, réduites et sans données GPS). */
export const PHOTOS_TERRAIN = ['01', '04', '06', '08', '09', '10', '11', '12', '14'].map(
  (n) => `terrain/terrain-${n}.jpg`,
)

export const photoTerrain = (n: string) => `terrain/terrain-${n}.jpg`
