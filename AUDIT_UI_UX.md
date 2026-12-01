# Relais Médical · Audit UI/UX

## Fusion du tableau de bord et des statistiques

Le menu latéral mène au Tableau de bord. Les anciens liens `/admin/#stats` ouvrent la même vue. L’accès aux données commerciales suit les permissions de l’API existante. La version unifiée présente 17 rubriques et 11 sous-vues.

Les ventes sont affichées par devise à partir des commandes confirmées, en préparation, expédiées ou livrées. Le chiffre d’affaires HT correspond à la somme des lignes retenues et le panier moyen HT à cette somme divisée par le nombre de commandes retenues. Le classement des produits prend les cinq premiers par chiffre d’affaires HT. Les barres donnent un repère par rapport au produit en tête et affichent les montants exacts.

La courbe quotidienne couvre jusqu’à 31 jours et les barres mensuelles jusqu’à 12 mois. Les deux blocs indiquent leurs dates et disposent chacun d’un sélecteur d’indicateur. Le relevé quotidien couvre l’ensemble de la période filtrée. L’anneau des catégories affiche les montants HT par famille, avec regroupement des autres catégories au-delà des quatre premières lorsque cinq segments sont dépassés.

| Vérification | Preuve locale |
| --- | --- |
| Captures avant et après la refonte des graphiques | [Avant](var/admin-ux-after-1hXBxq/overview-1440.png) · [Tableau de bord complet](var/admin-ux-after-ucu7kL/tableau-de-bord-complet.png) · [Tablette](var/admin-ux-after-ucu7kL/overview-768.png) · [Mobile](var/admin-ux-after-ucu7kL/overview-390.png) |
| Regroupement de plusieurs commandes sur un même jour, changement d’indicateur indépendant, regroupement par mois, répartition par catégorie, périodes de 30 jours et de 12 mois, réinitialisation et état vide | [Recette Chrome](tests/audit-admin-layout.mjs) |
| Compatibilité de l’ancien lien, filtres appliqués en AJAX, conservation pendant la navigation et réinitialisation | [Parcours Chrome](var/browser-audit-863fa6ee9535/tableau-de-bord-statistique.png) |
| Contrôles de largeur, de zoom et axe des 28 vues finales | [Mesures](var/admin-ux-after-ucu7kL/results.json) |
| 57 écrans de formulaire et d’édition contrôlés à 390, 768 et 1 440 px | [Mesures des modales](var/admin-ux-after-t1ZKuj/results.json) |
| 133 contrôles HTTP, dont accès au rapport refusé à un profil éditorial | [Journal de la recette](var/audit-1cfdc513181249ffac84179c90f8427e.log) |

## Refonte du back-office du 29 novembre 2026

Les 18 rubriques administratives et les 11 sous-vues de Contenu des pages ont été rendues et capturées dans Chrome aux largeurs de 390, 768 et 1 440 px avant et après refonte. La nouvelle version a aussi été contrôlée de 320 à 2 560 px sur neuf largeurs. L’inventaire ci-dessous détaille les écrans et états recensés lors de l’audit général du 28 novembre.

