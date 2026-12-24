# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Visiteurs du site (public)** : particuliers, commerçants, entreprises et institutions de Bobo-Dioulasso et du Burkina Faso qui cherchent à sécuriser ou équiper un lieu (caméras, réseau, contrôle d'accès, serveurs). Ils arrivent souvent sur téléphone, parfois via WhatsApp, et veulent savoir vite ce que fait l'entreprise, voir des preuves (réalisations), acheter du matériel ou demander un devis.
- **Clients existants** (espace clients, code d'accès) : suivent leurs projets, rendez-vous, devis et maintenance.
- **Équipe** (espace membre) : techniciens, commerciaux et stagiaires qui reçoivent leurs tâches et leur planning, sur téléphone, souvent sur le terrain.
- **Gestion** (administrateur et comptes avec droits) : caisse, stock, dépenses, clients, facturation (proforma, devis, bons, factures définitives), personnel, vitrine. Sur ordinateur au bureau et sur téléphone.

## Product Purpose

Plateforme unique de CYBERLINK AFRIQUE SARL : site vitrine + boutique en ligne (commande transmise sur WhatsApp, reçu immédiat) + espaces clients et membres + outil de gestion interne qui fonctionne hors connexion (IndexedDB) et se synchronise en ligne (Supabase) quand c'est possible.

## Positioning

Entreprise locale de terrain (Bobo 2010) qui installe elle-même : photos réelles d'interventions, devis gratuit, contact WhatsApp direct, documents officiels (IFU, RCCM) sur chaque facture.

## Operating Context

Connexion mobile parfois instable, usage majoritaire sur téléphone Android, WhatsApp comme canal principal, impression A4 des proformas/factures et ticket de caisse 80 mm, paiements Espèces / Orange Money / Moov Money.

## Capabilities and Constraints

- React 19 + TypeScript + Vite + Tailwind 4, PWA hors ligne, servi par Laragon (Apache) sous /gestion-boutique/.
- Fonctionnalités existantes à préserver intégralement (routes #/, #/espace, #/membre, #gestion/...).
- Une ancienne version doit rester disponible (copie dans /gestion-boutique-ancienne/ et dossiers de sauvegarde).

## Brand Commitments

- Nom : CYBERLINK AFRIQUE SARL, logo existant (public/logo.png), couleurs bleu et blanc du logo (#2b3990 bleu profond, #29abe2 cyan).
- Slogans : « La technologie qui protège votre monde », « Qualité, sérieux et proximité », « Partenaire d'une Afrique connectée et sécurisée ».
- Le propriétaire a demandé des animations colorées et un rendu « ultra moderne ».
- Langue : français.

## Evidence on Hand

- Photos réelles de terrain : public/terrain/ et « photos terrains ».
- Coordonnées officielles : src/lib/entreprise.ts.
- Pas de témoignages, chiffres clients ou prix réels inventés : les articles de la boutique d'exemple sont marqués « Article d'exemple ».

## Product Principles

1. Le terrain d'abord : montrer le vrai travail (photos, réalisations) plutôt que des promesses.
2. Contact en un geste : WhatsApp et devis toujours à portée de pouce.
3. Hors connexion fiable : rien ne doit dépendre d'Internet pour la gestion.
4. Documents irréprochables : en-tête et pied officiels sur tout ce qui s'imprime.

## Accessibility & Inclusion

Contraste WCAG AA, cibles tactiles 44 px, lisible sur petits écrans Android et en plein soleil.

<!-- Faits déduits du projet et des demandes du propriétaire (non confirmés par entretien). -->
