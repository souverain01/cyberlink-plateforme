import Dexie, { type EntityTable } from 'dexie'

/** Un article vendu dans la boutique. */
export interface Produit {
  id: number
  nom: string
  categorie: string
  prixVente: number
  stock: number
  /** Une alerte s'affiche quand le stock descend à ce niveau ou en dessous. */
  seuil: number
  /** Photo compressée (data URL JPEG), facultative. */
  image?: string
  /** Affiché dans la boutique en ligne du site (prix et disponibilité, jamais le stock exact). */
  enBoutique?: boolean
  /** Description montrée aux visiteurs de la boutique en ligne. */
  description?: string
}

/**
 * Prix d'achat d'un produit (même id que le produit).
 * Rangé à part : la base en ligne ne l'envoie qu'aux comptes qui ont le droit « prixAchat ».
 */
export interface Cout {
  id: number
  prixAchat: number
}

export interface LigneVente {
  produitId: number
  nom: string
  prixVente: number
  /** Coût au moment de la vente (seulement si le vendeur a le droit de voir les prix d'achat). */
  prixAchat?: number
  quantite: number
}

export type ModePaiement = 'Espèces' | 'Mobile money' | 'Crédit client'

export interface Vente {
  id: number
  /** Date et heure locales, format AAAA-MM-JJTHH:MM */
  date: string
  lignes: LigneVente[]
  /** Total payé, remise déduite. */
  total: number
  /** Remise en francs (comptes autorisés uniquement). */
  remise?: number
  /** Ancien champ : employé choisi à la main. */
  vendeurId?: number
  /** Compte qui a fait la vente (en minuscules). */
  vendeurEmail?: string
  vendeurNom?: string
  paiement: ModePaiement
  /** Somme donnée par le client en espèces, pour calculer la monnaie. */
  montantRecu?: number
  /** Nom ou téléphone du client, imprimé sur le reçu (facultatif). */
  client?: string
}

/** Numéro lisible du reçu : R + AAMMJJ + 4 derniers chiffres de l'identifiant. */
export const numeroRecu = (v: Pick<Vente, 'id' | 'date'>) =>
  `R${v.date.slice(2, 10).replace(/-/g, '')}-${String(v.id).slice(-4)}`

export interface Employe {
  id: number
  /** Nom complet affiché partout (« Prénom Nom »). */
  nom: string
  /** Prénom et nom de famille séparés (montrés au client dans son espace). */
  prenom?: string
  nomFamille?: string
  poste: string
  telephone: string
  salaire: number
  dateEmbauche: string
  /** E-mail du compte « espace membre » relié à cette fiche (facultatif). */
  email?: string
}

/** Postes proposés à l'inscription dans l'espace membre. */
export const POSTES_MEMBRE = ['Technicien', 'Commercial', 'Stagiaire', 'Autre'] as const

/** Demande d'inscription à l'espace membre (validée ou refusée par l'administrateur). */
export interface Inscription {
  /** E-mail du compte (clé). */
  email: string
  nom: string
  telephone: string
  poste: string
  /** Date et heure AAAA-MM-JJTHH:MM */
  date: string
  statut: 'En attente' | 'Acceptée' | 'Refusée'
  /** Fiche employé créée ou reliée à l'acceptation. */
  employeId?: number
}

export const STATUTS_TACHE = ['À faire', 'En cours', 'Terminée', 'Annulée'] as const
export type StatutTache = (typeof STATUTS_TACHE)[number]
export const PRIORITES = ['Normale', 'Haute', 'Urgente'] as const
export type Priorite = (typeof PRIORITES)[number]

/** Tâche confiée à un membre de l'équipe (technicien, commercial, stagiaire…). */
export interface Tache {
  id: number
  titre: string
  description: string
  employeId: number
  /** Date prévue AAAA-MM-JJ */
  date: string
  /** Heure HH:MM (facultatif) */
  heure: string
  lieu: string
  clientId?: number
  priorite: Priorite
  statut: StatutTache
  /** Compte rendu écrit par le membre depuis son espace. */
  compteRendu: string
  creeLe: string
  /** Dernier envoi au membre (bouton « Envoyer ») : relance son alerte. */
  annonceLe?: string
}

