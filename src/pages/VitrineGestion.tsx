import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { INFOS_VITRINE_DEFAUT, TYPES_REALISATION, db, type InfosVitrine, type Realisation } from '../lib/db'
import { jour, texte } from '../lib/format'
import { compresserImage } from '../lib/images'
import { ajouterExemples } from '../lib/exemples'
import { Bouton, Carte, Champ, Vide } from '../components/ui'
import { useConfirmation, useToast } from '../components/hooks'
import { inputCls } from '../lib/styles'

const MAX_PHOTOS = 6

export default function VitrineGestion() {
  const realisations = useLiveQuery(() => db.realisations.orderBy('date').reverse().toArray(), []) ?? []
  const infos = useLiveQuery(() => db.vitrine.get('site'), [])
  const [enEdition, setEnEdition] = useState<Realisation | null>(null)
  const [images, setImages] = useState<string[]>([])
  const [chargement, setChargement] = useState(false)
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()

  function editer(r: Realisation | null) {
    setEnEdition(r)
    setImages(r?.images ?? [])
    if (r) scrollTo(0, 0)
  }

  async function ajouterPhotos(fichiers: FileList | null) {
    if (!fichiers) return
    setChargement(true)
    try {
      const nouvelles = await Promise.all(
        [...fichiers].slice(0, MAX_PHOTOS - images.length).map((f) => compresserImage(f)),
      )
      setImages((i) => [...i, ...nouvelles].slice(0, MAX_PHOTOS))
    } catch {
      afficher('Impossible de lire cette photo')
    }
    setChargement(false)
  }

  async function enregistrer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const donnees = {
      titre: texte(f.get('titre')),
      type: texte(f.get('type')),
      client: texte(f.get('client')),
      date: texte(f.get('date')) || jour(),
      description: texte(f.get('description')),
      images,
      publie: f.get('publie') === 'on',
      enAvant: f.get('enAvant') === 'on',
    }
    if (enEdition) await db.realisations.update(enEdition.id, donnees)
    else await db.realisations.add(donnees)
    form.reset()
    editer(null)
    afficher(donnees.publie ? 'Publié sur la vitrine' : 'Enregistré (non publié)')
  }

  async function enregistrerInfos(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const val = (k: keyof InfosVitrine) => texte(f.get(k))
    await db.vitrine.put({
      cle: 'site',
      nom: val('nom') || INFOS_VITRINE_DEFAUT.nom,
      slogan: val('slogan'),
      presentation: val('presentation'),
      aPropos: val('aPropos'),
      telephone: val('telephone'),
      whatsapp: val('whatsapp'),
      email: val('email'),
      adresse: val('adresse'),
      horaires: val('horaires'),
      facebook: val('facebook'),
      instagram: val('instagram'),
      tiktok: val('tiktok'),
      linkedin: val('linkedin'),
      youtube: val('youtube'),
      alerteWhatsappCle: val('alerteWhatsappCle'),
    })
    afficher('Informations de la vitrine enregistrées')
  }

  const r = enEdition
  const site = infos ?? INFOS_VITRINE_DEFAUT
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-muet">Ce que vous publiez ici apparaît sur le site public.</p>
          <a href="#/" target="_blank" className="font-semibold text-marque underline">
            Voir la vitrine
          </a>
        </div>
        <Carte titre="Réalisations, projets et produits">
          {realisations.length ? (
            <ul className="divide-y divide-ligne">
              {realisations.map((x) => (
                <li key={x.id} className="flex items-center gap-3 py-2.5">
                  {x.images[0] ? (
                    <img src={x.images[0]} alt="" className="size-16 flex-none rounded-lg object-cover" />
                  ) : (
                    <div className="size-16 flex-none rounded-lg bg-carte" />
                  )}
                  <div className="min-w-0 flex-1">
                    <b className="block truncate">{x.titre}</b>
                    <small className="text-muet">
                      {x.type} · {x.publie ? 'Publié' : 'Brouillon'}
                      {x.enAvant && ' · Mis en avant'}
                    </small>
                  </div>
                  <div className="flex flex-none flex-wrap justify-end">
                    <Bouton variante="doux" onClick={() => editer(x)}>
                      Modifier
                    </Bouton>
                    <Bouton
                      variante="danger"
                      onClick={() => demander(`Supprimer « ${x.titre} » ?`, () => db.realisations.delete(x.id))}
                    >
                      Supprimer
                    </Bouton>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div>
              <Vide>Rien pour l'instant. Ajoutez votre première réalisation avec le formulaire.</Vide>
              <Bouton
                variante="doux"
                onClick={async () => {
                  await ajouterExemples()
                  afficher('Exemples ajoutés : ouvrez « Voir la vitrine »')
                }}
              >
                Ajouter des exemples pour voir le rendu
              </Bouton>
            </div>
          )}
        </Carte>
        <Carte titre="Informations du site">
          <form key={infos ? 'charge' : 'defaut'} onSubmit={enregistrerInfos}>
            <div className="grid gap-x-3 sm:grid-cols-2">
              <Champ label="Nom de l'entreprise">
                <input name="nom" required className={inputCls} defaultValue={site.nom} />
              </Champ>
              <Champ label="Slogan">
                <input name="slogan" className={inputCls} defaultValue={site.slogan} />
              </Champ>
            </div>
            <Champ label="Présentation courte (en haut de la page)">
              <textarea name="presentation" rows={2} className={inputCls} defaultValue={site.presentation} />
            </Champ>
            <Champ label="À propos de nous">
              <textarea name="aPropos" rows={4} className={inputCls} defaultValue={site.aPropos} />
            </Champ>
            <div className="grid gap-x-3 sm:grid-cols-2">
              <Champ label="Téléphone">
                <input name="telephone" type="tel" className={inputCls} defaultValue={site.telephone} />
              </Champ>
              <Champ label="WhatsApp (avec indicatif, ex. 22679792949)">
                <input name="whatsapp" inputMode="tel" className={inputCls} defaultValue={site.whatsapp} />
              </Champ>
              <Champ label="E-mail">
                <input name="email" type="email" className={inputCls} defaultValue={site.email} />
              </Champ>
              <Champ label="Horaires">
                <input
                  name="horaires"
                  className={inputCls}
                  defaultValue={site.horaires}
                  placeholder="Lun–Sam, 8h–19h"
                />
              </Champ>
            </div>
            <div className="mb-3 rounded-2xl border border-emerald-600/25 bg-emerald-600/5 p-3">
              <Champ label="Clé CallMeBot : recevoir les commandes automatiquement sur WhatsApp">
                <input
                  name="alerteWhatsappCle"
                  className={inputCls}
                  defaultValue={site.alerteWhatsappCle}
                  placeholder="ex. 1234567"
                  inputMode="numeric"
                />
              </Champ>
              <p className="text-xs text-muet">
                Gratuit. Depuis le téléphone du numéro WhatsApp ci-dessus, suivez les instructions de{' '}
                <a
                  href="https://www.callmebot.com/blog/free-api-whatsapp-messages/"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-marque underline"
                >
                  callmebot.com
                </a>{' '}
                (un message à envoyer une seule fois) : vous recevez une clé à coller ici. Ensuite, chaque commande de
                la boutique vous arrive directement sur WhatsApp, sans action du client.
              </p>
            </div>
            <Champ label="Adresse">
              <input name="adresse" className={inputCls} defaultValue={site.adresse} />
            </Champ>
            <p className="mb-2 text-sm font-semibold">Réseaux sociaux (adresse complète de la page, vide = caché)</p>
            <div className="grid gap-x-3 sm:grid-cols-2">
              {(
                [
                  ['facebook', 'Facebook', 'https://www.facebook.com/…'],
                  ['instagram', 'Instagram', 'https://www.instagram.com/…'],
                  ['tiktok', 'TikTok', 'https://www.tiktok.com/@…'],
                  ['linkedin', 'LinkedIn', 'https://www.linkedin.com/company/…'],
                  ['youtube', 'YouTube', 'https://www.youtube.com/@…'],
                ] as const
              ).map(([nom, label, exemple]) => (
                <Champ key={nom} label={label}>
                  <input name={nom} type="url" className={inputCls} defaultValue={site[nom]} placeholder={exemple} />
                </Champ>
              ))}
            </div>
            <Bouton>Enregistrer les informations</Bouton>
          </form>
        </Carte>
      </div>
      <div>
        <Carte titre={r ? 'Modifier' : 'Ajouter à la vitrine'} className="lg:sticky lg:top-4">
          <form key={r?.id ?? 'nouveau'} onSubmit={enregistrer}>
            <Champ label="Titre">
              <input name="titre" required className={inputCls} defaultValue={r?.titre} />
            </Champ>
            <div className="grid gap-x-3 sm:grid-cols-2">
              <Champ label="Type">
                <select name="type" className={inputCls} defaultValue={r?.type ?? TYPES_REALISATION[0]}>
                  {TYPES_REALISATION.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Champ>
              <Champ label="Date">
                <input name="date" type="date" className={inputCls} defaultValue={r?.date ?? jour()} />
              </Champ>
            </div>
            <Champ label="Client ou lieu (facultatif)">
              <input name="client" className={inputCls} defaultValue={r?.client} />
            </Champ>
            <Champ label="Description">
              <textarea name="description" rows={4} className={inputCls} defaultValue={r?.description} />
            </Champ>
            <div className="mb-3 text-sm text-muet">
              Photos ({images.length}/{MAX_PHOTOS}) — la première sert de couverture
              <div className="mt-1 grid grid-cols-3 gap-2">
                {images.map((src, i) => (
                  <div key={i} className="relative">
                    <img src={src} alt="" className="aspect-square w-full rounded-lg object-cover" />
                    <button
                      type="button"
                      aria-label="Retirer la photo"
                      className="absolute top-1 right-1 size-7 cursor-pointer rounded-full bg-black/60 text-white"
                      onClick={() => setImages((l) => l.filter((_, j) => j !== i))}
                    >
                      ✕
                    </button>
                  </div>
                ))}
                {images.length < MAX_PHOTOS && (
                  <label className="flex aspect-square cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-ligne text-center text-marque">
                    {chargement ? '…' : '+ Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="sr-only"
                      onChange={(e) => {
                        void ajouterPhotos(e.target.files)
                        e.target.value = ''
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
            <label className="mb-2 flex min-h-11 items-center gap-2">
              <input name="publie" type="checkbox" className="size-5" defaultChecked={r?.publie ?? true} />
              Publier sur la vitrine
            </label>
            <label className="mb-3 flex min-h-11 items-center gap-2">
              <input name="enAvant" type="checkbox" className="size-5" defaultChecked={r?.enAvant ?? false} />
              Mettre en avant
            </label>
            <div className="flex gap-2">
              {r && (
                <Bouton type="button" variante="doux" className="flex-1" onClick={() => editer(null)}>
                  Annuler
                </Bouton>
              )}
              <Bouton className="flex-1" disabled={chargement}>
                {r ? 'Enregistrer' : 'Ajouter'}
              </Bouton>
            </div>
          </form>
        </Carte>
      </div>
      {dialogue}
      {toast}
    </div>
  )
}
