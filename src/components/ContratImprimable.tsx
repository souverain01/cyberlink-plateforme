import type { ReactNode } from 'react'
import { Bouton } from './ui'
import { PageDocument } from './Document'
import { ENTREPRISE, nombreEnLettres } from '../lib/entreprise'
import { dateFr, fcfa } from '../lib/format'
import { MOIS_PAR_PERIODE, type ContratMaintenance, type SignatureContrat } from '../lib/db'

/** Ce qu'il faut savoir du client pour l'imprimer en tête du contrat. */
export interface ClientContrat {
  nom: string
  telephone?: string
  email?: string
  adresse?: string
}

const frequenceTexte = (m: number) =>
  m === 1 ? 'chaque mois' : m === 12 ? 'une fois par an' : m === 24 ? 'tous les deux ans' : `tous les ${m} mois`

const visitesParAn = (m: number) =>
  m >= 12 ? (m === 12 ? 'une (1) visite' : 'une (1) visite tous les deux ans') : `${12 / m} visites`

const PERIODE_TEXTE = {
  Mensuel: 'mensuellement',
  Trimestriel: 'trimestriellement',
  Semestriel: 'semestriellement',
  Annuel: 'annuellement',
}

function Article({ n, titre, children }: { n: number; titre: string; children: ReactNode }) {
  return (
    <section className="mt-2 break-inside-avoid-page">
      <h3 className="font-bold text-[#1b5f8c] uppercase">
        Article {n} – {titre}
      </h3>
      <div className="mt-0.5 space-y-0.5 text-justify">{children}</div>
    </section>
  )
}

const quandSigne = (x: string) => `${dateFr(x.slice(0, 10))} à ${x.slice(11, 16)}`

/** Bloc de signature : image signée sur l'écran, ou espace vide pour signer à la main. */
function BlocSignature({ s, mention }: { s?: SignatureContrat; mention: string }) {
  return s ? (
    <>
      <img src={s.image} alt={`Signature de ${s.nom}`} className="h-16 w-auto max-w-full" />
      <p className="text-[#5d6670]">
        {s.nom}
        {s.qualite ? `, ${s.qualite}` : ''} · signé électroniquement le {quandSigne(s.le)}
      </p>
    </>
  ) : (
    <>
      <p className="mt-1 text-[#5d6670] italic">{mention}</p>
      <div className="h-16" />
    </>
  )
}

/**
 * Contrat de maintenance prêt à imprimer (2 pages A4), avec l'en-tête et le pied de page officiels.
 * Signé sur l'écran par l'administrateur puis par le client (ou imprimé et signé à la main).
 * `actions` : contenu affiché sous le document (ex. zone de signature du client), jamais imprimé.
 */