export type EtatPresence = 'P' | 'R' | 'A'

export interface Presence {
  /** Date locale AAAA-MM-JJ */
  date: string
  employeId: number
  etat: EtatPresence
}

export type TypePaiement = 'Salaire' | 'Avance' | 'Prime'

export interface Paiement {
  id: number
  employeId: number
  type: TypePaiement
  montant: number
  date: string
  /** Mois de salaire concerné, AAAA-MM */
  mois: string
}

export const CATEGORIES_DEPENSE = [
  'Loyer',
  'Électricité et eau',
  'Transport',
  'Téléphone et internet',
  'Fournitures',
  'Entretien et réparations',
  'Impôts et taxes',
  'Publicité',
  'Autre',
] as const

/** Une dépense de la boutique (hors achats de marchandise, déjà comptés via le prix d'achat). */
export interface Depense {
  id: number
  /** Date locale AAAA-MM-JJ */
  date: string
  libelle: string
  categorie: string
  montant: number
  note: string
}

export const TYPES_REALISATION = ['Réalisation', 'Projet', 'Produit', 'Service'] as const

/** Un élément présenté sur la vitrine publique. */
export interface Realisation {
  id: number
  titre: string
  type: string
  /** Client, lieu ou partenaire (facultatif). */
  client: string
  date: string
  description: string
  /** Photos compressées (data URL JPEG), la première sert de couverture. */
  images: string[]
  /** Visible sur la vitrine publique. */
  publie: boolean
  /** Mis en avant en haut de la vitrine. */
  enAvant: boolean
}

/** Textes et coordonnées affichés sur la vitrine (un seul enregistrement, cle = 'site'). */
export interface InfosVitrine {
  cle: 'site'
  nom: string
  slogan: string
  presentation: string
  aPropos: string
  telephone: string
  whatsapp: string
  email: string
  adresse: string
  horaires: string
  /** Pages des réseaux sociaux (adresses complètes, ex. https://www.facebook.com/…), vides = non affichées. */
  facebook?: string
  instagram?: string
  tiktok?: string
  linkedin?: string
  youtube?: string
  /**
   * Clé CallMeBot : les commandes de la boutique arrivent automatiquement sur le WhatsApp de l'entreprise.
   * Gardée sur le serveur, qui envoie l'alerte : les visiteurs ne reçoivent que « alerteWhatsapp ».
   */
  alerteWhatsappCle?: string
  /** Posé par le serveur pour les visiteurs : l'alerte WhatsApp des commandes est active. */
  alerteWhatsapp?: boolean
}

export const INFOS_VITRINE_DEFAUT: InfosVitrine = {
  cle: 'site',
  nom: 'Cyberlink Afrique',
  slogan: 'Qualité, sérieux et proximité',
  presentation: 'Découvrez nos réalisations, nos projets et nos produits.',
  aPropos: '',
  telephone: '',
  whatsapp: '',
  email: '',
  adresse: '',
  horaires: '',
}

/** Un client de l'entreprise. */
export interface Client {
  id: number
  nom: string
  telephone: string
  email: string
  adresse: string
  note: string
  /** Date locale AAAA-MM-JJ */
  creeLe: string
  /** Code personnel pour ouvrir l'espace client sur le site (absent = accès fermé). */
  codeAcces?: string
  /** Localisation partagée par le client depuis son espace (GPS du téléphone). */
  position?: Position
}

/** Point GPS partagé par le client, avec un repère pour trouver l'endroit. */
export interface Position {
  lat: number
  lng: number
  /** Précision en mètres annoncée par le téléphone. */
  precision?: number
  /** Indication du client : « portail bleu après la pharmacie »… */
  repere?: string
  /** Date et heure du partage (ISO). */
  le: string
}

