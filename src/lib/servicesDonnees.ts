import { Camera, Fingerprint, HardHat, LockKeyhole, Network, Server, type LucideIcon } from 'lucide-react'
import { photoTerrain } from './terrain'

export type IdService = 'video' | 'reseau' | 'serveurs' | 'acces' | 'cyber' | 'maintenance'

export interface Service {
  id: IdService
  titre: string
  icone: LucideIcon
  /** Couleurs du dégradé propre à ce service (animations, onglet, pastille). */
  de: string
  a: string
  photo: string
  /** Une phrase : ce que nous faisons. */
  court: string
  /** Pourquoi c'est important pour le client. */
  importance: string
  points: string[]
}

/** Nos services : modifiez les textes ici, ils s'affichent sur tout le site. */
export const SERVICES: Service[] = [
  {
    id: 'video',
    titre: 'Vidéosurveillance',
    icone: Camera,
    de: '#22d3ee',
    a: '#0ea5e9',
    photo: photoTerrain('12'),
    court: 'Caméras HD et motorisées installées chez vous, visibles à tout moment depuis votre téléphone.',
    importance:
      'Une caméra bien placée dissuade les vols et les intrusions avant qu’ils n’arrivent. Vous voyez en direct ce qui se passe chez vous, même à distance, et en cas d’incident les images servent de preuve pour la police ou l’assurance.',
    points: [
      'Dissuasion des vols et intrusions',
      'Surveillance 24 h/24 depuis le téléphone',
      'Images enregistrées comme preuves',
    ],
  },
  {
    id: 'reseau',
    titre: 'Réseaux',
    icone: Network,
    de: '#a78bfa',
    a: '#6366f1',
    photo: photoTerrain('06'),
    court: 'Câblage, baies de brassage et Wi-Fi : un réseau rapide, propre et fiable pour vos bureaux.',
    importance:
      'Tout passe par le réseau : internet, caisse, caméras, téléphones, imprimantes. Un câblage propre et bien pensé évite les coupures, accélère le travail de toute l’équipe et permet d’ajouter facilement de nouveaux postes.',
    points: [
      'Moins de coupures et de lenteurs',
      'Câblage rangé, facile à dépanner',
      'Wi-Fi qui couvre tous vos locaux',
    ],
  },
  {
    id: 'serveurs',
    titre: 'Serveurs',
    icone: Server,
    de: '#fbbf24',
    a: '#f97316',
    photo: photoTerrain('01'),
    court: 'Serveurs et stockage pour centraliser vos fichiers, logiciels et sauvegardes.',
    importance:
      'Vos fichiers et logiciels au même endroit, accessibles à toute l’équipe, avec des sauvegardes automatiques. Si un ordinateur tombe en panne ou est volé, vous ne perdez rien et le travail reprend vite.',
    points: ['Fichiers partagés par toute l’équipe', 'Sauvegardes automatiques', 'Reprise rapide après une panne'],
  },
  {
    id: 'acces',
    titre: 'Contrôle d’accès',
    icone: Fingerprint,
    de: '#34d399',
    a: '#10b981',
    photo: photoTerrain('14'),
    court: 'Badges, empreintes et interphones : vous décidez qui entre, et quand.',
    importance:
      'Plus de clés perdues ou copiées : chaque personne a son badge ou son empreinte, que vous activez ou retirez en un clic. Vous limitez l’accès aux zones sensibles et chaque passage est enregistré.',
    points: ['Accès réservé aux bonnes personnes', 'Badge désactivé en un clic', 'Historique de chaque passage'],
  },
  {
    id: 'cyber',
    titre: 'Cybersécurité',
    icone: LockKeyhole,
    de: '#f472b6',
    a: '#d946ef',
    photo: photoTerrain('08'),
    court: 'Protection de vos ordinateurs, de vos données et de votre réseau contre les attaques.',
    importance:
      'Virus, rançongiciels, comptes piratés : les attaques visent aussi les petites entreprises. Une protection adaptée évite la perte de vos données, l’arrêt de votre activité et la fuite des informations de vos clients.',
    points: ['Pare-feu et antivirus à jour', 'Données sauvegardées et protégées', 'Équipe sensibilisée aux arnaques'],
  },
  {
    id: 'maintenance',
    titre: 'Installation & maintenance',
    icone: HardHat,
    de: '#fb923c',
    a: '#ef4444',
    photo: photoTerrain('10'),
    court: 'Nos techniciens interviennent sur site, puis assurent l’entretien régulier de vos équipements.',
    importance:
      'Un équipement entretenu tombe moins en panne et dure plus longtemps. Nos visites régulières repèrent les problèmes avant qu’ils ne coûtent cher, et en cas de panne nous intervenons rapidement.',
    points: ['Étude et installation sur site', 'Visites d’entretien planifiées', 'Dépannage rapide'],
  },
]

export const service = (id: IdService) => SERVICES.find((s) => s.id === id)!
