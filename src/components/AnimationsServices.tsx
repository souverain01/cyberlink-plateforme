import { motion } from 'motion/react'
import type { IdService, Service } from '../lib/servicesDonnees'

/** Une petite scène animée qui illustre chaque service (dessins SVG animés avec Motion). */
export function AnimationService({ s, className = '' }: { s: Service; className?: string }) {
  const Scene = SCENES[s.id]
  return (
    <svg viewBox="0 0 240 160" className={className} role="img" aria-label={`Animation : ${s.titre}`}>
      <defs>
        <linearGradient id={`g-${s.id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={s.de} />
          <stop offset="100%" stopColor={s.a} />
        </linearGradient>
        <radialGradient id={`halo-${s.id}`}>
          <stop offset="0%" stopColor={s.de} stopOpacity="0.45" />
          <stop offset="100%" stopColor={s.de} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="120" cy="80" r="78" fill={`url(#halo-${s.id})`} />
      <Scene s={s} />
    </svg>
  )
}

const boucle = (duration: number, delay = 0) => ({ duration, delay, repeat: Infinity, ease: 'easeInOut' as const })

/** Caméra qui balaie la zone, repère une personne et l'encadre. */
function Video({ s }: { s: Service }) {
  return (
    <g>
      {/* Faisceau de la caméra qui balaie de gauche à droite. */}
      <motion.path
        d="M48 34 L200 98 L170 140 Z"
        fill={`url(#g-${s.id})`}
        opacity={0.28}
        style={{ originX: '48px', originY: '34px' }}
        animate={{ rotate: [-14, 10, -14] }}
        transition={boucle(4)}
      />
      {/* Caméra */}
      <rect x="22" y="22" width="40" height="22" rx="6" fill={`url(#g-${s.id})`} />
      <circle cx="56" cy="33" r="6" fill="#0d1647" />
      <motion.circle cx="56" cy="33" r="3" fill={s.de} animate={{ opacity: [1, 0.3, 1] }} transition={boucle(1.2)} />
      <rect x="30" y="14" width="6" height="10" rx="2" fill="#94a3b8" />
      {/* Personne qui passe */}
      <motion.g animate={{ x: [0, 40, 0] }} transition={boucle(4)}>
        <circle cx="150" cy="92" r="8" fill="#e2e8f0" />
        <rect x="142" y="102" width="16" height="26" rx="7" fill="#e2e8f0" />
        {/* Cadre de détection */}
        <motion.rect
          x="134"
          y="80"
          width="32"
          height="54"
          rx="4"
          fill="none"
          stroke={s.de}
          strokeWidth="2.5"
          strokeDasharray="10 6"
          animate={{ opacity: [0, 1, 1, 0], scale: [1.2, 1, 1, 1] }}
          transition={{ duration: 2, repeat: Infinity, times: [0, 0.2, 0.8, 1] }}
          style={{ originX: '150px', originY: '107px' }}
        />
      </motion.g>
      {/* REC qui clignote */}
      <motion.g animate={{ opacity: [1, 0.2, 1] }} transition={boucle(1)}>
        <circle cx="190" cy="20" r="5" fill="#ef4444" />
        <text x="199" y="24" fontSize="12" fontWeight="700" fill="#fff" fontFamily="JetBrains Mono Variable, monospace">
          REC
        </text>
      </motion.g>
    </g>
  )
}

const NOEUDS = [
  [120, 80],
  [40, 30],
  [200, 30],
  [30, 120],
  [210, 125],
  [120, 145],
  [120, 15],
] as const

/** Réseau : des paquets de données circulent entre les appareils et le routeur central. */
function Reseau({ s }: { s: Service }) {
  const [cx, cy] = NOEUDS[0]
  return (
    <g>
      {NOEUDS.slice(1).map(([x, y], i) => (
        <g key={i}>
          <line x1={cx} y1={cy} x2={x} y2={y} stroke={s.de} strokeOpacity="0.35" strokeWidth="2" />
          {/* Paquet qui part du centre vers l'appareil, puis revient */}
          <motion.circle
            r="4"
            fill={i % 2 ? s.a : '#fff'}
            animate={{ cx: [cx, x, cx], cy: [cy, y, cy] }}
            transition={{ duration: 2.4, delay: i * 0.35, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.circle
            cx={x}
            cy={y}
            r="9"
            fill={`url(#g-${s.id})`}
            animate={{ scale: [1, 1.25, 1] }}
            transition={boucle(2.4, i * 0.35 + 1)}
            style={{ originX: `${x}px`, originY: `${y}px` }}
          />
        </g>
      ))}
      <motion.circle
        cx={cx}
        cy={cy}
        r="22"
        fill="none"
        stroke={s.de}
        strokeWidth="2"
        animate={{ r: [22, 40], opacity: [0.8, 0] }}
        transition={{ duration: 1.8, repeat: Infinity }}
      />
      <circle cx={cx} cy={cy} r="20" fill={`url(#g-${s.id})`} />
      <rect x={cx - 9} y={cy - 4} width="18" height="8" rx="2" fill="#0d1647" />
    </g>
  )
}

/** Serveurs : baie avec voyants qui clignotent et activité qui monte et descend. */
function Serveurs({ s }: { s: Service }) {
  return (
    <g>
      <rect x="62" y="12" width="116" height="136" rx="10" fill="#0d1647" stroke={s.de} strokeOpacity="0.5" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(72 ${22 + i * 31})`}>
          <rect width="96" height="24" rx="5" fill="#1e2a6b" />
          {[0, 1, 2].map((j) => (
            <motion.circle
              key={j}
              cx={10 + j * 10}
              cy="12"
              r="3"
              fill={j === 2 ? s.a : s.de}
              animate={{ opacity: [1, 0.15, 1] }}
              transition={{ duration: 0.5 + ((i * 3 + j) % 5) * 0.25, repeat: Infinity }}
            />
          ))}
          {/* Activité */}
          <motion.rect
            x="44"
            y="8"
            height="8"
            rx="3"
            fill={`url(#g-${s.id})`}
            animate={{ width: [8, 44, 20, 38, 8] }}
            transition={{ duration: 2.6 + i * 0.4, repeat: Infinity, ease: 'easeInOut' }}
          />
        </g>
      ))}
      {/* Sauvegarde : flèche qui descend vers le serveur */}
      <motion.path
        d="M206 30 v34 m-9 -10 l9 10 l9 -10"
        stroke={s.de}
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        animate={{ y: [0, 14, 0], opacity: [0.3, 1, 0.3] }}
        transition={boucle(1.8)}
      />
    </g>
  )
}

/** Contrôle d'accès : l'empreinte est scannée, puis « Accès autorisé ». */
function Acces({ s }: { s: Service }) {
  return (
    <g>
      <rect x="78" y="16" width="84" height="104" rx="16" fill="#0d1647" stroke={s.de} strokeOpacity="0.5" />
      {/* Empreinte : arcs concentriques */}
      {[10, 18, 26, 34].map((r, i) => (
        <path
          key={r}
          d={`M${120 - r} 70 a${r} ${r} 0 0 1 ${r * 2} 0 v${10 + i * 2}`}
          fill="none"
          stroke={`url(#g-${s.id})`}
          strokeWidth="3"
          strokeLinecap="round"
        />
      ))}
      {/* Ligne de scan */}
      <motion.rect
        x="84"
        width="72"
        height="3"
        rx="1.5"
        fill={s.de}
        animate={{ y: [30, 108, 30] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        style={{ filter: `drop-shadow(0 0 6px ${s.de})` }}
      />
      {/* Accès autorisé */}
      <motion.g
        animate={{ opacity: [0, 0, 1, 1, 0], y: [8, 8, 0, 0, 0] }}
        transition={{ duration: 4.4, repeat: Infinity, times: [0, 0.48, 0.55, 0.9, 1] }}
      >
        <rect x="58" y="128" width="124" height="26" rx="13" fill={`url(#g-${s.id})`} />
        <text x="120" y="145" textAnchor="middle" fontSize="12" fontWeight="700" fill="#06281d">
          ✓ Accès autorisé
        </text>
      </motion.g>
    </g>
  )
}

const MENACES = [
  [10, 20],
  [230, 30],
  [10, 140],
  [230, 140],
  [120, -10],
  [-10, 80],
  [250, 85],
] as const

/** Cybersécurité : les attaques (points rouges) foncent sur le bouclier et sont bloquées. */
function Cyber({ s }: { s: Service }) {
  return (
    <g>
      {MENACES.map(([x, y], i) => {
        // Point d'impact : sur le cercle de protection (rayon 46).
        const ang = Math.atan2(y - 80, x - 120)
        const ix = 120 + Math.cos(ang) * 46
        const iy = 80 + Math.sin(ang) * 46
        return (
          <g key={i}>
            <motion.circle
              r="5"
              fill="#ef4444"
              animate={{ cx: [x, ix], cy: [y, iy], opacity: [0, 1, 0], scale: [1, 1, 2.2] }}
              transition={{ duration: 1.6, delay: i * 0.42, repeat: Infinity, repeatDelay: 1.4, times: [0, 0.85, 1] }}
            />
          </g>
        )
      })}
      {/* Champ de protection qui ondule */}
      <motion.circle
        cx="120"
        cy="80"
        r="46"
        fill="none"
        stroke={`url(#g-${s.id})`}
        strokeWidth="3"
        animate={{ strokeWidth: [3, 6, 3], opacity: [0.6, 1, 0.6] }}
        transition={boucle(0.9)}
      />
      {/* Bouclier */}
      <path d="M120 48 l26 10 v18 c0 18 -12 30 -26 36 c-14 -6 -26 -18 -26 -36 v-18 z" fill={`url(#g-${s.id})`} />
      <motion.path
        d="M108 80 l8 8 l16 -16"
        stroke="#fff"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        animate={{ pathLength: [0, 1, 1] }}
        transition={{ duration: 2, repeat: Infinity, times: [0, 0.4, 1] }}
      />
    </g>
  )
}

/** Maintenance : engrenages qui tournent et clé qui serre. */
function Maintenance({ s }: { s: Service }) {
  const dents = (r: number, n: number) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2
      return (
        <rect key={i} x={-5} y={-r - 8} width="10" height="12" rx="2" transform={`rotate(${(a * 180) / Math.PI})`} />
      )
    })
  return (
    <g>
      <motion.g
        style={{ x: 95, y: 82 }}
        animate={{ rotate: 360 }}
        transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
        fill={`url(#g-${s.id})`}
      >
        {dents(34, 10)}
        <circle r="36" />
        <circle r="13" fill="#0d1647" />
      </motion.g>
      <motion.g
        style={{ x: 160, y: 46 }}
        animate={{ rotate: -360 }}
        transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
        fill={s.de}
      >
        {dents(18, 7)}
        <circle r="20" />
        <circle r="7" fill="#0d1647" />
      </motion.g>
      {/* Clé qui serre */}
      <motion.g
        style={{ x: 170, y: 118, originX: '0px', originY: '0px' }}
        animate={{ rotate: [-20, 15, -20] }}
        transition={boucle(1.6)}
      >
        <rect x="-4" y="-4" width="56" height="10" rx="5" fill="#e2e8f0" />
        <circle cx="-6" cy="1" r="10" fill="none" stroke="#e2e8f0" strokeWidth="6" />
      </motion.g>
    </g>
  )
}

const SCENES: Record<IdService, (p: { s: Service }) => React.JSX.Element> = {
  video: Video,
  reseau: Reseau,
  serveurs: Serveurs,
  acces: Acces,
  cyber: Cyber,
  maintenance: Maintenance,
}