| Contrôle | Résultat | Preuve locale |
| --- | --- | --- |
| Cohérence des 29 écrans | Layout Twig commun, en-têtes sans bandeaux, navigation compacte et composants Bootstrap 5 harmonisés. | [Planche avant](var/admin-ux-before-hltpZr/planche-1440.png) · [Planche après](var/admin-ux-after-dOrUhA/planche-1440.png) |
| Tableau Clients et Inscriptions | Huit colonnes à partir de 1 200 px, recherche et filtres intégrés, badge NEW, accès direct aux actions principales. Cartes aux formats plus étroits. Intervention visuelle pour éviter la coupure du libellé « Geste commercial » et rendre plus de place à la liste sur tablette. | [Ordinateur](var/admin-ux-after-dOrUhA/clients-1440.png) · [Tablette](var/admin-ux-after-dOrUhA/clients-768.png) · [Mobile](var/admin-ux-after-dOrUhA/clients-390.png) |
| Responsive, accessibilité et clavier | Aucun débordement sur les largeurs testées. Aucun écart relevé par axe aux largeurs de 390 et 1 440 px. Agrandissement du texte à 200 %, navigation repliée, infobulle au focus et fermeture des actions avec Échap vérifiés. | [Mesures](var/admin-ux-after-dOrUhA/results.json) · [Tablette](var/admin-ux-after-dOrUhA/planche-768.png) · [Mobile](var/admin-ux-after-dOrUhA/planche-390.png) |
| Parcours commerciaux et édition | Modales plein écran, mise à jour de la fiche client, médias, paramètres, prix, commandes, réponse au devis et conversion rejoués dans Chrome. Les 132 contrôles HTTP ont couvert notamment les opérations AJAX et les profils d’accès. | [Fiche de commande](var/browser-audit-2dd62a6a70f7/administration-detail-commande.png) · [Journal HTTP](var/audit-e0c2cd5080c84ae1a77e0e8c48cb26aa.log) |
| Installation | Formulaire rendu aux trois formats. Le code incorrect a été rejeté avec un message. La création du premier administrateur et la fermeture de l’installation ont été vérifiées avec une base isolée. | [Mobile](var/admin-design-installation-A9lRQQ/installation-390.png) · [Ordinateur](var/admin-design-installation-A9lRQQ/installation-1440.png) |

Les règles communes se trouvent dans [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) et leur application est requise par [AGENTS.md](AGENTS.md). Les changements se concentrent sur `templates/admin/`, `assets/admin.js`, `assets/styles/admin.css`, le thème administratif et les tests. Les essais navigateur de cette refonte utilisent Chrome avec des tailles de fenêtre simulées.

### Évaluation visuelle de cette refonte

| Critère | Avant | Après | Observation |
| --- | --- | --- | --- |
| Cohérence graphique | 7 | 9 | Les couleurs et les composants des listes, des dialogues et de l’installation suivent désormais les mêmes règles. |
| Ergonomie | 7 | 9 | Les filtres, les coordonnées et les gestes commerciaux se lisent dans le tableau. Les actions les plus fréquentes sont directement accessibles. |
| Lisibilité | 7 | 9 | La hiérarchie des titres laisse davantage de place aux données. Les lignes du tableau restent plus compactes avec des raisons sociales longues. |
| Responsive | 8 | 9 | Le menu se replie sur tablette étroite et les informations client passent en cartes. |
| Accessibilité | 8 | 8,5 | Libellés d’actions, infobulles au focus et menu testés au clavier. La note est fondée sur les essais Chrome et axe. |
| Qualité globale | 7,5 | 9 | L’interface utilise moins de surfaces décoratives, avec les parcours administratifs et commerciaux rejoués après la refonte. |

## Audit général du 28 novembre 2026

Recette du 28 novembre 2026 en mode Symfony production sur la machine locale. Les essais d’écriture utilisent des bases SQLite isolées et des comptes de recette. La référence visuelle est le logo Relais Médical, sa palette pétrole et turquoise, et la typographie Inter du site. La comparaison avant/après s’appuie sur les captures de la version centrée précédente et sur les deux passes de vérification de cette intervention.

## Inventaire des écrans

**Vérifié** correspond à un rendu navigateur contrôlé. Les opérations métier mentionnées ont aussi été rejouées sur les données de recette. Les rapports JSON référencés en fin de document donnent le résultat par URL ou par écran.

### Vitrine, compte et écrans système