export const STATUTS_PROJET = ['En étude', 'En cours', 'En pause', 'Terminé', 'Annulé'] as const
export type StatutProjet = (typeof STATUTS_PROJET)[number]

/** Un projet réalisé pour un client (suivi visible dans son espace client). */
export interface Projet {
  id: number
  clientId: number
  titre: string
  /** Description visible par le client. */
  description: string
  statut: StatutProjet
  /** Avancement en pourcentage (0 à 100). */
  avancement: number
  dateDebut: string
  /** Date de fin prévue. */
  dateFin: string
  /** Montant du projet en francs (0 si non renseigné). */
  montant: number
  /** Note interne : jamais montrée au client. */
  note: string
}

export const STATUTS_RDV = ['À confirmer', 'Confirmé', 'Effectué', 'Annulé'] as const
export type StatutRdv = (typeof STATUTS_RDV)[number]

/** Un rendez-vous avec un client (visite, réunion, installation…). */
export interface RendezVous {
  id: number
  clientId: number
  objet: string
  /** Date AAAA-MM-JJ */
  date: string
  /** Heure HH:MM */
  heure: string
  lieu: string
  technicienId?: number
  statut: StatutRdv
  /** Note interne : jamais montrée au client. */
  note: string
}

export interface LigneDevis {
  designation: string
  quantite: number
  prixUnitaire: number
}

/** Pièces commerciales gérées comme les proformas (même saisie, même impression officielle). */
export const TYPES_PIECE = {
  proforma: {
    titre: 'Facture proforma',
    court: 'Proforma',
    pluriel: 'Factures proforma',
    prefixe: 'PRO',
    arrete: 'la présente facture proforma',
    prix: true,
    validite: true,
  },
  devis: {
    titre: 'Devis',
    court: 'Devis',
    pluriel: 'Devis',
    prefixe: 'DEV',
    arrete: 'le présent devis',
    prix: true,
    validite: true,
  },
  'bon-commande': {
    titre: 'Bon de commande',
    court: 'Bon de commande',
    pluriel: 'Bons de commande',
    prefixe: 'BC',
    arrete: 'le présent bon de commande',
    prix: true,
    validite: false,
  },
  'bon-livraison': {
    titre: 'Bon de livraison',
    court: 'Bon de livraison',
    pluriel: 'Bons de livraison',
    prefixe: 'BL',
    arrete: '',
    prix: false,
    validite: false,
  },
} as const
export type TypePiece = keyof typeof TYPES_PIECE
/** Les anciennes pièces sans type sont des proformas. */
export const typePiece = (d: Pick<Devis, 'type'>): TypePiece => d.type ?? 'proforma'

export const STATUTS_DEVIS = ['Brouillon', 'Envoyé', 'Accepté', 'Refusé'] as const
export type StatutDevis = (typeof STATUTS_DEVIS)[number]

export interface Devis {
  id: number
  /** Proforma (par défaut), devis, bon de commande ou bon de livraison. */
  type?: TypePiece
  /** ex. D2026-007 */
  numero: string
  clientId: number
  date: string
  /** Date limite de validité du devis. */
  validite: string
  objet: string
  lignes: LigneDevis[]
  /** Remise en francs. */
  remise: number
  statut: StatutDevis
  note: string
  /** Réponse donnée par le client depuis son espace. */
  reponseClient?: { decision: 'Accepté' | 'Refusé'; le: string; message?: string }
}

/** Facture définitive : numérotée à l'émission, puis plus modifiable (seulement payée ou annulée). */
export const STATUTS_FACTURE = ['Brouillon', 'Émise', 'Annulée'] as const
export type StatutFacture = (typeof STATUTS_FACTURE)[number]
export const MODES_PAIEMENT = ['Espèces', 'Orange Money', 'Moov Money', 'Virement', 'Chèque'] as const

export interface PaiementFacture {
  date: string
  montant: number
  mode: string
}