export function ContratImprimable({
  contrat: c,
  client,
  fermer,
  actions,
}: {
  contrat: ContratMaintenance
  client: ClientContrat
  fermer: () => void
  actions?: ReactNode
}) {
  const derniere = [c.signatureAdmin?.le, c.signatureClient?.le].filter(Boolean).sort().pop()
  const deuxSignatures = Boolean(c.signatureAdmin && c.signatureClient)
  const e = ENTREPRISE
  const duree = c.dureeMois ?? 12
  const paiement = c.paiement ?? 'Annuel'
  const redevance = c.redevance ?? 0
  const annuel = redevance * (12 / MOIS_PAR_PERIODE[paiement])
  const delai = c.delaiHeures ?? 48
  const liste = (c.equipements || c.equipement)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const signataire = c.representant
    ? `${c.representant}${c.qualiteRepresentant ? `, en qualité de ${c.qualiteRepresentant}` : ''}`
    : 'son représentant dûment habilité'

  return (
    <div className="zone-impression fixed inset-0 z-50 overflow-y-auto bg-black/60 p-4 print:bg-white print:p-0">
      <div className="mx-auto mb-3 flex max-w-3xl flex-wrap justify-end gap-2 print:hidden">
        <Bouton onClick={() => print()}>Imprimer / Enregistrer en PDF</Bouton>
        <Bouton variante="doux" className="bg-fond" onClick={fermer}>
          Fermer
        </Bouton>
      </div>
      <PageDocument
        numero={c.numero}
        className="mx-auto max-w-3xl rounded-xl p-6 text-[11.5px] leading-snug sm:p-8 print:max-w-none print:rounded-none print:p-0 print:text-[10.5px]"
      >
        <h2 className="text-center font-titre text-lg font-extrabold uppercase underline">Contrat de maintenance</h2>
        <p className="mb-2 text-center font-semibold">
          N° {c.numero ?? '—'} · Prise d’effet le {c.dateDebut ? dateFr(c.dateDebut) : '—'}
        </p>

        <p className="font-bold">ENTRE LES SOUSSIGNÉS :</p>
        <p className="text-justify">
          <b>{e.raisonSociale}</b>, société à responsabilité limitée immatriculée au Registre du Commerce et du Crédit
          Mobilier sous le n° {e.rccm}, Identifiant Financier Unique (IFU) n° {e.ifu}, dont le siège social est à{' '}
          {e.siege}, joignable au {e.contacts} et à l’adresse {e.email}, représentée par {e.responsable}, dûment
          habilité(e) à cet effet, ci-après dénommée <b>« le Prestataire »</b>, d’une part ;
        </p>
        <p className="mt-1 font-bold">ET :</p>
        <p className="text-justify">
          <b>{client.nom.toUpperCase()}</b>
          {c.rccmClient && `, RCCM n° ${c.rccmClient}`}
          {c.ifuClient && `, IFU n° ${c.ifuClient}`}
          {client.adresse && `, situé(e) à ${client.adresse}`}
          {client.telephone && `, téléphone ${client.telephone}`}
          {client.email && `, e-mail ${client.email}`}, représenté(e) par {signataire}, ci-après dénommé(e){' '}
          <b>« le Client »</b>, d’autre part.
        </p>
        <p className="mt-1">
          Le Prestataire et le Client sont ensemble dénommés « les Parties ». <b>IL A ÉTÉ CONVENU CE QUI SUIT :</b>
        </p>

        <Article n={1} titre="Objet">
          <p>
            Le présent contrat définit les conditions dans lesquelles le Prestataire assure la maintenance préventive et
            corrective des équipements désignés à l’article 2 (ci-après « les Équipements »).
          </p>
        </Article>

        <Article n={2} titre="Équipements couverts et lieu d’exécution">
          <ul className="list-disc pl-5">
            {liste.map((l, k) => (
              <li key={k}>{l}</li>
            ))}
          </ul>
          <p>
            Lieu d’exécution : {c.adresseSite || client.adresse || 'site du Client'}. Tout équipement non listé, ou
            ajouté ultérieurement, n’est couvert qu’après signature d’un avenant écrit.
          </p>
        </Article>

        <Article n={3} titre="Prestations incluses">
          <p>
            <b>a) Maintenance préventive :</b> {visitesParAn(c.frequenceMois)} par an ({frequenceTexte(c.frequenceMois)}
            ), à une date convenue entre les Parties, comprenant le contrôle, le nettoyage, les réglages et mises à jour
            nécessaires, les tests de bon fonctionnement et la remise d’un compte rendu d’intervention.
          </p>
          <p>
            <b>b) Maintenance corrective :</b> diagnostic et remise en état des Équipements en cas de panne signalée par
            le Client, main-d’œuvre comprise. Le Prestataire s’engage à prendre en charge la demande dans un délai de{' '}
            {delai} heures ouvrables à compter de son signalement (jours ouvrables, de 8 h à 18 h).
          </p>
          <p>
            <b>c) Assistance :</b> conseil et assistance par téléphone, WhatsApp ou à distance aux heures ouvrables.
          </p>
        </Article>

        <Article n={4} titre="Exclusions">
          <p>
            Sont exclus du contrat et font l’objet d’un devis préalable accepté par le Client : les pièces détachées,
            consommables et équipements de remplacement ; les interventions rendues nécessaires par une mauvaise
            utilisation, une négligence, l’intervention d’un tiers non autorisé, un défaut d’alimentation électrique ou
            de climatisation, une surtension, la foudre, l’incendie, l’inondation, le vol ou le vandalisme ; le
            déplacement, l’extension ou la modification des installations ; la récupération de données.
          </p>
        </Article>

        <Article n={5} titre="Obligations du Prestataire">
          <p>
            Le Prestataire exécute ses prestations avec diligence, par un personnel qualifié et selon les règles de
            l’art. Il est tenu d’une obligation de moyens. Il informe le Client de tout constat pouvant affecter le bon
            fonctionnement ou la sécurité des Équipements.
          </p>
        </Article>

        <Article n={6} titre="Obligations du Client">
          <p>
            Le Client s’engage à : donner libre accès aux Équipements et aux locaux aux dates convenues ; utiliser les
            Équipements conformément à leur destination ; assurer une alimentation électrique conforme ; signaler sans
            délai toute panne ; ne pas faire intervenir un tiers sur les Équipements sans l’accord du Prestataire ;
            effectuer régulièrement la sauvegarde de ses données, dont il demeure seul responsable ; régler les sommes
            dues aux échéances convenues.
          </p>
        </Article>

        <Article n={7} titre="Prix et modalités de paiement">
          <p>
            En contrepartie des prestations, le Client verse une redevance de <b>{fcfa(redevance)}</b> (
            {nombreEnLettres(redevance)} francs CFA), payable {PERIODE_TEXTE[paiement]} et d’avance, soit {fcfa(annuel)}{' '}
            par an. Les factures sont payables dans un délai de quinze (15) jours à compter de leur réception. Le prix
            est ferme pour la durée initiale ; il peut être révisé à chaque renouvellement, sous réserve d’en informer
            le Client par écrit au moins un (1) mois avant l’échéance.
          </p>
          <p>
            À défaut de paiement à l’échéance, et après une mise en demeure restée sans effet pendant quinze (15) jours,
            le Prestataire peut suspendre ses prestations jusqu’au paiement intégral, sans que cette suspension ne
            constitue une résiliation ni ne dispense le Client du paiement des sommes dues.
          </p>
        </Article>

        <Article n={8} titre="Durée et renouvellement">
          <p>
            Le contrat prend effet le {c.dateDebut ? dateFr(c.dateDebut) : '—'} pour une durée de {duree} mois. Il est
            ensuite renouvelé par tacite reconduction pour des périodes successives de même durée, sauf dénonciation par
            l’une des Parties, par écrit, au moins trente (30) jours avant la date d’échéance.
          </p>
        </Article>

        <Article n={9} titre="Résiliation">
          <p>
            En cas de manquement grave de l’une des Parties à ses obligations, non réparé dans un délai de quinze (15)
            jours suivant la réception d’une mise en demeure écrite, l’autre Partie peut résilier le contrat de plein
            droit, par écrit, sans préjudice de tous dommages et intérêts. Toute période de facturation entamée reste
            due.
          </p>
        </Article>

        <Article n={10} titre="Responsabilité">
          <p>
            La responsabilité du Prestataire ne peut être engagée qu’en cas de faute prouvée et pour les seuls dommages
            directs. Elle est exclue pour les dommages indirects, tels que perte d’exploitation, de chiffre d’affaires
            ou de données. Sauf faute lourde ou intentionnelle, elle est limitée, toutes causes confondues, au montant
            des redevances effectivement perçues au titre des douze (12) derniers mois.
          </p>
        </Article>

        <Article n={11} titre="Force majeure">
          <p>
            Aucune Partie n’est responsable d’un manquement résultant d’un cas de force majeure. Les obligations
            concernées sont suspendues pendant sa durée ; si celle-ci excède trente (30) jours, chaque Partie peut
            résilier le contrat par écrit, sans indemnité.
          </p>
        </Article>

        <Article n={12} titre="Confidentialité et données personnelles">
          <p>
            Chaque Partie garde confidentielles les informations dont elle a connaissance à l’occasion du contrat. Le
            Prestataire n’accède aux données du Client que dans la mesure nécessaire à ses prestations, et les traite
            conformément à la réglementation en vigueur au Burkina Faso relative à la protection des données à caractère
            personnel.
          </p>
        </Article>

        <Article n={13} titre="Droit applicable et litiges">
          <p>
            Le contrat est régi par le droit burkinabè et les Actes uniformes de l’OHADA. Les Parties s’efforcent de
            régler à l’amiable tout différend dans un délai de trente (30) jours. À défaut, le litige est porté devant
            les juridictions compétentes de Bobo-Dioulasso.
          </p>
        </Article>

        <Article n={14} titre="Dispositions générales">
          <p>
            Le présent contrat exprime l’intégralité de l’accord des Parties ; toute modification fait l’objet d’un
            avenant écrit et signé. Si une clause était déclarée nulle, les autres demeureraient en vigueur. Le fait de
            ne pas se prévaloir d’une clause ne vaut pas renonciation à s’en prévaloir. Les notifications sont faites
            par écrit (courrier remis contre décharge ou e-mail) aux adresses indiquées ci-dessus.
          </p>
        </Article>

        <p className="mt-3 break-inside-avoid">
          {deuxSignatures && derniere
            ? `Fait à Bobo-Dioulasso, le ${dateFr(derniere.slice(0, 10))}, et signé électroniquement par les Parties, qui reconnaissent à leur signature électronique la même valeur qu’une signature manuscrite. Chaque Partie en conserve un exemplaire.`
            : 'Fait à Bobo-Dioulasso, le ____ / ____ / ________, en deux (2) exemplaires originaux, dont un pour chaque Partie. Chaque page doit être paraphée par les Parties.'}
        </p>
        <div className="mt-2 grid grid-cols-2 gap-8 break-inside-avoid">
          <div>
            <p className="font-bold underline">Pour le Prestataire</p>
            <p>
              {e.raisonSociale}
              <br />
              {e.responsable}
            </p>
            <BlocSignature s={c.signatureAdmin} mention="Signature et cachet" />
          </div>
          <div>
            <p className="font-bold underline">Pour le Client</p>
            <p>
              {client.nom}
              <br />
              {c.representant ? signataire : 'Nom et qualité : ______________________'}
            </p>
            {c.signatureClient && <p className="font-semibold">Lu et approuvé</p>}
            <BlocSignature s={c.signatureClient} mention="Signature précédée de la mention « Lu et approuvé »" />
          </div>
        </div>
      </PageDocument>
      {actions && <div className="mx-auto mt-4 max-w-3xl print:hidden">{actions}</div>}
    </div>
  )
}
