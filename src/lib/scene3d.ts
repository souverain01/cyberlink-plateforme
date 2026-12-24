import * as THREE from 'three'

/**
 * Scène 3D du haut de l'accueil (three.js) : les photos de nos équipes sur le terrain
 * flottent comme des tirages épinglés, reliées par des câbles où circulent des impulsions
 * de lumière aux couleurs de nos services. La caméra suit doucement la souris et avance
 * à travers les photos quand on fait défiler la page.
 *
 * Ce fichier est chargé à la demande (import dynamique) : three.js n'alourdit pas l'ouverture du site.
 */

export type Scene3D = {
  /** Avancée du défilement dans le haut de page, de 0 à 1. */
  defiler: (p: number) => void
  /** Position de la souris, de -1 à 1 sur chaque axe. */
  viser: (x: number, y: number) => void
  /** Met en pause (hors écran, onglet caché) ou relance. */
  pause: (oui: boolean) => void
  detruire: () => void
}

const NUIT = new THREE.Color('#0d1647')
/** Couleurs des services (vidéosurveillance, réseaux, serveurs, accès, cybersécurité). */
const COULEURS = ['#22d3ee', '#a78bfa', '#fbbf24', '#34d399', '#f472b6'].map((c) => new THREE.Color(c))

/**
 * Place de chaque photo (x, y, profondeur), choisie à la main : rien derrière le titre et les boutons,
 * les photos proches à droite et en bas, les autres de plus en plus loin.
 */
const POSES: [number, number, number][] = [
  [6.4, -3.3, 1.5],
  [-5.6, -3.6, 0],
  [8, 2.4, -3],
  [-12.5, 4.6, -7],
  [2.6, -3.8, -6.5],
  [9.5, -1.2, -9],
  [-4.5, 4.2, -11],
  [1.5, 3.8, -13.5],
  [-7.5, -2.2, -16],
  [5.5, 0.8, -19],
]
const POSES_MOBILE: [number, number, number][] = [
  [1.5, -4, 1.5],
  [-1.8, -5.2, -1],
  [2.3, -4.4, -5],
  [-2.4, -5.8, -8],
  [1.6, -6.6, -11],
  [-1.2, -7.6, -14],
]

/** Petit générateur pseudo-aléatoire fixe : la scène est la même à chaque visite. */
function hasard(graine: number) {
  return () => {
    graine = (graine * 16807) % 2147483647
    return (graine - 1) / 2147483646
  }
}

/** Photo en duotone bleu de la marque, coins arrondis, fine bordure claire comme un tirage. */
const PHOTO_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const PHOTO_FRAGMENT = /* glsl */ `
  uniform sampler2D carte;
  uniform vec3 ombre;
  uniform vec3 lumiere;
  uniform float opacite;
  uniform float rapport;
  uniform float eclat;
  uniform float brume;
  varying vec2 vUv;

  float rectangleArrondi(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    vec2 p = (vUv - 0.5) * vec2(rapport, 1.0);
    float d = rectangleArrondi(p, vec2(rapport, 1.0) * 0.5, 0.045);
    if (d > 0.0) discard;
    vec3 c = texture2D(carte, vUv).rgb;
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    l = smoothstep(0.02, 0.85, l);
    vec3 teinte = mix(ombre, lumiere, l);
    // Un peu de la vraie couleur revient au survol de la caméra : les visages restent humains.
    teinte = mix(teinte, c, eclat * 0.55);
    float bord = smoothstep(-0.018, -0.008, d);
    teinte = mix(teinte, vec3(0.92, 0.95, 1.0), bord * 0.85);
    gl_FragColor = vec4(teinte, opacite * (1.0 - brume));
  }
`

