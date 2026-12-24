/**
 * Son de cloche fabriqué par le navigateur (Web Audio) : pas de fichier à télécharger,
 * fonctionne hors connexion. Les navigateurs bloquent le son tant que la personne n'a pas
 * touché la page : le ding attend alors le premier toucher ou clic.
 */
let contexte: AudioContext | null = null
let enAttente = false
let aJouer = false

const CLE_SON = 'cloche-son'
export const sonActif = () => localStorage.getItem(CLE_SON) !== 'non'
export const activerSon = (oui: boolean) => localStorage.setItem(CLE_SON, oui ? 'oui' : 'non')

/** Une note de cloche : fondamentale + partiels inharmoniques qui s'éteignent à des vitesses différentes. */
function frapper(ctx: AudioContext, debut: number, frequence: number, volume: number) {
  const sortie = ctx.createGain()
  sortie.gain.value = volume
  sortie.connect(ctx.destination)
  for (const [rapport, niveau, duree] of [
    [1, 1, 1.6],
    [2.76, 0.45, 0.9],
    [5.4, 0.25, 0.5],
    [8.93, 0.12, 0.3],
  ]) {
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = frequence * rapport
    env.gain.setValueAtTime(0, debut)
    env.gain.linearRampToValueAtTime(niveau, debut + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, debut + duree)
    osc.connect(env).connect(sortie)
    osc.start(debut)
    osc.stop(debut + duree + 0.05)
  }
}

function jouer(ctx: AudioContext) {
  const t = ctx.currentTime + 0.02
  frapper(ctx, t, 880, 0.22) // ding
  frapper(ctx, t + 0.18, 1318.5, 0.16) // dong plus aigu
}

/** Fait sonner la cloche (si le son n'a pas été coupé). */
export function sonnerCloche(forcer = false) {
  if (!forcer && !sonActif()) return
  const Ctx =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return
  contexte ??= new Ctx()
  const ctx = contexte
  if (ctx.state === 'running') return jouer(ctx)
  // Son bloqué tant que la page n'a pas été touchée : un seul ding, dès que c'est permis.
  aJouer = true
  const lancer = () =>
    void ctx.resume().then(() => {
      if (aJouer && ctx.state === 'running') {
        aJouer = false
        jouer(ctx)
      }
    })
  lancer()
  if (enAttente) return
  enAttente = true
  const debloquer = () => {
    enAttente = false
    lancer()
  }
  addEventListener('pointerdown', debloquer, { once: true })
  addEventListener('keydown', debloquer, { once: true })
}
