import { db, type Produit } from './db'
import type { ProduitBoutique } from './boutique'
import { decaler, jour } from './format'

/** Image d'illustration générée (dégradé + pictogramme) pour les exemples. */
function illustration(couleurs: [string, string], picto: string): string {
  const c = document.createElement('canvas')
  c.width = 1200
  c.height = 900
  const g = c.getContext('2d')!
  const fond = g.createLinearGradient(0, 0, 1200, 900)
  fond.addColorStop(0, couleurs[0])
  fond.addColorStop(1, couleurs[1])
  g.fillStyle = fond
  g.fillRect(0, 0, 1200, 900)
  g.globalAlpha = 0.12
  g.fillStyle = '#fff'
  for (const [x, y, r] of [
    [1000, 150, 260],
    [180, 780, 320],
    [650, 480, 140],
  ]) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
  g.font = '260px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(picto, 600, 450)
  return c.toDataURL('image/jpeg', 0.8)
}

/** Ajoute quelques réalisations d'exemple pour voir à quoi ressemble la vitrine. */
export async function ajouterExemples() {
  const t = jour()
  const exemples = [
    [
      'Exemple : installation complète d’un hôtel',
      'Réalisation',
      'Hôtel (exemple)',
      ['#2b3990', '#021b3d'],
      '🏨',
      true,
    ],
    ['Exemple : chantier de rénovation', 'Projet', 'Client (exemple)', ['#c97f00', '#3b2300'], '🛠️', false],
    ['Exemple : aménagement de bureaux', 'Réalisation', 'Entreprise (exemple)', ['#4338ca', '#1e1b4b'], '🏢', false],
    ['Exemple : contrat d’entretien annuel', 'Service', '', ['#be185d', '#3f0a24'], '🔧', false],
    ['Exemple : produit phare', 'Produit', '', ['#15803d', '#052e16'], '📦', false],
  ] as const
  await db.realisations.bulkAdd(
    exemples.map(([titre, type, client, couleurs, picto, enAvant], i) => ({
      titre,
      type,
      client,
      date: decaler(t, { mois: -i * 2 }),
      description:
        'Ceci est un exemple : remplacez-le par une vraie réalisation (photos, description, client) ou supprimez-le depuis l’onglet Vitrine.',
      images: [illustration([...couleurs], picto), illustration([couleurs[1], couleurs[0]], '✨')],
      publie: true,
      enAvant,
    })),
  )
}

/** Marque des articles fictifs (pour les retrouver et les retirer facilement). */
export const MARQUE_EXEMPLE = 'Article d’exemple · '