export interface Facture {
  id: number
  /** Numéro légal, donné à l'émission : FAC-2026-001 (vide tant que la facture est un brouillon). */
  numero: string
  clientId: number
  /** Date de la facture AAAA-MM-JJ */
  date: string
  /** Date limite de paiement. */
  echeance: string
  objet: string
  lignes: LigneDevis[]
  remise: number
  note: string
  statut: StatutFacture
  paiements: PaiementFacture[]
  /** Facture proforma d'origine. */
  devisId?: number
  /** Raison de l'annulation. */
  motifAnnulation?: string
}

export const dejaPaye = (f: Pick<Facture, 'paiements'>) => (f.paiements ?? []).reduce((s, p) => s + p.montant, 0)

export const totalDevis = (d: Pick<Devis, 'lignes' | 'remise'>) =>
  d.lignes.reduce((s, l) => s + l.quantite * l.prixUnitaire, 0) - (d.remise || 0)

export const TYPES_INTERVENTION = [
  'Installation',
  'Maintenance',
  'Dépannage',
  'Livraison',
  'Visite / métrage',
  'Autre',
] as const
export const STATUTS_INTERVENTION = ['À planifier', 'Planifiée', 'En cours', 'Terminée', 'Annulée'] as const
export type StatutIntervention = (typeof STATUTS_INTERVENTION)[number]

/** Un travail chez un client, confié à un ou plusieurs techniciens. */
/** Note laissée par le client sur le technicien (1 à 5 étoiles). */
export interface Evaluation {
  note: number
  commentaire: string
  le: string
}

/** Ce que le technicien constate en arrivant, avant toute intervention. */
export interface ConstatArrivee {
  le: string
  /** État des équipements / de l'installation à l'arrivée. */
  etat: string
  /** Anomalies, risques ou dégâts constatés. */
  anomalies: string
  technicien: string
}

export const ETATS_FINAUX = ['Fonctionnel', 'Partiellement fonctionnel', 'Non fonctionnel'] as const

/** Compte rendu de fin d'intervention, signé par le client sur l'écran du technicien. */
export interface CompteRendu {
  le: string
  travaux: string
  pieces: string
  recommandations: string
  etatFinal: (typeof ETATS_FINAUX)[number]
  /** Nom de la personne qui a signé pour le client. */
  signataire: string
  /** Signature dessinée (image PNG en data URL). */
  signature: string
  technicien: string
}

export interface Intervention {
  id: number
  clientId: number
  titre: string
  type: string
  /** Date prévue AAAA-MM-JJ (vide si pas encore planifiée). */
  date: string
  heure: string
  /** Employés affectés. */
  technicienIds: number[]
  statut: StatutIntervention
  adresse: string
  /** Compte rendu du technicien. */
  rapport: string
  devisId?: number
  /** Contrat de maintenance à l'origine de l'intervention. */
  contratId?: number
  /** Le technicien a signalé la fin du travail (AAAA-MM-JJTHH:MM) : le client doit la valider. */
  finSignaleeLe?: string
  /** Fin des travaux validée par le client (l'intervention est alors Terminée). */
  valideeLe?: string
  /** Problème signalé par le client à la place de la validation. */
  retourClient?: { le: string; message: string }
  /** Dernier envoi au client et aux techniciens (bouton « Envoyer ») : relance leurs alertes. */
  annonceLe?: string
  /** Le client a confirmé la venue du technicien (AAAA-MM-JJTHH:MM). */
  arriveeLe?: string
  /** Note du client sur le travail du technicien, une fois l'intervention terminée. */
  evaluation?: Evaluation
  /** Constat du technicien à son arrivée, avant de commencer. */
  constat?: ConstatArrivee
  /** Compte rendu de fin, signé par le client sur l'écran (vaut validation des travaux). */
  compteRendu?: CompteRendu
}

