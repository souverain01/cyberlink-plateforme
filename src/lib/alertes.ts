import { useLiveQuery } from 'dexie-react-hooks'
import { db, TYPES_DEMANDE } from './db'
import { aLeDroit, type Profil } from './droits'
import { echeance } from './statuts'
import { dateFr, jour } from './format'

export type GenreAlerte = 'demande' | 'devis' | 'travail' | 'maintenance' | 'rdv' | 'stock' | 'equipe' | 'avis'

export interface Alerte {
  /** Identifiant stable : une alerte déjà vue ne revient pas (sauf si la situation change). */
  id: string
  genre: GenreAlerte
  titre: string
  detail: string
  /** Adresse à ouvrir (« #gestion/devis/42 »…), facultative. */
  lien?: string
  /** Date de l'événement (AAAA-MM-JJ ou AAAA-MM-JJTHH:MM), pour le tri. */
  quand: string
}

const FINIES = ['Terminée', 'Annulée']

/** Tout ce qui demande l'attention du compte connecté, selon ses droits. */
export function useAlertes(profil: Profil): Alerte[] | undefined {
  return useLiveQuery(async () => {
    const peut = (d: Parameters<typeof aLeDroit>[1]) => aLeDroit(profil, d)
    const a: Alerte[] = []
    const aujourdhui = jour()
    const tousClients = await db.clients.toArray()
    const clients = new Map(tousClients.map((c) => [c.id, c.nom]))
    const nomClient = (id?: number) => (id ? (clients.get(id) ?? 'Client') : 'Client')

    if (peut('clients')) {
      for (const d of await db.demandes.filter((x) => !x.traitee && x.type !== 'avis').toArray())
        a.push({
          id: `demande-${d.id}`,
          genre: 'demande',
          titre:
            d.type === 'commande'
              ? `Commande en ligne de ${d.nom}`
              : `Demande de ${(TYPES_DEMANDE as Record<string, string>)[d.type]?.toLowerCase() ?? d.type} : ${d.nom}`,
          detail: d.message.slice(0, 90) || d.telephone,
          lien: 'demandes',
          quand: d.date,
        })
      const ilYa7J = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10)
      for (const c of tousClients)
        if (c.position && c.position.le >= ilYa7J)
          a.push({
            id: `position-${c.id}-${c.position.le}`,
            genre: 'travail',
            titre: `${c.nom} a partagé sa localisation`,
            detail: c.position.repere || c.adresse || 'Position GPS reçue depuis l’espace client',
            lien: `clients/${c.id}`,
            quand: c.position.le,
          })
      for (const d of await db.demandes.filter((x) => Boolean(x.debutLe || x.evaluation)).toArray()) {
        const qui = nomClient(d.clientId)
        if (d.debutLe && d.debutLe >= ilYa7J && !d.finLe)
          a.push({
            id: `demande-debut-${d.id}-${d.debutLe}`,
            genre: 'travail',
            titre: `${qui} confirme le début des travaux`,
            detail: d.message.slice(0, 90),
            lien: 'demandes',
            quand: d.debutLe,
          })
        if (d.finLe && d.finLe >= ilYa7J)
          a.push({
            id: `demande-fin-${d.id}`,
            genre: 'devis',
            titre: `${qui} confirme la fin des travaux`,
            detail: d.message.slice(0, 90),
            lien: 'demandes',
            quand: d.finLe,
          })
        if (d.evaluation && d.evaluation.le >= ilYa7J)
          a.push({
            id: `demande-evaluation-${d.id}`,
            genre: 'avis',
            titre: `${qui} a noté le travail ${d.evaluation.note}/5`,
            detail: d.evaluation.commentaire ? `« ${d.evaluation.commentaire.slice(0, 80)} »` : d.message.slice(0, 90),
            lien: 'demandes',
            quand: d.evaluation.le,
          })
      }
      const ilYa30Jours = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10)
      for (const d of await db.devis
        .filter((x) => Boolean(x.reponseClient && x.reponseClient.le >= ilYa30Jours))
        .toArray())
        a.push({
          id: `devis-${d.id}-${d.reponseClient!.le}`,
          genre: 'devis',
          titre: `Devis ${d.numero} ${d.reponseClient!.decision === 'Accepté' ? 'accepté' : 'refusé'} par ${nomClient(d.clientId)}`,
          detail: d.reponseClient!.message ?? d.objet,
          lien: `devis/${d.id}`,
          quand: d.reponseClient!.le,
        })
      for (const i of await db.interventions
        .filter((x) => !FINIES.includes(x.statut) && x.technicienIds.length === 0)
        .toArray())
        a.push({
          id: `sans-technicien-${i.id}`,
          genre: 'travail',
          titre: `Intervention sans technicien : ${i.titre}`,
          detail: `${nomClient(i.clientId)} · aucun employé n'a « Technicien » comme poste`,
          lien: `interventions/${i.id}`,
          quand: aujourdhui,
        })
      const ilYa7Jours = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10)
      for (const i of await db.interventions.toArray()) {
        if (i.retourClient && !i.finSignaleeLe && !FINIES.includes(i.statut))
          a.push({
            id: `retour-${i.id}-${i.retourClient.le}`,
            genre: 'avis',
            titre: `${nomClient(i.clientId)} signale un problème : ${i.titre}`,
            detail: i.retourClient.message.slice(0, 90),
            lien: `interventions/${i.id}`,
            quand: i.retourClient.le,
          })
        if (i.arriveeLe && i.arriveeLe >= ilYa7Jours && !FINIES.includes(i.statut))
          a.push({
            id: `arrivee-${i.id}-${i.arriveeLe}`,
            genre: 'travail',
            titre: `Technicien arrivé chez ${nomClient(i.clientId)}`,
            detail: `${i.titre} · confirmé par le client à ${i.arriveeLe.slice(11, 16)}`,
            lien: `interventions/${i.id}`,
            quand: i.arriveeLe,
          })
        if (i.compteRendu && i.compteRendu.le >= ilYa7Jours)
          a.push({
            id: `compte-rendu-${i.id}`,
            genre: 'travail',
            titre: `Compte rendu signé par le client : ${i.titre}`,
            detail: `${nomClient(i.clientId)} · ${i.compteRendu.technicien} · ${i.compteRendu.etatFinal}`,
            lien: `interventions/${i.id}`,
            quand: i.compteRendu.le,
          })
        if (i.evaluation && i.evaluation.le >= ilYa7Jours)
          a.push({
            id: `evaluation-${i.id}`,
            genre: 'avis',
            titre: `${nomClient(i.clientId)} a noté le technicien ${i.evaluation.note}/5`,
            detail: i.evaluation.commentaire ? `« ${i.evaluation.commentaire.slice(0, 80)} »` : i.titre,
            lien: `interventions/${i.id}`,
            quand: i.evaluation.le,
          })
        if (i.statut === 'Terminée' && i.valideeLe && i.valideeLe >= ilYa7Jours)
          a.push({
            id: `validee-${i.id}`,
            genre: 'devis',
            titre: `Fin des travaux validée par ${nomClient(i.clientId)}`,
            detail: i.titre,
            lien: `interventions/${i.id}`,
            quand: i.valideeLe,
          })
      }
      const ilYa7jC = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10)
      for (const c of await db.contrats
        .filter((x) => x.etat === 'Signé' && (x.signatureClient?.le ?? '') >= ilYa7jC)
        .toArray())
        a.push({
          id: `contrat-signe-${c.id}`,
          genre: 'maintenance',
          titre: `Contrat ${c.numero ?? ''} signé par le client`,
          detail: `${nomClient(c.clientId)} · ${c.signatureClient!.nom}`,
          lien: `maintenance/${c.id}`,
          quand: c.signatureClient!.le,
        })
      for (const c of await db.contrats.filter((x) => x.etat === 'Demandé').toArray())
        a.push({
          id: `contrat-demande-${c.id}`,
          genre: 'maintenance',
          titre: `Demande de contrat de maintenance : ${nomClient(c.clientId)}`,
          detail: `${c.equipement} · à vérifier et valider`,
          lien: `maintenance/${c.id}`,
          quand: c.demandeLe ?? aujourdhui,
        })
      for (const c of await db.contrats.filter((x) => x.actif && echeance(x.prochaineDate).aFaire).toArray())
        a.push({
          id: `maintenance-${c.id}-${c.prochaineDate}`,
          genre: 'maintenance',
          titre: `Maintenance à prévoir : ${c.equipement}`,
          detail: `${nomClient(c.clientId)} · prévue le ${dateFr(c.prochaineDate)}`,
          lien: 'maintenance',
          quand: c.prochaineDate,
        })
      for (const r of await db.rendezvous
        .where('date')
        .equals(aujourdhui)
        .filter((x) => !['Effectué', 'Annulé'].includes(x.statut))
        .toArray())
        a.push({
          id: `rdv-${r.id}-${r.date}`,
          genre: 'rdv',
          titre: `Rendez-vous aujourd'hui${r.heure ? ` à ${r.heure}` : ''}`,
          detail: `${r.objet} · ${nomClient(r.clientId)}`,
          lien: 'rendezvous',
          quand: `${r.date}T${r.heure || '00:00'}`,
        })
      for (const r of await db.retours.filter((x) => !x.traite).toArray())
        a.push({
          id: `avis-${r.id}`,
          genre: 'avis',
          titre: `Nouvel avis : ${'★'.repeat(r.note)} de ${r.nom}`,
          detail: r.commentaire.slice(0, 90),
          lien: 'retours',
          quand: r.date,
        })
    }

    if (peut('produits') || peut('rapports'))
      for (const p of await db.produits.filter((x) => x.stock <= x.seuil).toArray())
        a.push({
          id: `stock-${p.id}-${p.stock <= 0 ? 'rupture' : 'bas'}`,
          genre: 'stock',
          titre: p.stock <= 0 ? `Rupture de stock : ${p.nom}` : `Stock bas : ${p.nom}`,
          detail: `Il reste ${p.stock} (alerte à ${p.seuil})`,
          lien: 'stock',
          quand: aujourdhui,
        })

    if (peut('admin'))
      for (const i of await db.inscriptions.where('statut').equals('En attente').toArray())
        a.push({
          id: `inscription-${i.email}`,
          genre: 'equipe',
          titre: `Inscription à valider : ${i.nom}`,
          detail: `${i.poste} · ${i.telephone}`,
          lien: 'inscriptions',
          quand: i.date,
        })

    // Ce qui est confié au compte connecté (technicien relié à sa fiche employé).
    const moi = profil.employe
    if (moi) {
      const lienTravail = peut('clients') ? 'interventions' : 'technicien'
      for (const i of await db.interventions
        .filter((x) => x.technicienIds.includes(moi) && !FINIES.includes(x.statut))
        .toArray())
        a.push({
          id: `travail-${i.id}-${i.date || 'sans-date'}-${i.heure}-${i.annonceLe ?? ''}`,
          genre: 'travail',
          titre: `Intervention confiée : ${i.titre}`,
          detail: `${nomClient(i.clientId)}${i.date ? ` · le ${dateFr(i.date)}${i.heure ? ` à ${i.heure}` : ''}` : ' · date à fixer'}`,
          lien: peut('clients') ? `interventions/${i.id}` : lienTravail,
          quand: i.date || aujourdhui,
        })
      for (const t of await db.taches.filter((x) => ['À faire', 'En cours'].includes(x.statut)).toArray()) {
        if (t.employeId === moi)
          a.push({
            id: `tache-${t.id}-${t.annonceLe ?? ''}`,
            genre: 'travail',
            titre: `Tâche confiée : ${t.titre}`,
            detail: t.date ? `Pour le ${dateFr(t.date)}` : t.description.slice(0, 90),
            lien: peut('personnel') ? `taches/${t.id}` : lienTravail,
            quand: t.date || aujourdhui,
          })
        else if (!t.employeId)
          a.push({
            id: `tache-libre-${t.id}`,
            genre: 'travail',
            titre: `Tâche disponible : ${t.titre}`,
            detail: 'Personne ne l’a encore prise',
            lien: peut('personnel') ? `taches/${t.id}` : lienTravail,
            quand: t.date || aujourdhui,
          })
      }
    }

    return a.map((x) => ({ ...x, lien: `#gestion/${x.lien}` })).sort((x, y) => y.quand.localeCompare(x.quand))
    // Relancé seulement si les droits changent (le profil est relu en objet neuf à chaque affichage).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profil.email, profil.role, profil.actif, profil.employe, profil.droits.join()])
}