| Écran ou état | Statut | Contrôle principal |
| --- | --- | --- |
| Accueil `/` | Vérifié | Menu, vidéo, commandes de lecture, lien vers le catalogue et animation du lit jusqu’au dernier chapitre. Affichage fixe avec JavaScript désactivé ou mouvement réduit. |
| À propos `/a-propos/` | Vérifié | En-tête, présentation, activités, fondateurs et partenaires. |
| Nos spécialités `/nos-specialites/` | Vérifié | Cartes, liens de catégorie et menu partagé. |
| Catalogue `/boutique/` | Vérifié | Grille, filtres de navigation, pagination, recherche avec un ou plusieurs résultats et état vide. |
| Catégories et sous-catégories `/categorie-produit/…` | Vérifié | Fil d’Ariane, sous-catégories, assortiment et liens vers les fiches. |
| Fiches produits `/produit/…` | Vérifié | Fiche avec tarif pour un compte habilité, tarif masqué hors session, fiche sur devis, fiche sans image, références longues et remise. |
| Actualités `/category/actualites/` et alias `/actualites/` | Vérifié | Liste, date et lien vers la publication. |
| Article d’actualité | Vérifié | Image, hiérarchie des titres, contenu et retour à la liste. |
| Réalisations `/realisations/` | Vérifié | Projet mis en avant, grille, accès aux fiches. |
| Détail d’une réalisation `/portfolio/…` | Vérifié | Galerie, légende, contenu, demande de contact et retour aux projets. |
| Pages CMS et marques publiées | Vérifié | Rendu éditorial contrôlé sur la route commune. Création, publication et retrait rejoués en HTTP. |
| SAV `/service-apres-vente/` | Vérifié | Présentation, image, coordonnées et formulaire partagé avec Contact. |
| Contact `/contact/` | Vérifié | Libellés, contraintes de saisie, intention du bouton de messagerie et liens de contact. |
| Connexion `/compte/` | Vérifié | Connexion client et administrateur, saisie refusée et retour à la destination demandée. |
| Inscription `/compte/inscription/` | Vérifié | Recherche par ICE, fiche d’établissement, doublon, création et activation. Vérification réelle du fournisseur ICE et scénarios d’erreur en HTTP. |
| Tableau de bord client `/compte/` | Vérifié | Geste commercial, premières connexions, coordonnées, commandes et devis associés au compte. |
| Panier `/panier/` | Vérifié | États vide, tarifé, sur devis et mixte. Quantités, TTC de référence, geste commercial, remise et recalcul AJAX. |
| Détail du devis côté client | Vérifié | Offre chiffrée, commentaire, conversion et accès à la commande. |
| Détail de la commande côté client | Vérifié | Étapes horodatées et lien avec le devis. |
| Installation `/admin/installation/` | Vérifié sur configuration isolée | Formulaire rendu, mauvais code refusé, création du premier administrateur, redirection et fermeture de l’installation. |
| Page introuvable | Vérifié | Statut 404, accès au catalogue et retour à l’accueil. |
| Accès réservé à l’administration | Vérifié | Cas 403 pour un compte professionnel. Présentation française et retour au compte. |
| Erreur serveur générique | Gabarit vérifié | Même présentation de secours, texte générique. Le test n’injecte pas de panne serveur dans l’aperçu actif. |

Le rapport `publicResponsive.pages` est la liste exhaustive des URL du sitemap rendues dans Chrome. Il comprend les URL individuelles des produits, réalisations, articles et catégories, ainsi qu’une fiche de recette. Les alias, liens supplémentaires, routes privées et ressources binaires ont des contrôles spécifiques. Les routes techniques JSON, fichiers, robots et sitemap n’ont pas d’écran indépendant.

### Back-office `/admin/`