/** Maintenance régulière d'un équipement chez un client (source des rappels). */
export interface ContratMaintenance {
  id: number
  clientId: number
  equipement: string
  /** Tous les combien de mois. */
  frequenceMois: number
  /** Date de la prochaine maintenance AAAA-MM-JJ. */
  prochaineDate: string
  technicienId?: number
  actif: boolean
  note: string
  /**
   * Contrat demandé par le client depuis son espace : « Demandé » → l'équipe vérifie et complète
   * → « Validé » (le client peut télécharger et imprimer le contrat) ou « Refusé ».
   * Absent : contrat saisi par l'équipe (sans document).
   */
  etat?: EtatContrat
  /** Numéro du contrat (ex. CM-2026-001), attribué à la validation. */
  numero?: string
  demandeLe?: string
  valideLe?: string
  /** Liste détaillée des équipements couverts (une ligne par équipement). */
  equipements?: string
  /** Adresse du site où se trouvent les équipements. */
  adresseSite?: string
  /** Signataire pour le client : nom et qualité (ex. Directeur). */
  representant?: string
  qualiteRepresentant?: string
  /** Références de l'entreprise cliente (facultatif). */
  ifuClient?: string
  rccmClient?: string
  /** Durée initiale en mois (12 par défaut), renouvelable par tacite reconduction. */
  dureeMois?: number
  /** Date d'effet AAAA-MM-JJ. */
  dateDebut?: string
  /** Redevance en FCFA par période de paiement. */
  redevance?: number
  paiement?: PeriodePaiement
  /** Délai de prise en charge d'une panne, en heures ouvrables. */
  delaiHeures?: number
  /** Message du client joint à sa demande. */
  messageClient?: string
  /** Raison du refus, montrée au client. */
  motifRefus?: string
  /** Signature du Prestataire, posée par l'administrateur à la validation. */
  signatureAdmin?: SignatureContrat
  /** Signature du client, posée dans son espace après lecture (le contrat passe « Signé »). */
  signatureClient?: SignatureContrat
}

/** Signature dessinée sur l'écran (image PNG en data URL), avec le nom du signataire et l'heure. */
export interface SignatureContrat {
  nom: string
  qualite?: string
  image: string
  le: string
}

export const ETATS_CONTRAT = ['Demandé', 'Validé', 'Signé', 'Refusé'] as const
export type EtatContrat = (typeof ETATS_CONTRAT)[number]
export const PERIODES_PAIEMENT = ['Mensuel', 'Trimestriel', 'Semestriel', 'Annuel'] as const
export type PeriodePaiement = (typeof PERIODES_PAIEMENT)[number]
/** Nombre de mois couverts par chaque période de paiement. */
export const MOIS_PAR_PERIODE: Record<PeriodePaiement, number> = {
  Mensuel: 1,
  Trimestriel: 3,
  Semestriel: 6,
  Annuel: 12,
}

/** Avis d'un client (saisi par l'équipe ou envoyé depuis le site). */
export interface Retour {
  id: number
  clientId?: number
  nom: string
  /** De 1 à 5 étoiles. */
  note: number
  commentaire: string
  date: string
  interventionId?: number
  source: 'Site' | 'Saisie'
  traite: boolean
  /** Affiché comme témoignage sur la vitrine. */
  publie: boolean
  /** Réponse ou action menée. */
  reponse: string
}

/** Ce qu'un client peut demander depuis le site ou son espace client. */
export const TYPES_DEMANDE = {
  devis: 'Devis',
  maintenance: 'Maintenance',
  service: 'Service',
  assistance: 'Assistance',
} as const
export type TypeDemandeClient = keyof typeof TYPES_DEMANDE

/** Lieu d'intervention (listes déroulantes du formulaire de demande). */
export const TYPES_ESPACE = [
  'Maison / villa',
  'Appartement',
  'Boutique / commerce',
  'Bureau',
  'Entreprise / usine',
  'École / établissement',
  'Hôtel / restaurant',
  'Entrepôt / magasin',
  'Chantier en construction',
  'Autre',
] as const
export const PAYS = [
  'Burkina Faso',
  'Côte d’Ivoire',
  'Mali',
  'Niger',
  'Ghana',
  'Togo',
  'Bénin',
  'Sénégal',
  'Autre pays',
] as const
export const VILLES_BURKINA = [
  'Ouagadougou',
  'Bobo-Dioulasso',
  'Koudougou',
  'Banfora',
  'Ouahigouya',
  'Kaya',
  'Tenkodogo',
  'Fada N’Gourma',
  'Dédougou',
  'Houndé',
  'Ziniaré',
  'Koupéla',
  'Manga',
  'Réo',
  'Gaoua',
  'Dori',
  'Pô',
  'Kombissiri',
  'Léo',
  'Orodara',
] as const

