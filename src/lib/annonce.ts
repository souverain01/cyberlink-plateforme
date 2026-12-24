import { INFOS_VITRINE_DEFAUT, db, type Client, type Employe, type Intervention } from './db'
import { quandTexte } from './format'
import { lienEspace } from './espaceClient'

/** Une personne à prévenir sur WhatsApp, avec le message déjà écrit. */
export interface Destinataire {
  /** Libellé du bouton (« Client : Mariam Traoré »). */
  nom: string
  telephone: string
  message: string
}

/** Messages WhatsApp annonçant une intervention au client et à ses techniciens. */
export async function messagesAnnonce(
  v: Pick<Intervention, 'titre' | 'type' | 'date' | 'heure' | 'adresse' | 'technicienIds'>,
  client: Client | undefined,
  employes: Employe[],
): Promise<Destinataire[]> {
  const infos = { ...INFOS_VITRINE_DEFAUT, ...(await db.vitrine.get('site')) }
  const techs = employes.filter((e) => v.technicienIds.includes(e.id))
  const quand = v.date ? quandTexte(v.date, v.heure) : 'à une date que le technicien vous confirmera'
  const equipe = techs.map((e) => `${e.nom}${e.telephone ? ` (${e.telephone})` : ''}`).join(', ')
  const p = client?.position
  const itineraire = p ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}` : ''
  const pourClient: Destinataire[] = client?.telephone
    ? [
        {
          nom: `Client : ${client.nom}`,
          telephone: client.telephone,
          message: [
            `Bonjour ${client.nom},`,
            `Votre intervention « ${v.titre} » est prévue ${quand}${v.adresse ? `, à ${v.adresse}` : ''}.`,
            ...(equipe ? [`${techs.length > 1 ? 'Vos techniciens' : 'Votre technicien'} : ${equipe}.`] : []),
            ...(client.codeAcces
              ? [`Suivez l'avancement dans votre espace client : ${lienEspace(client.codeAcces)}`]
              : []),
            infos.nom,
          ].join('\n'),
        },
      ]
    : []
  const pourTechs: Destinataire[] = techs
    .filter((e) => e.telephone)
    .map((e) => ({
      nom: `Technicien : ${e.nom}`,
      telephone: e.telephone,
      message: [
        `Bonjour ${e.prenom || e.nom}, intervention confiée :`,
        `• ${v.titre} (${v.type})`,
        `• Quand : ${quand}`,
        `• Client : ${client?.nom ?? ''}${client?.telephone ? ` — ${client.telephone}` : ''}`,
        ...(v.adresse ? [`• Adresse : ${v.adresse}`] : []),
        ...(p?.repere ? [`• Repère : ${p.repere}`] : []),
        ...(itineraire ? [`• Itinéraire : ${itineraire}`] : []),
        ...(techs.length > 1
          ? [
              `• Avec : ${techs
                .filter((x) => x.id !== e.id)
                .map((x) => x.nom)
                .join(', ')}`,
            ]
          : []),
        `Détails et compte rendu dans votre espace membre : ${location.origin}${location.pathname}#/membre`,
      ].join('\n'),
    }))
  return [...pourClient, ...pourTechs]
}