| Rubrique ou écran identifié | Statut | Résultat principal |
| --- | --- | --- |
| Tableau de bord `#overview` | Vérifié | Compteurs, raccourcis et droits associés aux modules. |
| Statistiques `#stats` | Vérifié | Filtres, données Chart.js, changement de période, cas sans résultat et chiffres du scénario de recette. |
| Clients professionnels `#clients` | Vérifié | Cartes et tableau, recherche, fiche, geste commercial, accès, zone, mot de passe, photo et historique. |
| Inscriptions `#pending` | Vérifié | Badges, examen, données légales et validation. |
| Commandes `#orders` | Vérifié | Liste, tri chronologique, recherche par numéro, fiche ouvrable, coordonnées de livraison, articles, total et transitions. |
| Devis `#quotes` | Vérifié | Liste, demande, message du client, édition des prix, réponse AJAX, offre publiée et dossier converti. |
| Zones commerciales `#zones` | Vérifié | Création, édition, affectation, confirmation avant suppression et état vide. |
| Produits `#products` | Vérifié | Cartes et tableau, recherche, pagination, éditeur, prix rapide, galerie et pièces jointes. |
| Catégories `#categories` | Vérifié | Hiérarchie, parent, visibilité et choix du média. |
| Marques `#brands` | Vérifié | Liste, modification et publication de recette. |
| Médiathèque `#media` | Vérifié | Import, aperçu, ouverture, renommage et suppression. |
| Contenu des pages `#site-content` | Vérifié | Accès aux pages et hiérarchie des blocs. |
| Contenu · Accueil `#site-content/accueil` | Vérifié | Blocs vidéo, spécialités, lit et contenus de l’accueil. |
| Contenu · À propos `#site-content/a-propos` | Vérifié | Blocs de la présentation, activités et partenaires. |
| Contenu · Spécialités `#site-content/specialites` | Vérifié | Fiche d’introduction et accès aux catégories. |
| Contenu · Catalogue `#site-content/catalogue` | Vérifié | Introduction et accès au catalogue. |
| Contenu · Réalisations `#site-content/realisations` | Vérifié | Intro et texte administrable des fiches. |
| Contenu · Actualités `#site-content/actualites` | Vérifié | Bloc d’introduction et lien aux publications. |
| Contenu · SAV `#site-content/sav` | Vérifié | Publications des prestations, illustration et demande d’intervention. |
| Contenu · Contact `#site-content/contact` | Vérifié | Introduction et coordonnées. |
| Contenu · Panier `#site-content/panier` | Vérifié | Livraison et règlement. |
| Contenu · Éléments communs `#site-content/elements-communs` | Vérifié | Navigation, méga-menu, bloc contact et pied de page. |
| Contenu · Pages CMS `#site-content/pages-cms` | Vérifié | Accès à l’éditeur de page CMS. |
| Pages CMS `#pages` | Vérifié | Liste, édition et publication. |
| Publications `#documents` | Vérifié | Liste, flux actualités et réalisations, éditeur et médias. |
| Partenaires `#partners` | Vérifié | Cartes, logos, modification, ordre et suppression. |
| Administrateurs `#admins` | Vérifié | Profils, activation et permissions. |
| Journal d’activité `#activity` | Vérifié | Présentation des opérations, tri et consultation. |
| Paramètres `#settings` | Vérifié | Rubriques, réglages commerciaux, TVA, comptes, identité éditable et sauvegardes. |

### Composants et états transversaux

| Composant | Statut | Couverture |
| --- | --- | --- |
| Navigation principale et méga-menu | Vérifié | Menu actif, ouverture et fermeture, focus au clavier, version mobile et accès depuis les pages internes. |
| Navigation mobile du back-office | Vérifié | Ouverture et fermeture au clavier, sélection d’une rubrique, hauteur du menu replié sur les pages courtes. |
| Cartes, tableaux et pagination | Vérifié | Quatre colonnes administratives sur grand écran, une ou deux colonnes sur écrans réduits, bascule Cartes/Tableau et zone de tableau scrollable. |
| Modales et formulaires | Vérifié sur les parcours de recette | Panneau plein écran, en-tête et pied fixes, fermeture, changements en attente, validation native et sauvegarde AJAX. |
| Notifications et erreurs | Vérifié sur les parcours de recette | Message de succès, erreur de validation, action refusée, protection CSRF et accès refusé. |
| État vide et chargement | Vérifié | Chargement des listes, filtres sans résultat, panier vide, demandes et historiques sans données. |
| Médiathèque et sélecteurs | Vérifié | Recherche, vignettes, choix d’image, affichage des formats et lecture du changement sur la vitrine. |

## Problèmes et corrections

| Priorité | Problème constaté | Correction appliquée |
| --- | --- | --- |
| Haute | Commande et devis présentés comme un bloc de texte. Étape active et action difficiles à distinguer. | Bandeau avec statut, suivi daté, cartes d’articles et montants, client et livraison regroupés, validation de statut activée après une sélection. Fiche livrée consultable en lecture seule. |
| Haute | Certaines actions réservées à une rubrique pouvaient entrer dans le traitement d’une autre. | Validation des actions par ressource et contrôle de l’identifiant. Les droits des profils, le jeton CSRF et les opérations valides ont été rejoués. |
| Haute | L’interface Symfony brute lors d’un accès refusé interrompait le parcours. | Gabarit français reprenant l’identité du site, avec retour au compte et à l’accueil. |
| Moyenne | Navigation, formulaires et cartes de l’administration visuellement trop proches de leurs fonds. | Navigation pétrole, bandeaux gradués, fonds de filtre, surfaces teintées, icônes et statuts sémantiques. |
| Moyenne | Les pages courtes du back-office dilataient le fond du menu replié sur mobile. | Ligne de navigation à hauteur naturelle et contrôle de son espace résiduel pour chaque rubrique. |
| Moyenne | Variations dans les couleurs, les arrondis, le focus et les messages entre la vitrine, le compte et l’administration. | Palette, états, bordures, ombres et rayons partagés. Typographie Inter, échelle existante et focus visible commun. |
| Moyenne | L’accès à un dossier commercial par numéro complet et le tri chronologique étaient peu explicites. | Recherche par libellé, tri ancien/récent et libellés de tri par client. |
| Moyenne | Erreur serveur sans JSON et recherche vide peu parlantes. | Réponse de remplacement lisible, avis de taille et textes d’état adaptés à la rubrique. |
| Basse | L’alias de la marque Comen pouvait renvoyer à un fragment absent après retrait des partenaires. | La destination pointe vers le titre des partenaires quand cette section existe. |