/** « Maison / villa · Secteur 22, Bobo-Dioulasso (Burkina Faso) » */
export function lieuDemande(d: Pick<Demande, 'typeEspace' | 'quartier' | 'ville' | 'pays'>): string {
  const lieu = [d.quartier, d.ville].filter(Boolean).join(', ')
  const pays = d.pays && d.pays !== 'Burkina Faso' ? ` (${d.pays})` : ''
  return [d.typeEspace, lieu ? lieu + pays : d.pays].filter(Boolean).join(' · ')
}

/** Demande envoyée par un visiteur depuis le site vitrine ou depuis son espace client. */
export interface Demande {
  id: number
  /** « commande » : commande passée depuis la boutique en ligne du site. */
  type: TypeDemandeClient | 'avis' | 'commande'
  nom: string
  telephone: string
  email: string
  message: string
  /** Note sur 5 (avis uniquement). */
  note?: number
  /** Date souhaitée par le client AAAA-MM-JJ (facultatif). */
  dateSouhaitee?: string
  /** Client identifié par son code d'accès (posé par la base en ligne, jamais par le visiteur). */
  clientId?: number
  /** Localisation jointe par le client à sa demande. */
  position?: Position
  /** Lieu d'intervention. */
  pays?: string
  ville?: string
  quartier?: string
  typeEspace?: string
  /** Date et heure AAAA-MM-JJTHH:MM */
  date: string
  traitee: boolean
  /** Avancement montré au client dans son espace (absent = « Reçue », ou « Prise en charge » si traitée). */
  statut?: StatutDemande
  /** Employé qui s'occupe de la demande (son nom, son contact et sa qualité sont montrés au client). */
  employeId?: number
  /** Intervention créée à partir de la demande (son avancement et ses techniciens sont repris). */
  interventionId?: number
  /** Date prévue AAAA-MM-JJ, annoncée au client. */
  datePrevue?: string
  heurePrevue?: string
  /**
   * Prise en charge validée par l'administrateur : l'intervention est confiée au technicien,
   * qui la reçoit dans son espace ; le client est prévenu dans le sien.
   */
  priseEnCharge?: { le: string; employeId: number; date?: string; heure?: string }
  /** Message de l'équipe au client, affiché dans son espace. */
  reponse?: string
  /** Début des travaux confirmé par le client (AAAA-MM-JJTHH:MM). */
  debutLe?: string
  /** Fin des travaux confirmée par le client. */
  finLe?: string
  /** Note du client (demande sans intervention ; sinon elle est sur l'intervention). */
  evaluation?: Evaluation
}

export const STATUTS_DEMANDE = ['Reçue', 'Prise en charge', 'Planifiée', 'En cours', 'Terminée', 'Annulée'] as const
export type StatutDemande = (typeof STATUTS_DEMANDE)[number]

/** Avancement d'une demande (les anciennes demandes n'ont que « traitée » oui/non). */
export const statutDemande = (d: Pick<Demande, 'statut' | 'traitee'>): StatutDemande =>
  d.statut ?? (d.traitee ? 'Prise en charge' : 'Reçue')

/** Nom complet d'un employé : « Prénom Nom ». */
export const nomEmploye = (e: Pick<Employe, 'nom' | 'prenom' | 'nomFamille'>) =>
  e.prenom || e.nomFamille ? [e.prenom, e.nomFamille].filter(Boolean).join(' ') : e.nom

/** Modification locale en attente d'envoi vers la base en ligne. */
export interface AEnvoyer {
  /** "table|clé" : une seule entrée par enregistrement. */
  id: string
  tbl: string
  cle: string
  ts: number
}

