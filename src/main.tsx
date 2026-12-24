import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Polices hébergées avec l'application (fonctionnent aussi hors connexion) : versions « variables ».
import '@fontsource-variable/inter'
import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import App from './App.tsx'
import { MotionConfig } from 'motion/react'

// Nouvelle version publiée : la page se recharge d'elle-même (plus besoin de vider le cache).
// Le navigateur ne cherche une mise à jour qu'à l'ouverture de la page : on lui demande aussi
// toutes les 5 minutes et à chaque retour sur l'onglet, pour que l'écran suive toujours le serveur.
if ('serviceWorker' in navigator) {
  const dejaControlee = Boolean(navigator.serviceWorker.controller)
  let aRecharger = false
  const enSaisie = () => document.activeElement?.matches('input, textarea, select') ?? false
  const recharger = () => {
    // On ne coupe pas quelqu'un en pleine saisie.
    if (enSaisie() && document.visibilityState === 'visible') aRecharger = true
    else location.reload()
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (dejaControlee) recharger()
  })
  // Saisie en cours : rechargement au prochain changement de page ou quand l'onglet est quitté.
  addEventListener('hashchange', () => aRecharger && location.reload())
  const verifier = () => void navigator.serviceWorker.getRegistration().then((r) => r?.update().catch(() => {}))
  setInterval(verifier, 5 * 60_000)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && aRecharger) location.reload()
    if (document.visibilityState === 'visible') verifier()
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* reducedMotion="user" : animations réduites si le téléphone le demande. */}
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
)
