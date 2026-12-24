/** Slogan de l'entreprise : modifiez le texte ici. */
export const SLOGAN = 'Cyberlink Afrique SARL — La technologie qui protège votre monde'

/** Bandeau fixé en bas de l'écran : le logo à gauche, le slogan qui défile à droite. */
export function BandeauSlogan() {
  // Le texte est répété : la deuxième moitié prend le relais de la première, sans coupure.
  const repetitions = Array.from({ length: 8 }, (_, i) => i)
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex h-10 items-center border-t border-white/10 bg-nuit text-white shadow-[0_-6px_24px_rgb(0_0_0/0.18)] print:hidden">
      <span className="flex h-full flex-none items-center bg-white px-3">
        <img src="logo.png" alt="Cyberlink Afrique" className="h-8 w-auto" />
      </span>
      <div className="min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_4%,black_96%,transparent)]">
        <p className="flex w-max animate-defile text-sm font-semibold whitespace-nowrap" aria-label={SLOGAN}>
          {repetitions.map((i) => (
            <span key={i} aria-hidden className="flex items-center gap-6 pr-6">
              <span>{SLOGAN}</span>
              <span className="text-accent">✦</span>
            </span>
          ))}
        </p>
      </div>
    </div>
  )
}
