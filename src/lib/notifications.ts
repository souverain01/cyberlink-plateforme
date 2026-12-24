/**
 * Notifications du téléphone ou de l'ordinateur (bannière du système), en plus de la cloche.
 * Elles s'affichent quand l'application est ouverte mais en arrière-plan (autre onglet,
 * autre application, écran du téléphone sur une autre appli).
 */
export const notificationsPossibles = () => typeof window !== 'undefined' && 'Notification' in window

export const etatNotifications = (): NotificationPermission | 'impossible' =>
  notificationsPossibles() ? Notification.permission : 'impossible'

export async function demanderNotifications(): Promise<NotificationPermission | 'impossible'> {
  if (!notificationsPossibles()) return 'impossible'
  return Notification.requestPermission()
}

interface AvisNotif {
  id: string
  titre: string
  detail: string
  lien?: string
}

/** Affiche les nouvelles alertes en notifications, seulement si la page n'est pas sous les yeux. */
export async function notifier(alertes: AvisNotif[], forcer = false) {
  if (!alertes.length || etatNotifications() !== 'granted' || (!forcer && !document.hidden)) return
  const liste =
    alertes.length > 3
      ? [
          {
            id: 'plusieurs',
            titre: `${alertes.length} nouvelles alertes`,
            detail: alertes
              .slice(0, 3)
              .map((a) => a.titre)
              .join(' · '),
            lien: alertes[0].lien,
          },
        ]
      : alertes
  const base = location.href.split('#')[0]
  const enregistrement = await navigator.serviceWorker?.getRegistration().catch(() => undefined)
  for (const a of liste) {
    const options: NotificationOptions = {
      body: a.detail,
      tag: a.id,
      icon: `${base}logo.png`,
      data: { url: base + (a.lien ?? location.hash) },
    }
    try {
      if (enregistrement) await enregistrement.showNotification(a.titre, options)
      else {
        const n = new Notification(a.titre, options)
        n.onclick = () => {
          focus()
          if (a.lien) location.hash = a.lien
          n.close()
        }
      }
    } catch {
      // Navigateur qui refuse : la cloche et le son suffisent.
    }
  }
}