/** Base de données locale (IndexedDB) : les données restent dans le navigateur. */
export const db = new Dexie('gestion-boutique') as Dexie & {
  produits: EntityTable<Produit, 'id'>
  ventes: EntityTable<Vente, 'id'>
  employes: EntityTable<Employe, 'id'>
  presences: Dexie.Table<Presence, [string, number]>
  paiements: EntityTable<Paiement, 'id'>
  depenses: EntityTable<Depense, 'id'>
  realisations: EntityTable<Realisation, 'id'>
  vitrine: EntityTable<InfosVitrine, 'cle'>
  aEnvoyer: EntityTable<AEnvoyer, 'id'>
  clients: EntityTable<Client, 'id'>
  devis: EntityTable<Devis, 'id'>
  interventions: EntityTable<Intervention, 'id'>
  contrats: EntityTable<ContratMaintenance, 'id'>
  retours: EntityTable<Retour, 'id'>
  demandes: EntityTable<Demande, 'id'>
  couts: EntityTable<Cout, 'id'>
  projets: EntityTable<Projet, 'id'>
  rendezvous: EntityTable<RendezVous, 'id'>
  taches: EntityTable<Tache, 'id'>
  inscriptions: EntityTable<Inscription, 'email'>
  factures: EntityTable<Facture, 'id'>
}

db.version(1).stores({
  produits: '++id, nom, categorie',
  ventes: '++id, date, vendeurId',
  employes: '++id, nom',
  presences: '[date+employeId], date, employeId',
  paiements: '++id, employeId, mois',
})

db.version(2).stores({
  depenses: '++id, date, categorie',
  realisations: '++id, type, date',
  vitrine: 'cle',
  aEnvoyer: 'id, ts',
})

db.version(3).stores({
  clients: '++id, nom, telephone',
  devis: '++id, clientId, date, statut',
  interventions: '++id, clientId, date, statut, contratId',
  contrats: '++id, clientId, prochaineDate',
  retours: '++id, clientId, date',
  demandes: '++id, date',
})

// Version 4 : le prix d'achat quitte la fiche produit pour la table « couts ».
db.version(4)
  .stores({ couts: 'id' })
  .upgrade(async (tx) => {
    await deplacerPrixAchat(tx.table('produits'), tx.table('couts'), tx.table('aEnvoyer'))
  })

// Version 5 : espace clients (projets et rendez-vous).
db.version(5).stores({
  projets: '++id, clientId, statut',
  rendezvous: '++id, clientId, date',
})

// Version 6 : espace membre (tâches de l'équipe et inscriptions).
db.version(6).stores({
  taches: '++id, employeId, date, statut',
  inscriptions: 'email, statut',
})

// Version 7 : factures définitives.
db.version(7).stores({
  factures: '++id, numero, clientId, date, statut',
})

/** Tables partagées entre appareils (synchronisées avec la base en ligne). */
export const TABLES = [
  'produits',
  'ventes',
  'employes',
  'presences',
  'paiements',
  'depenses',
  'realisations',
  'vitrine',
  'clients',
  'devis',
  'interventions',
  'contrats',
  'retours',
  'demandes',
  'couts',
  'projets',
  'rendezvous',
  'taches',
  'inscriptions',
  'factures',
] as const

/** Range à part les prix d'achat encore présents dans les fiches produits (anciennes données). */
async function deplacerPrixAchat(produits: Dexie.Table, couts: Dexie.Table, aEnvoyer: Dexie.Table) {
  const anciens = (await produits.toArray()) as (Produit & { prixAchat?: number })[]
  const ts = Date.now()
  for (const { prixAchat, ...p } of anciens.filter((x) => x.prixAchat !== undefined)) {
    await couts.put({ id: p.id, prixAchat: prixAchat ?? 0 })
    await produits.put(p)
    for (const tbl of ['produits', 'couts']) await aEnvoyer.put({ id: `${tbl}|${p.id}`, tbl, cle: String(p.id), ts })
  }
}