## Design System retenu

- `typography.css` fournit Inter, les niveaux H1 à H6, des tailles adaptatives et les styles de chiffres et de libellés. Les titres de cartes suivent la hiérarchie de l’écran.
- `theme.css` centralise le pétrole, le turquoise, les surfaces, les bordures, les états de succès et d’erreur, les rayons, le focus sur fond sombre et l’ombre des cartes. La vitrine continue de lire l’identité enregistrée dans les paramètres.
- Les actions primaires utilisent le pétrole, les actions secondaires un fond clair avec contour et les actions destructives un état distinct. Les icônes réutilisent les symboles SVG du projet. Les badges combinent couleur et texte.
- Les formulaires utilisent les libellés associés et la validation native. Les modales réutilisent le gabarit Twig partagé, le dialogue natif et les classes Bootstrap déjà présentes. Les notifications conservent un statut accessible.
- Les pages restent centrées. Les quatre colonnes administratives sont réservées aux écrans larges. Les mises en page des fiches empilent les sections selon l’espace disponible.

## Contrôleurs relus

- `AdminController` couvre l’installation, le tableau de bord, les images privées, les listes, les permissions et les écritures JSON ou multipart. Le routage des actions, le tri et la recherche des dossiers ont été contrôlés.
- `CommerceController` couvre l’ICE, la session, le profil, les médias, le panier et l’acceptation des offres. Le scénario de recette vérifie les états autorisés et refusés.
- `SiteController` couvre l’accueil, les alias, le catalogue et ses filtres, les contenus publics et le statut 404. La cible de l’alias Comen tient compte de la présence de la section.
- `SeoController` couvre `robots.txt` et `sitemap.xml`. La vérification HTTP contrôle les réponses, l’indexabilité publique et les routes privées.

## Notes argumentées avant et après

Les notes sont une appréciation de conception sur dix. Elles s’appuient sur les écrans et les parcours examinés.

| Critère | Avant | Après | Motif |
| --- | ---: | ---: | --- |
| Cohérence graphique | 6,5 | 8,7 | Les couleurs existaient déjà sur la vitrine. Le back-office et le compte partagent maintenant une palette, des niveaux et des composants plus reconnaissables. |
| Ergonomie | 6,5 | 8,6 | Les listes et le menu étaient fonctionnels. Les statuts, actions, montants et conditions de livraison se repèrent plus vite dans les fiches. |
| Lisibilité | 7,0 | 8,8 | Inter était déjà en place. Les bandeaux, espacements, étapes et blocs financiers renforcent la hiérarchie. |
| Responsive | 7,8 | 9,0 | Les précédents écrans s’adaptaient. Le menu des pages courtes est corrigé et le rendu est contrôlé sur toutes les URL du sitemap aux six résolutions requises. |
| Accessibilité | 7,5 | 8,7 | Les contrôles existants sont complétés par un lien panier nommé, une étape courante annoncée et des retours d’erreur lisibles. La recette manuelle exhaustive avec assistances reste à réaliser. |
| Qualité globale | 7,0 | 8,7 | Une identité plus visible, des fiches commerciales structurées et une couverture de recette plus large. |

## Fichiers modifiés

