import { useEffect } from 'react'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { ScrollTrigger, gsap } from './gsap'

let lenis: Lenis | null = null

/** Défile en douceur jusqu'à un élément (avec ou sans défilement fluide). */
export function defilerVers(el: HTMLElement | null) {
  if (!el) return
  if (lenis) lenis.scrollTo(el, { offset: -70, duration: 1.4 })
  else el.scrollIntoView({ behavior: 'smooth' })
}

/**
 * Défilement fluide de la page (Lenis), synchronisé avec les animations GSAP au défilement.
 * Désactivé si l'appareil demande moins d'animations.
 */
export function useDefilementFluide() {
  // La page grandit quand les produits, réalisations et images arrivent : on recalcule alors
  // les positions des animations au défilement (sinon elles se déclenchent au mauvais endroit).
  useEffect(() => {
    let minuterie = 0
    let hauteur = document.body.scrollHeight
    const observateur = new ResizeObserver(() => {
      if (document.body.scrollHeight === hauteur) return
      hauteur = document.body.scrollHeight
      clearTimeout(minuterie)
      minuterie = window.setTimeout(() => ScrollTrigger.refresh(), 200)
    })
    observateur.observe(document.body)
    return () => {
      observateur.disconnect()
      clearTimeout(minuterie)
    }
  }, [])
  useEffect(() => {
    // Écrans tactiles : le défilement natif du téléphone est plus fluide (Lenis y causait des à-coups).
    if (matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)').matches) return
    lenis = new Lenis({ duration: 1.15, smoothWheel: true })
    lenis.on('scroll', ScrollTrigger.update)
    const tic = (temps: number) => lenis?.raf(temps * 1000)
    gsap.ticker.add(tic)
    gsap.ticker.lagSmoothing(0)
    return () => {
      gsap.ticker.remove(tic)
      lenis?.destroy()
      lenis = null
    }
  }, [])
}