/**
 * Identifiant unique, même entre plusieurs téléphones hors connexion :
 * horodatage en millisecondes x 1000 + nombre aléatoire (reste un entier exact en JavaScript).
 */
export function nouvelId(): number {
  return Date.now() * 1000 + Math.floor(Math.random() * 1000)
}

/** Clé d'un enregistrement sous forme de texte (les présences ont une clé double). */
export const cleTexte = (cle: unknown) => JSON.stringify(cle)

/** Marque utilisée pour ne pas renvoyer en ligne ce qui vient d'être reçu de la base en ligne. */
export const DEPUIS_EN_LIGNE = Symbol('depuisEnLigne')

const ecouteurs = new Set<() => void>()
/** Prévient la synchronisation qu'une modification locale attend d'être envoyée. */
export function surModificationLocale(f: () => void) {
  ecouteurs.add(f)
  return () => void ecouteurs.delete(f)
}

function noterModification(tbl: string, cle: unknown) {
  const c = cleTexte(cle)
  // Tout se passe hors de la transaction d'origine (déjà terminée quand les écouteurs lisent la base).
  void Dexie.ignoreTransaction(async () => {
    await db.aEnvoyer.put({ id: `${tbl}|${c}`, tbl, cle: c, ts: Date.now() })
    ecouteurs.forEach((f) => f())
  })
}

/**
 * Tables dont les changements de cette transaction ne doivent pas partir en ligne.
 * Ex. le stock déduit par une vente : c'est la base en ligne qui le déduit elle-même.
 */
export const NE_PAS_ENVOYER = Symbol('nePasEnvoyer')

/** Marque une transaction pour ne pas envoyer en ligne les changements de certaines tables. */
export function sansEnvoi(tables: string[]) {
  const tx = Dexie.currentTransaction as unknown as Record<symbol, unknown> | null
  if (tx) tx[NE_PAS_ENVOYER] = new Set(tables)
}

const depuisEnLigne = (trans: unknown, table: string) => {
  const t = trans as Record<symbol, unknown> | undefined
  return Boolean(t?.[DEPUIS_EN_LIGNE]) || Boolean((t?.[NE_PAS_ENVOYER] as Set<string> | undefined)?.has(table))
}

// Chaque ajout, modification ou suppression est noté pour être envoyé en ligne plus tard.
for (const t of TABLES) {
  const table = db.table(t)
  const autoId = table.schema.primKey.auto
  table.hook('creating', function (cle, obj, trans) {
    if (depuisEnLigne(trans, t)) return
    const id = cle ?? (autoId ? nouvelId() : undefined)
    this.onsuccess = (k) => noterModification(t, k)
    if (autoId && cle === undefined) {
      ;(obj as { id: number }).id = id as number
      return id
    }
  })
  table.hook('updating', function (_modifs, cle, _obj, trans) {
    if (depuisEnLigne(trans, t)) return
    this.onsuccess = () => noterModification(t, cle)
  })
  table.hook('deleting', function (cle, _obj, trans) {
    if (depuisEnLigne(trans, t)) return
    this.onsuccess = () => noterModification(t, cle)
  })
}

/** Exporte toutes les données en JSON (sauvegarde). */
export async function exporterDonnees(): Promise<string> {
  const data: Record<string, unknown[]> = {}
  for (const t of TABLES) data[t] = await db.table(t).toArray()
  return JSON.stringify({ version: 1, exporteLe: new Date().toISOString(), data }, null, 2)
}

/** Remplace toutes les données par celles d'une sauvegarde. */
export async function importerDonnees(json: string): Promise<void> {
  const parsed = JSON.parse(json) as { data?: Record<string, unknown[]> }
  if (!parsed.data) throw new Error('Fichier de sauvegarde invalide')
  await db.transaction('rw', [...TABLES.map((t) => db.table(t)), db.aEnvoyer], async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      await db.table(t).bulkAdd(parsed.data?.[t] ?? [])
    }
    await deplacerPrixAchat(db.produits, db.couts, db.aEnvoyer)
  })
}
