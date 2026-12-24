# Ma boutique : site vitrine et gestion de la boutique

Plateforme web en deux parties :

- **Le site vitrine public** (adresse principale, `#/`) : présente l'entreprise, ses réalisations, ses projets, ses produits et ses coordonnées (téléphone, WhatsApp, e-mail, adresse).
- **L'espace de gestion** (`#gestion`, lien « Espace gestion » en bas du site), protégé par mot de passe, en 4 rubriques :
  - **Boutique** : tableau de bord (avec la liste « À faire »), caisse, produits (prix d'achat, prix de vente, stock), dépenses.
  - **Clients** : demandes reçues du site, fichier clients, devis (impression PDF, envoi WhatsApp), interventions avec affectation des techniciens, contrats de maintenance avec rappels, avis clients.
  - **Personnel** : employés et techniciens, présences, salaires.
  - **Site** : contenu de la vitrine, sauvegarde.

Les visiteurs du site peuvent **demander un devis** et **laisser un avis** (lien direct à envoyer aux clients : `adresse-du-site/#/avis`). Les avis choisis s'affichent comme témoignages sur la vitrine.

L'espace de gestion **fonctionne sans Internet** : tout est enregistré sur l'appareil, puis envoyé automatiquement vers la base en ligne dès que la connexion revient. Les autres téléphones et ordinateurs récupèrent alors les changements. Les montants sont en francs CFA.

## Ce qu'il faut installer (une seule fois)

1. **Node.js** version 22 ou plus récente : https://nodejs.org (choisissez « LTS », puis installez avec les options par défaut).
2. **Visual Studio Code** : https://code.visualstudio.com
3. Ouvrez ce dossier dans VS Code (menu **Fichier > Ouvrir le dossier**).
4. VS Code propose d'installer les **extensions recommandées** (en bas à droite) : cliquez sur **Installer**. Elles servent à mettre le code en forme, à repérer les erreurs et à afficher VS Code en français.

## Lancer l'application

Ouvrez le terminal de VS Code (menu **Terminal > Nouveau terminal**) et tapez :

```bash
npm install
```

C'est à faire une seule fois (et après chaque ajout de bibliothèque). Ensuite, pour lancer l'application :

```bash
npm run dev
```

Ouvrez l'adresse affichée (en général http://localhost:5173) dans votre navigateur. Chaque modification enregistrée dans VS Code s'affiche aussitôt.

Astuce : `Ctrl+Maj+B` (ou `Cmd+Maj+B` sur Mac) lance aussi l'application, sans rien taper.

Sur un téléphone branché au même Wi-Fi, utilisez l'adresse « Network » affichée dans le terminal.

## Les commandes utiles

| Commande           | À quoi elle sert                                          |
| ------------------ | --------------------------------------------------------- |
| `npm run dev`      | Lance l'application pour travailler dessus                |
| `npm run verifier` | Cherche les erreurs dans le code                          |
| `npm run format`   | Remet tout le code en forme                               |
| `npm run build`    | Prépare la version à mettre en ligne (dossier `dist`)     |
| `npm run preview`  | Affiche la version préparée par `build`, pour la vérifier |

## Où sont les données ?

1. **Sur l'appareil** (base IndexedDB, via Dexie) : l'application marche même sans Internet.
2. **En ligne** (Supabase) : chaque modification faite hors connexion est mise en file d'attente, puis envoyée dès que l'appareil est connecté. Le voyant en haut de l'espace de gestion indique l'état : vert « À jour », orange « Hors connexion · N modification(s) en attente », rouge en cas d'erreur (toucher le voyant relance la synchronisation).

Si le même élément est modifié sur deux appareils hors connexion, c'est la dernière modification envoyée qui est gardée.

Sans configuration Supabase, l'application fonctionne uniquement sur l'appareil (pas de mot de passe, pas de partage) : pensez alors à télécharger une sauvegarde chaque semaine depuis l'onglet **Sauvegarde**.

## Brancher la base en ligne (une seule fois)

1. Créez un compte gratuit sur https://supabase.com puis un **nouveau projet**.
2. Dans le projet, ouvrez **SQL Editor > New query**, collez le contenu du fichier [`supabase/schema.sql`](supabase/schema.sql) et cliquez **Run**.
3. Toujours dans SQL Editor, déclarez-vous **administrateur principal** (remplacez l'adresse et le nom) :
   ```sql
   insert into public.membres (email, nom, role) values ('votre.email@exemple.com', 'Votre nom', 'admin')
     on conflict (email) do update set role = 'admin', actif = true;
   ```
4. Dans **Authentication > Sign In / Providers > Email** : laissez **Allow new users to sign up** activé et désactivez **Confirm email**. N'importe qui peut créer un mot de passe, mais seules les adresses autorisées dans « Comptes et droits » ont accès à quelque chose.
5. Dans **Project Settings > API**, copiez l'**URL** et la clé **anon public**. Copiez le fichier `.env.example` sous le nom `.env.local` et collez-y ces deux valeurs.
6. Relancez `npm run dev`, ouvrez l'espace de gestion, touchez **« Première connexion »** et choisissez votre mot de passe. La première connexion demande Internet ; ensuite l'application reste utilisable hors connexion.

**Après chaque mise à jour de l'application, exécutez à nouveau `supabase/schema.sql` en entier** : il peut être relancé sans risque. Les comptes déjà autorisés avec une ancienne version deviennent administrateurs.

## Comptes et droits (vendeurs, gérants…)

L'administrateur principal ouvre **Administration > Comptes et droits**, saisit l'adresse e-mail de la personne et coche ses droits (ou choisit un modèle : Vendeur, Chef de boutique, Secrétariat, Comptable). La personne ouvre ensuite le site suivi de `#gestion`, touche **« Première connexion »** et choisit son mot de passe.

| Droit                                 | Ce qu'il permet                                                                  |
| ------------------------------------- | -------------------------------------------------------------------------------- |
| Vendre                                | Onglet **Vendre** : panier, encaissement, reçus. Ne voit que ses propres ventes. |
| Remises                               | Saisir une remise sur une vente.                                                 |
| Annuler                               | Annuler une vente (les produits reviennent en stock).                            |
| Prix d'achat                          | Voir les prix d'achat, les marges et les bénéfices.                              |
| Produits                              | Ajouter et modifier les produits, les prix et le stock.                          |
| Rapports                              | Tableau de bord et ventes de tous les vendeurs.                                  |
| Dépenses, Clients, Personnel, Vitrine | Les rubriques du même nom.                                                       |

Un compte **Vendeur** (droit « Vendre » seul) ne reçoit jamais les prix d'achat sur son téléphone, ne peut ni faire de remise ni annuler une vente, et ne voit que l'onglet Vendre. Ces limites sont appliquées **par la base en ligne elle-même** : même un vendeur qui bricolerait l'application ne pourrait pas les contourner. Chaque vente est signée automatiquement par le compte qui l'a faite, et le stock est déduit par la base en ligne, ce qui évite les erreurs quand plusieurs téléphones vendent en même temps.

À la déconnexion, les données sont effacées du téléphone (elles restent en ligne) : un téléphone partagé ne montre rien à la personne suivante. Pour retirer l'accès à quelqu'un, décochez « Compte actif » : cela prend effet à sa prochaine connexion à Internet.

Les visiteurs du site ne peuvent lire que la vitrine publiée et les avis publiés, et seulement _ajouter_ une demande ou un avis.

Si des données existaient déjà sur un appareil avant de brancher la base en ligne, ouvrez l'onglet **Sauvegarde**, téléchargez une sauvegarde puis restaurez-la : tout sera envoyé en ligne.

## Espace clients

**Côté équipe** (onglet « Espace clients ») : demandes, clients, projets, rendez-vous, devis, interventions,
maintenance et avis.

**Côté site** (bouton « Espace clients » en haut du site, adresse `#/espace`) :

- **Tout visiteur** peut demander un devis, une maintenance, un service ou une assistance.
  La demande arrive dans « Demandes ».
- **Un client** peut suivre ses projets (avancement), ses rendez-vous, ses devis envoyés, ses maintenances et
  nos interventions chez lui. Ses demandes arrivent déjà liées à sa fiche.

Pour lui ouvrir l'accès : fiche du client › « Ouvrir l'espace client » › « Envoyer sur WhatsApp ».
Il reçoit un lien et un **code personnel** (10 caractères). Pas de compte ni de mot de passe à créer.

- « Nouveau code » rend l'ancien code inutilisable. « Fermer l'accès » coupe l'espace.
- Le client ne voit **jamais** les notes internes, les devis en brouillon, ni les techniciens et adresses
  des interventions. C'est la base en ligne qui fait ce tri (fonction `espace_client`).
- Après cette mise à jour, **relancez `supabase/schema.sql`** dans Supabase.

## Organisation du code

```
src/
  App.tsx              Choix entre le site vitrine et l'espace de gestion, barre d'onglets
  index.css            Couleurs et polices (modifiez-les ici)
  lib/db.ts            Structure des données et suivi des modifications à envoyer en ligne
  lib/sync.ts          Synchronisation avec la base en ligne (envoi puis réception)
  lib/enLigne.ts       Connexion à Supabase (valeurs du fichier .env.local)
  lib/compte.ts        Connexion / déconnexion du gérant
  lib/vitrineDonnees.ts  Contenu affiché sur le site vitrine
  lib/images.ts        Réduction des photos avant enregistrement
  lib/format.ts        Mise en forme des montants (F CFA) et des dates
  lib/styles.ts        Style commun des champs de saisie
  components/ui.tsx    Briques d'interface : cartes, boutons, chiffres clés
  components/hooks.tsx Fenêtre de confirmation et petits messages
  pages/Vitrine.tsx    Le site public
  pages/Caisse.tsx     Onglet Vendre (panier, encaissement) ; components/Recu.tsx : le reçu imprimable
  pages/Comptes.tsx    Comptes et droits (administrateur)
  lib/droits.ts        Liste des droits et modèles de comptes
  lib/ventes.ts        Enregistrer / annuler une vente, calcul des marges
  pages/               Un fichier par onglet : Accueil, Caisse, Stock, Depenses, Demandes, Clients, Devis,
                       Interventions, Maintenance, Retours, Personnel, Presences, Salaires,
                       VitrineGestion, Sauvegarde, et la page Connexion
  lib/statuts.ts       Couleurs des statuts et calcul des échéances de maintenance
  lib/interventions.ts Clôture d'une intervention (recalcule la prochaine maintenance)
supabase/schema.sql    Script de création de la base en ligne
```

## Outils utilisés

- **React 19** et **TypeScript** : l'interface et le langage.
- **Vite** : lance et construit l'application très vite.
- **Tailwind CSS 4** : la mise en forme, directement dans les composants.
- **Dexie** : la base de données dans le navigateur.
- **Supabase** : la base de données en ligne et la connexion par mot de passe.
- **vite-plugin-pwa** : installation sur téléphone et utilisation hors connexion.
- **Prettier** et **Oxlint** : mise en forme et détection d'erreurs.
- **Motion** (`motion/react`) : animations de l'interface (apparitions, onglets, fenêtres, transitions de pages).
- **GSAP** (gratuit, extensions comprises) : titres animés lettre par lettre ou ligne par ligne (SplitText) et effets au
  défilement (ScrollTrigger). Voir `src/components/TitreAnime.tsx`.
- **Polices Fontsource** (hébergées avec l'application, donc disponibles hors connexion) : **Space Grotesk** pour
  les titres, **Inter** pour le texte, **JetBrains Mono** pour les codes. À changer dans `src/index.css`.
- Toutes les animations se réduisent si le téléphone ou l'ordinateur demande « moins d'animations ».

## Mettre l'application en ligne (plus tard)

Après `npm run build`, le dossier `dist` peut être publié gratuitement sur Netlify, Vercel ou Cloudflare Pages (glisser-déposer du dossier sur leur site). Le fichier `.env.local` doit être présent au moment du `npm run build`.

L'adresse du site affiche la vitrine ; ajoutez `#gestion` à la fin pour l'espace de gestion. Sur un téléphone, ouvrez l'espace de gestion puis menu du navigateur > « Ajouter à l'écran d'accueil » : l'application s'installe et s'ouvre directement sur la gestion, même hors connexion.

## Prochaines étapes possibles

- Droits différents pour le patron, les vendeurs et les techniciens (par exemple, un technicien ne voit que ses interventions).
- Factures à partir des devis acceptés, et suivi des paiements clients.
- Protection anti-spam des formulaires du site (captcha).
- Suivi des crédits clients et des fournisseurs.
- Reçus de vente à imprimer ou à envoyer par WhatsApp.