- `assets/styles/design-system/theme.css`, `assets/styles/admin.css`, `assets/styles/app.css`, `assets/styles/commerce.css`.
- `assets/admin.js`, `templates/base.html.twig`, `templates/admin/index.html.twig`, `templates/admin/_dialog.html.twig`, `templates/admin/setup.html.twig`, `templates/bundles/TwigBundle/Exception/error.html.twig`.
- `src/Controller/AdminController.php`, `src/Controller/SiteController.php`.
- `tests/audit-admin-layout.mjs`, `tests/audit-browser.mjs`, `tests/audit-typography.mjs`, `tests/audit-commerce.ps1`.

## Résultats de la recette finale

| Essai | Résultat observé | Preuves |
| --- | --- | --- |
| `node tests/audit-typography.mjs after --all-pages` | 140 URL rendues à 360, 390, 768, 1024, 1440 et 1920 px. Aucun débordement ni H1 manquant dans ces mesures. 25 écrans et états passés aux contrôles axe et aux tests d’espacement et d’agrandissement. 86 liens supplémentaires et 1 102 ressources contrôlés sans échec. | `var/typography-after-9636af14c3/results.json` et captures |
| `node tests/audit-admin-layout.mjs` | 29 rubriques et sous-vues sur neuf largeurs entre 320 et 2560 px. Aucun débordement, aucun écart de quatre colonnes sur grand écran et aucune violation axe relevée à 390 ou 1440 px. Hauteur du menu fermé et agrandissement à 200 % vérifiés. | `var/admin-ux-after-GToybC/results.json` et captures |
| `node tests/audit-browser.mjs` | Parcours client et administrateur passés. Commande et devis, affichage des montants, lecture seule, mises à jour AJAX et conversion vérifiés. Aucune exception JavaScript ni réponse HTTP inattendue dans ce parcours. | `var/browser-audit-bef2236664fe/` |
| `pwsh -NoProfile -File tests/audit-commerce.ps1` | 132 contrôles HTTP passés, avec 145 routes et 797 ressources recensées. Intégrité SQLite, clés étrangères, mapping Doctrine et migration historique contrôlés. | `var/audit-291b83f4c4f44629b9b2b6e3e314880f.*` |
| Premier administrateur | GET 200, code erroné 422, création 303 et installation fermée. Rendu contrôlé aux six largeurs du brief sur l’HTML issu du contrôleur isolé. | `var/setup-audit-cd5f02e7/installation-390.png` et `installation-1440.png` |
| PHP, Twig, JavaScript et ressources | Quatre contrôleurs vérifiés par PHP, 38 gabarits Twig sans erreur, conteneur Symfony validé, JavaScript vérifié par Node et 1 603 ressources compilées. | Sorties des commandes de recette |

Les rapports Lighthouse locaux de l’accueil et d’une fiche produit indiquent des scores de performance de 92 et 95 sur 100, avec 100 sur 100 en accessibilité et en référencement sur ces deux pages. La mesure ne constitue pas une certification WCAG.

## Limites de la recette

- La recette couvre Chrome, les contrôles automatisés axe et plusieurs parcours clavier. Safari, Firefox, les appareils physiques, VoiceOver et NVDA nécessitent une recette manuelle complémentaire.
- Les essais d’écriture se déroulent sur des bases isolées avec des profils de recette et le catalogue importé. La charge et les services d’hébergement de production demandent une validation dans leur environnement.
- Le formulaire de contact ouvre le logiciel de messagerie. L’envoi effectif par un fournisseur de messagerie dépend du poste de l’utilisateur. Le scénario ne transmet aucun message externe.

## URL publiques rendues aux six résolutions

Chaque URL de cette liste a répondu HTTP 200 avec un titre de page unique et une largeur mesurée dans Chrome. La fiche `/produit/fixture-audit/` appartient à la base de recette.