/** Articles fictifs publiés dans la boutique en ligne, pour voir le rendu avant d'ajouter les vrais. */
/** Articles fictifs : nom, catégorie, prix de vente, prix d’achat, stock, couleurs, pictogramme, description. */
const ARTICLES: [string, string, number, number, number, [string, string], string, string][] = [
  [
    'Caméra dôme 4 MP vision nocturne',
    'Vidéosurveillance',
    45000,
    32000,
    8,
    ['#0ea5e9', '#0c4a6e'],
    '📹',
    'Image nette jour et nuit, vision infrarouge 30 m, idéale pour boutiques et bureaux.',
  ],
  [
    'Caméra bullet extérieure 5 MP',
    'Vidéosurveillance',
    55000,
    39000,
    5,
    ['#22d3ee', '#164e63'],
    '🎥',
    'Résiste à la pluie et à la poussière (IP67), détection de mouvement.',
  ],
  [
    'Kit 4 caméras + enregistreur',
    'Vidéosurveillance',
    285000,
    210000,
    3,
    ['#6366f1', '#1e1b4b'],
    '🛡️',
    'Kit complet avec disque 1 To, consultation à distance sur téléphone.',
  ],
  [
    'Enregistreur NVR 8 voies',
    'Vidéosurveillance',
    120000,
    88000,
    0,
    ['#8b5cf6', '#2e1065'],
    '💾',
    'Enregistre jusqu’à 8 caméras IP en continu, compatible 4K.',
  ],
  [
    'Switch 8 ports Gigabit PoE',
    'Réseau',
    68000,
    47000,
    6,
    ['#a78bfa', '#4c1d95'],
    '🔌',
    'Alimente les caméras par le câble réseau : moins de câbles, installation propre.',
  ],
  [
    'Routeur Wi-Fi 6 double bande',
    'Réseau',
    75000,
    54000,
    4,
    ['#818cf8', '#312e81'],
    '📶',
    'Wi-Fi rapide et stable pour toute la maison ou le bureau.',
  ],
  [
    'Câble réseau Cat6 – rouleau 305 m',
    'Réseau',
    95000,
    70000,
    10,
    ['#38bdf8', '#075985'],
    '🧵',
    'Câble cuivre de qualité pour des réseaux fiables et rapides.',
  ],
  [
    'Lecteur d’empreintes et badges',
    'Contrôle d’accès',
    98000,
    70000,
    4,
    ['#34d399', '#064e3b'],
    '🔐',
    'Ouverture de porte par empreinte, badge ou code, avec historique des passages.',
  ],
  [
    'Visiophone écran 7 pouces',
    'Contrôle d’accès',
    85000,
    61000,
    3,
    ['#10b981', '#022c22'],
    '🚪',
    'Voyez et parlez à vos visiteurs avant d’ouvrir.',
  ],
  [
    'Kit alarme sans fil connectée',
    'Alarme',
    150000,
    108000,
    2,
    ['#f472b6', '#831843'],
    '🚨',
    'Sirène, détecteurs et alertes sur votre téléphone en cas d’intrusion.',
  ],
  [
    'Onduleur 1 500 VA',
    'Énergie',
    110000,
    80000,
    5,
    ['#fbbf24', '#78350f'],
    '🔋',
    'Protège vos équipements des coupures et des surtensions.',
  ],
  [
    'Disque dur surveillance 2 To',
    'Accessoires',
    52000,
    37000,
    12,
    ['#fb923c', '#7c2d12'],
    '🗄️',
    'Conçu pour enregistrer 24 h/24 sans faiblir.',
  ],
]

/**
 * Articles fictifs montrés par la boutique du site tant qu'aucun vrai produit n'est publié
 * (identifiants négatifs : ils ne sont jamais enregistrés).
 */
export function produitsDemo(): ProduitBoutique[] {
  return ARTICLES.map(([nom, categorie, prixVente, , stock, couleurs, picto, texte], i) => ({
    id: -(i + 1),
    nom,
    categorie,
    prixVente,
    image: illustration(couleurs, picto),
    description: MARQUE_EXEMPLE + texte,
    disponible: stock > 0,
  }))
}

export async function ajouterProduitsExemples() {
  const articles = ARTICLES
  await db.transaction('rw', db.produits, db.couts, async () => {
    for (const [nom, categorie, prixVente, prixAchat, stock, couleurs, picto, texte] of articles) {
      const id = await db.produits.add({
        nom,
        categorie,
        prixVente,
        stock,
        seuil: 2,
        image: illustration(couleurs, picto),
        enBoutique: true,
        description: MARQUE_EXEMPLE + texte,
      } as Produit)
      await db.couts.put({ id: id as number, prixAchat })
    }
  })
}

/** Retire les articles fictifs (ceux dont la description commence par la marque d'exemple). */
export async function retirerProduitsExemples(): Promise<number> {
  const ids = (await db.produits.filter((p) => Boolean(p.description?.startsWith(MARQUE_EXEMPLE))).toArray()).map(
    (p) => p.id,
  )
  await db.transaction('rw', db.produits, db.couts, async () => {
    await db.produits.bulkDelete(ids)
    await db.couts.bulkDelete(ids)
  })
  return ids.length
}
