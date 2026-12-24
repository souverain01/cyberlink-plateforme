import { exporterDonnees, importerDonnees } from '../lib/db'
import { jour } from '../lib/format'
import { supabase } from '../lib/enLigne'
import { resynchroniserTout } from '../lib/sync'
import { Bouton, Carte } from '../components/ui'
import { useConfirmation, useToast } from '../components/hooks'

export default function Sauvegarde() {
  const { demander, dialogue } = useConfirmation()
  const { afficher, toast } = useToast()

  async function telecharger() {
    const blob = new Blob([await exporterDonnees()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `sauvegarde-boutique-${jour()}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  function restaurer(fichier: File | undefined) {
    if (!fichier) return
    demander('Remplacer toutes les données actuelles par cette sauvegarde ?', async () => {
      try {
        await importerDonnees(await fichier.text())
        await resynchroniserTout()
        afficher('Sauvegarde restaurée')
      } catch {
        afficher('Fichier de sauvegarde invalide')
      }
    })
  }

  return (
    <div className="grid max-w-2xl gap-6">
      <Carte titre="Sauvegarder vos données">
        <p className="mb-4">
          {supabase
            ? "Les données sont gardées sur cet appareil et copiées en ligne dès qu'Internet est disponible. Une sauvegarde en fichier reste utile en cas de problème."
            : "Les données sont gardées dans ce navigateur. Téléchargez une sauvegarde chaque semaine pour ne rien perdre si l'appareil change ou tombe en panne."}
        </p>
        <Bouton onClick={telecharger}>Télécharger une sauvegarde</Bouton>
      </Carte>
      <Carte titre="Restaurer une sauvegarde">
        <input
          type="file"
          accept="application/json,.json"
          onChange={(e) => {
            restaurer(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </Carte>
      {dialogue}
      {toast}
    </div>
  )
}