- `/`
- `/a-propos/`
- `/boutique/`
- `/categorie-produit/anesthesie/`
- `/categorie-produit/bloc-operatoire/`
- `/categorie-produit/gestion-de-la-douleur/`
- `/categorie-produit/mere-et-enfant/`
- `/categorie-produit/mere-et-enfant/maternite/`
- `/categorie-produit/mere-et-enfant/neonataloge/`
- `/categorie-produit/mere-et-enfant/pediatrie/`
- `/categorie-produit/mobilier-hospitalier/`
- `/categorie-produit/mobilier-hospitalier/chariots-brancards/`
- `/categorie-produit/mobilier-hospitalier/chevets/`
- `/categorie-produit/mobilier-hospitalier/fauteuils-et-tables-dexamen/`
- `/categorie-produit/mobilier-hospitalier/lits/`
- `/categorie-produit/mobilier-hospitalier/logistique-hospitalier/`
- `/categorie-produit/non-classe/`
- `/categorie-produit/reanimation/`
- `/categorie-produit/transplantation-cutane/`
- `/category/actualites/`
- `/contact/`
- `/formation-des-ingenieurs-medicaux-dans-le-cadre-des-partenariats-relais-medical-et-le-ministere-de-la-sante/`
- `/nos-specialites/`
- `/participation-a-levenement-incontournable-medica-a-dusseldorf-avec-notre-partenaire-exclusif-comen-pioneer-dans-le-domaine-des-equipements-medico-technique/`
- `/portfolio/centre-hospitalier-regionale-de-zagora/`
- `/portfolio/clinique-international-de-marrakech-cim-sante/`
- `/portfolio/clinique-le-marrakech/`
- `/portfolio/clinique-lhermitage-casablanca/`
- `/portfolio/direction-regionale-de-la-sante-de-errachidia/`
- `/portfolio/direction-regionale-de-la-sante-de-oujda-inauguration-par-le-ministre-de-la-sante/`
- `/portfolio/hpimo-oujda/`
- `/portfolio/service-de-neonatalogie-hopital-denfant-chu-rabat/`
- `/produit/accessoires-pour-la-chirurgie-specifiques/`
- `/produit/aiguilles-de-radiocontraste-rc/`
- `/produit/aiguilles-pour-thermocouple-jetables-sc/`
- `/produit/aiguilles-prf-et-thermolesion/`
- `/produit/aiguilles-rf-pulsees-xe-prf/`
- `/produit/aiguilles-xe/`
- `/produit/appaeil-ecg/`
- `/produit/appareil-aeeg/`
- `/produit/appareil-danesthesie-ax-500/`
- `/produit/appareil-danethesie-ax-700/`
- `/produit/appareil-de-mesure-de-buliburine/`
- `/produit/appareil-dhypothermie-p6/`
- `/produit/appareil-doxygenotherapie-a-haut-debit-nf5/`
- `/produit/appareil-microgreffe-de-meek/`
- `/produit/appareil-phototherapie-infantile/`
- `/produit/appareil-phototherapie-tunnel/`
- `/produit/armoires-de-chambre/`
- `/produit/aspirateur-chirurgical-newhospivac350/`
- `/produit/berceau-a-hauteur-fixe-bc-108/`
- `/produit/berceau-a-hauteur-fixe/`
- `/produit/berceau-a-hauteur-variable-bc107/`
- `/produit/berceau-a-hauteur-variable/`
- `/produit/berceau-pour-le-rooming-in/`
- `/produit/bistouri-electrique/`
- `/produit/canule-optique-7starscope/`
- `/produit/canules-de-thermolesion-tl/`
- `/produit/centrale-de-monitorage/`
- `/produit/chariot-brancard-moderne-vela/`
- `/produit/chariot-danesthesie-linkar/`
- `/produit/chariot-durgence-uniko/`
- `/produit/chariot-durgence/`
- `/produit/chariots-brancard-oneday/`
- `/produit/chariots-brancard/`
- `/produit/chevet-cubik/`
- `/produit/couveuse-avec-moniteur-neonatal/`
- `/produit/couveuse-de-transport/`
- `/produit/couveuse-neonatal/`
- `/produit/couveuse-pour-nouveau-ne-b5/`
- `/produit/couveuse-stadard-b2/`
- `/produit/defibrillateur-biphasique-moniteur/`
- `/produit/defibrillateur-biphasique/`
- `/produit/dermatomes/`
- `/produit/divan-dexamen-hauteur-fixe-lh99174/`
- `/produit/eclairage-operatoire-mobile-zw-500d-l/`
- `/produit/eclairage-operatoire-mobile-zz-400l/`
- `/produit/eclairage-operatoire-slimled/`
- `/produit/eclairage-operatoire-symphonie/`
- `/produit/eclairage-plafonnier-mono-copoule-zw-700d/`
- `/produit/elements-de-transport-newgo/`
- `/produit/fauteuil-pour-prelevement-du-sang/`
- `/produit/fauteuil-pour-traitements-et-therapies/`
- `/produit/fauteuils-relax/`
- `/produit/fixture-audit/`
- `/produit/garrot-electronique-2-circuits-de-pression-regulee-g10904/`
- `/produit/garrot-pneumatique-electromecanique-a-1-circuit-de-pression/`
- `/produit/garrot-pneumatique-electromecanique-a-2-circuits-de-pressions/`
- `/produit/gel-crespine-pour-le-traitement-de-larthrose/`
- `/produit/generateur-de-lesions-top-tlg-20-stp/`
- `/produit/generateur-de-resection-vaporisation-bipolaire-et-thermofusion-mcb/`
- `/produit/lampe-dexamen-zz-a250l/`
- `/produit/laryngoscope-macintosh-a-fibre-optique-ti-019-214/`
- `/produit/laryngoscope-miller-a-fibre-optique-ti-019-215/`
- `/produit/laser-obstetrical-pour-placenta/`
- `/produit/lit-daccouchement-electrique-3-moteurs-m-2-db/`
- `/produit/lit-daccouchement-electrique-4-moteurs-m-2-dx-s/`
- `/produit/lit-de-reanimation-bariatrique-botero/`
- `/produit/lit-de-soins-intensifs-et-semi-intensifs/`
- `/produit/lit-de-soins-intensifs-vivo/`
- `/produit/lit-electrique-de-reanimation-pediatrique-talent/`
- `/produit/lit-electrique-pour-pediatirque-smile/`
- `/produit/lit-electrique-pour-pediatrie-creo/`
- `/produit/lit-pour-hospitalisation-et-soins-semi-intensifs/`
- `/produit/mailles-et-supports-en-v/`
- `/produit/modular-patient-monitor-2/`
- `/produit/moniteur-de-patient-k1/`
- `/produit/moniteur-foetal-c21/`
- `/produit/moniteur-foetal-ecran-tactile-7-pouces-c11/`
- `/produit/moniteur-foetal-et-maternel-c22/`
- `/produit/moniteur-multi-parametres-pour-patients-c30/`
- `/produit/mur-technique-modulaire-unika/`
- `/produit/new-hospivac-400/`
- `/produit/plate-forme-denergie-complete/`
- `/produit/plateforme-dechographie-et-micro-endoscope/`
- `/produit/pompe-a-perfusion/`
- `/produit/pousse-seringue-mono-et-double-voies/`
- `/produit/respirateur-de-reanimation-2/`
- `/produit/respirateur-de-reanimation-avancee-v6-v8/`
- `/produit/respirateur-de-reanimation-neonatal-nv50-nv60-nv70/`
- `/produit/respirateur-durgence-et-de-transport-v1/`
- `/produit/respirateur-vni-cpap-hfcn-nv10/`
- `/produit/respirateur-vni-cpap-hfcn-nv8/`
- `/produit/robot-de-desinfection-des-locaux-hyper-light-series-e/`
- `/produit/robot-de-desinfection-des-locaux-hyper-light/`
- `/produit/station-danesthesie/`
- `/produit/station-de-perfusion-multivoie/`
- `/produit/table-chauffante-standard-bq20/`
- `/produit/table-chauffante/`
- `/produit/table-daccouchement-electrique-eleva/`
- `/produit/table-de-traitement-de-la-douleur-c-table/`
- `/produit/table-dexamen-a-hauteur-variable-electrique/`
- `/produit/table-doperation-electrique-pour-chirurgie-generale-c660/`
- `/produit/table-doperation-electrohydraulique-c600/`
- `/produit/tables-de-travail/`
- `/produit/tensio-oxymetre/`
- `/produit/videolaryngoscope-vl3r/`
- `/realisations/`
- `/relais-medical-a-eu-lhonneur-de-participer-a-la-4eme-edition-du-congres-de-la-societe-marocaine-biomedical-un-rendez-vous-incontournable-pour-les-professionnels-de-la-sante/`
- `/service-apres-vente/`