export function monterScene3D(
  conteneur: HTMLElement,
  photos: string[],
  { mouvementReduit = false, quandPret }: { mouvementReduit?: boolean; quandPret?: () => void } = {},
): Scene3D {
  const mobile = conteneur.clientWidth < 768
  const alea = hasard(2010)

  const rendu = new THREE.WebGLRenderer({ antialias: !mobile, alpha: true, powerPreference: 'high-performance' })
  rendu.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75))
  rendu.setClearColor(NUIT, 0)
  rendu.outputColorSpace = THREE.SRGBColorSpace
  rendu.domElement.setAttribute('aria-hidden', 'true')
  rendu.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'
  conteneur.appendChild(rendu.domElement)

  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(NUIT, 0.052)
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 80)

  // --- Les photos, disposées en profondeur de part et d'autre du centre ---
  const choix = photos.slice(0, mobile ? 6 : 10)
  const chargeur = new THREE.TextureLoader()
  const tirages: {
    maille: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
    base: THREE.Vector3
    phase: number
    penche: number
  }[] = []
  let chargees = 0

  choix.forEach((src, i) => {
    const [x, y, z] = (mobile ? POSES_MOBILE : POSES)[i]
    const cote = x >= 0 ? 1 : -1
    const base = new THREE.Vector3(x + (alea() - 0.5) * 0.4, y + (alea() - 0.5) * 0.3, z)
    const materiau = new THREE.ShaderMaterial({
      vertexShader: PHOTO_VERTEX,
      fragmentShader: PHOTO_FRAGMENT,
      transparent: true,
      fog: false,
      uniforms: {
        carte: { value: null },
        ombre: { value: new THREE.Color('#0a1240') },
        lumiere: { value: new THREE.Color('#a6cdff') },
        opacite: { value: 0 },
        rapport: { value: 1.4 },
        eclat: { value: 0 },
        brume: { value: 0 },
      },
    })
    const maille = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), materiau)
    maille.position.copy(base)
    // Chaque tirage est un peu de travers, comme posé à la main.
    const penche = (alea() - 0.5) * 0.14
    maille.rotation.set(0, -cote * (0.16 + alea() * 0.12), penche)
    scene.add(maille)
    tirages.push({ maille, base, phase: alea() * Math.PI * 2, penche })

    chargeur.load(src, (t) => {
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 4
      const img = t.image as HTMLImageElement
      const rapport = img.width / img.height
      materiau.uniforms.carte.value = t
      materiau.uniforms.rapport.value = rapport
      const hauteur = mobile ? 2.3 + alea() * 0.4 : 3 + alea() * 0.9
      maille.scale.set(hauteur * rapport, hauteur, 1)
      chargees++
      if (chargees === 1) quandPret?.()
      if (mouvementReduit) {
        materiau.uniforms.opacite.value = 1
        dessiner()
      }
    })
  })

  // --- Les câbles : une courbe douce entre deux photos voisines (et quelques raccourcis) ---
  const liens: { courbe: THREE.QuadraticBezierCurve3; couleur: THREE.Color; vitesse: number; decalage: number }[] = []
  const groupeCables = new THREE.Group()
  scene.add(groupeCables)
  const relier = (a: number, b: number) => {
    const pa = tirages[a].base
    const pb = tirages[b].base
    const milieu = pa.clone().lerp(pb, 0.5)
    milieu.y -= 1.2 + alea() * 1.4 // le câble pend un peu, comme un vrai câble
    const courbe = new THREE.QuadraticBezierCurve3(pa.clone(), milieu, pb.clone())
    const couleur = COULEURS[liens.length % COULEURS.length]
    const ligne = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(courbe.getPoints(40)),
      new THREE.LineBasicMaterial({ color: couleur, transparent: true, opacity: 0.32 }),
    )
    groupeCables.add(ligne)
    liens.push({ courbe, couleur, vitesse: 0.06 + alea() * 0.08, decalage: alea() })
  }
  for (let i = 0; i < tirages.length - 1; i++) relier(i, i + 1)
  for (let i = 0; i < tirages.length - 3; i += 3) relier(i, i + 3)

  // Les impulsions : une petite lumière par câble qui voyage d'une photo à l'autre.
  const texturePoint = (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!
    const d = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    d.addColorStop(0, 'rgba(255,255,255,1)')
    d.addColorStop(0.25, 'rgba(255,255,255,0.6)')
    d.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = d
    g.fillRect(0, 0, 64, 64)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  })()
  const posImpulsions = new Float32Array(liens.length * 3)
  const coulImpulsions = new Float32Array(liens.length * 3)
  liens.forEach((l, i) => l.couleur.toArray(coulImpulsions, i * 3))
  const geoImpulsions = new THREE.BufferGeometry()
  geoImpulsions.setAttribute('position', new THREE.BufferAttribute(posImpulsions, 3))
  geoImpulsions.setAttribute('color', new THREE.BufferAttribute(coulImpulsions, 3))
  const impulsions = new THREE.Points(
    geoImpulsions,
    new THREE.PointsMaterial({
      size: 0.34,
      map: texturePoint,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  scene.add(impulsions)

  // --- Poussière en suspension : donne la profondeur ---
  const nbGrains = mobile ? 220 : 520
  const posGrains = new Float32Array(nbGrains * 3)
  for (let i = 0; i < nbGrains; i++) {
    posGrains[i * 3] = (alea() - 0.5) * 26
    posGrains[i * 3 + 1] = (alea() - 0.5) * 14
    posGrains[i * 3 + 2] = 8 - alea() * 42
  }
  const geoGrains = new THREE.BufferGeometry()
  geoGrains.setAttribute('position', new THREE.BufferAttribute(posGrains, 3))
  const grains = new THREE.Points(
    geoGrains,
    new THREE.PointsMaterial({
      size: 0.06,
      color: '#9fc4ff',
      map: texturePoint,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  )
  scene.add(grains)

  // --- Caméra : arrivée lente, suit la souris avec retard, avance au défilement ---
  const cible = { x: 0, y: 0, defile: 0 }
  const courant = { x: 0, y: 0, defile: 0 }
  const debut = performance.now()
  const ARRIVEE = 2600

  const taille = () => {
    const l = conteneur.clientWidth
    const h = conteneur.clientHeight
    rendu.setSize(l, h, false)
    camera.aspect = l / h
    // Sur un écran étroit, on recule un peu pour garder les photos dans le cadre.
    camera.fov = l < h ? 62 : 48
    camera.updateProjectionMatrix()
    if (mouvementReduit) dessiner()
  }
  const observateur = new ResizeObserver(taille)
  observateur.observe(conteneur)

  const temp = new THREE.Vector3()
  function dessiner(maintenant = performance.now()) {
    const t = (maintenant - debut) / 1000
    const arrivee = mouvementReduit ? 1 : Math.min(1, (maintenant - debut) / ARRIVEE)
    const doux = 1 - Math.pow(1 - arrivee, 4)

    // Amorti différent sur chaque axe : le mouvement n'a pas l'air mécanique.
    courant.x += (cible.x - courant.x) * 0.035
    courant.y += (cible.y - courant.y) * 0.028
    courant.defile += (cible.defile - courant.defile) * 0.08

    camera.position.set(
      courant.x * 1.1 + Math.sin(t * 0.13) * 0.25,
      -courant.y * 0.6 + Math.sin(t * 0.17 + 1) * 0.12,
      9 + (1 - doux) * 9 - courant.defile * 15,
    )
    camera.lookAt(courant.x * 0.3, 0, camera.position.z - 10)

    tirages.forEach((r, i) => {
      const u = r.maille.material.uniforms
      // Respiration lente, chaque photo à son rythme.
      if (!mouvementReduit) {
        r.maille.position.y = r.base.y + Math.sin(t * 0.4 + r.phase) * 0.12
        r.maille.rotation.z = r.penche + Math.sin(t * 0.3 + r.phase) * 0.012
      }
      // Les photos apparaissent l'une après l'autre pendant l'arrivée de la caméra.
      if (u.carte.value && !mouvementReduit) {
        const apparition = Math.min(1, Math.max(0, (maintenant - debut - 300 - i * 140) / 900))
        u.opacite.value = 1 - Math.pow(1 - apparition, 3)
      }
      // La photo la plus proche de la caméra reprend ses vraies couleurs.
      const distance = Math.abs(r.maille.position.z - (camera.position.z - 5))
      u.eclat.value = Math.max(0, 1 - distance / 4)
      // Les photos lointaines s'effacent dans la nuit.
      u.brume.value = Math.min(0.85, Math.max(0, (camera.position.z - r.maille.position.z - 9) / 20))
    })

    liens.forEach((l, i) => {
      const avance = mouvementReduit ? 0.5 : (t * l.vitesse + l.decalage) % 1
      l.courbe.getPoint(avance, temp).toArray(posImpulsions, i * 3)
    })
    geoImpulsions.attributes.position.needsUpdate = true
    if (!mouvementReduit) grains.rotation.y = Math.sin(t * 0.05) * 0.08

    rendu.render(scene, camera)
  }

  let image = 0
  let enPause = false
  const boucle = (maintenant: number) => {
    dessiner(maintenant)
    image = requestAnimationFrame(boucle)
  }
  const pause = (oui: boolean) => {
    if (mouvementReduit || oui === enPause) return
    enPause = oui
    cancelAnimationFrame(image)
    if (!oui) image = requestAnimationFrame(boucle)
  }
  taille()
  if (!mouvementReduit) image = requestAnimationFrame(boucle)
  else dessiner()

  return {
    defiler: (p) => {
      cible.defile = p
      if (mouvementReduit) {
        courant.defile = p
        dessiner()
      }
    },
    viser: (x, y) => {
      if (mouvementReduit) return
      cible.x = x
      cible.y = y
    },
    pause,
    detruire: () => {
      cancelAnimationFrame(image)
      observateur.disconnect()
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points) {
          o.geometry.dispose()
          const m = o.material as THREE.Material & { uniforms?: { carte?: { value: THREE.Texture | null } } }
          m.uniforms?.carte?.value?.dispose()
          m.dispose()
        }
      })
      texturePoint.dispose()
      rendu.dispose()
      rendu.domElement.remove()
    },
  }
}
