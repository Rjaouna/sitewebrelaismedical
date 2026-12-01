# Relais Médical — Audit typographique, accessibilité et SEO

Recette des 27 et 28 novembre 2026 sur une instance locale et une base SQLite isolée. La recette finale a utilisé Symfony en mode production, PHP 8.4, Chromium, axe-core 4.14.1 et Lighthouse 12.8.2. Les comptes, commandes et marges de recette ont été créés dans des bases temporaires sous `var/`.

## Typographie et lisibilité

L’audit initial a relevé des graisses jusqu’à 800, des styles typographiques redéfinis dans plusieurs feuilles et des tailles trop réduites dans les commandes et les interfaces secondaires. À 320 px, le SAV, l’inscription professionnelle, le tableau de bord et la modale de gestion débordaient. Le contrôle du texte agrandi à 200 % révélait également des débordements.

Inter Variable est désormais la famille de référence de la vitrine, du catalogue, du compte professionnel et de l’administration. Le sous-ensemble latin WOFF2, d’environ 47 Kio, est préchargé. Le sous-ensemble latin étendu est chargé selon les caractères utilisés. Les fichiers sont locaux et utilisent `font-display: swap`. La chaîne de secours demandée est conservée et sa hauteur d’x est ajustée par `font-size-adjust`. La licence SIL Open Font License est livrée avec les fichiers. La vitrine est en français. [Inter](https://rsms.me/inter/)

Les variables de `assets/styles/design-system/typography.css` pilotent les tailles, graisses, interlignages, couleurs et styles Bootstrap 5. Les classes `rm-display`, `rm-heading-xl` à `rm-heading-sm`, `rm-body-lg`, `rm-body`, `rm-body-sm`, `rm-caption`, `rm-label` et `rm-price` permettent d’appliquer le style indépendamment du niveau HTML. Les tailles varient avec `rem` et `clamp()`, avec une base navigateur de référence de 16 px.

| Élément | Desktop | Mobile | Graisse |
| --- | ---: | ---: | ---: |
| Hero d’accueil | 64 px | 38 px | 600 |
| H1 intérieur | 40 px | 30 px | 600 |
| H1 produit et H2 | 36 px | 28 px | 600 |
| H3 | 24 px | 22 px | 600 |
| H4 | 20 px | 18 px | 600 |
| H5 | 18 px | 16 px | 600 |
| H6 | 16 px | 16 px | 600 |
| Introduction | 18 px | 17 px | 400 |
| Paragraphe et champ de formulaire | 16 px | 16 px | 400 |
| Navigation principale | 15 px | 16 px | 500 |
| Méga-menu | 14 px | 15 px | 500 |
| Bouton | 15 px | 15 px | 600 |
| Label | 14 px | 14 px | 500 |
| Prix sur une fiche | 28 px | 24 px | 600 |
| Prix en liste | 20 px | 18 px | 600 |
| Nom de produit en liste | 16 px | 16 px | 500 |
| Référence produit | 13 px | 13 px | 500 |
| Fil d’Ariane | 13 px | 13 px | 400 |
| Pied de page et information secondaire | 14 px | 14 px | 400 |
| Badge | 12 px | 12 px | 500 |

L’interlignage passe à 1,12 pour le hero, 1,20 pour les H1, 1,25 pour les H2, 1,35 pour les H3 à H6, 1,60 pour le corps, 1,65 pour les descriptions longues et 1,50 pour les libellés secondaires. Le suivi des grands titres est de −0,032 em sur le hero et −0,025 em sur les H1 et H2. La mesure éditoriale est de 68 ch lorsque la largeur du composant le permet. Le 700 reste réservé aux mises en évidence ponctuelles.

L’harmonisation couvre le bandeau et le menu principal, le méga-menu, le hero, les écrans d’assemblage, les galeries, les cartes de spécialités et de produits, le catalogue et ses sous-catégories, les pages institutionnelles, les actualités, les réalisations, le SAV, le contact, le panier, les commandes, l’inscription, le compte client et les écrans d’administration. Les boutons, champs, badges, références, textes longs, filtres, tableaux et modales utilisent les mêmes règles.

## Responsive et accessibilité

| Largeur testée | États contrôlés | Débordements au niveau de la page |
| ---: | ---: | ---: |
| 320 px | 21 | 0 |
| 375 px | 21 | 0 |
| 390 px | 21 | 0 |
| 430 px | 21 | 0 |
| 768 px | 21 | 0 |
| 1024 px | 21 | 0 |
| 1280 px | 21 | 0 |
| 1440 px | 21 | 0 |
| 1920 px | 21 | 0 |

Les 21 états étaient l’accueil, le catalogue, la catégorie, la sous-catégorie, la fiche produit, la fiche à titre et référence longs, À propos, les spécialités, la liste des actualités, un article, la liste des réalisations, un projet, le SAV, le contact, la connexion, l’inscription, le méga-menu ouvert pendant les mesures, le compte actif, le panier, l’administration et une modale d’édition. Les tableaux larges et la navigation mobile peuvent défiler dans leur propre zone.

- Agrandissement du texte à 200 % testé avec une base de 32 px et une fenêtre de 770 px sur les 21 états. Aucun débordement de document mesuré.
- Espacements personnalisés testés à 390 px sur les 21 états avec interligne 1,5, lettres 0,12 em, mots 0,16 em et marge de paragraphe 2 em. Aucun débordement du document mesuré.
- Tests clavier réussis pour le lien « Aller au contenu », le transfert du focus vers le contenu, l’ouverture du méga-menu avec Entrée et la fermeture du méga-menu et de la modale avec Échap. Les formulaires sont étiquetés et les modales administratives ont un nom accessible. Les liens, champs et commandes ont un focus visible.
- Zéro violation remontée par axe sur les contrôles automatisés de la recette finale. Le texte principal sur blanc a un contraste mesuré de 14,06:1, le texte secondaire sur blanc de 7,03:1, le turquoise de référence sur le fond bleu pâle de 4,82:1, le contour de focus sur blanc de 6,43:1 et la bordure de champ de 3,12:1 sur son fond. Axe a laissé des contrastes à vérifier manuellement, notamment 48 éléments à l’accueil, 50 avec le méga-menu ouvert et 4 sur la fiche VIVO.
- La vue fixe du lit et son texte sont lisibles avec JavaScript désactivé. GSAP et ScrollTrigger s’activent à proximité de la scène sur les écrans compatibles. La recette navigateur a vérifié que les pièces restent visibles jusqu’à la configuration finale.
- L’image de fond de l’accueil se charge avec JavaScript désactivé. Chrome a confirmé le démarrage automatique dans le mode standard, l’absence de chargement automatique avec la réduction des mouvements et le fonctionnement des commandes manuelles de lecture et de pause.

La recette couvre Chromium et les contrôles ci-dessus. Une campagne lecteur d’écran (NVDA, VoiceOver, TalkBack), des tests Safari et Firefox et un contrôle visuel de tous les contrastes sur fonds animés restent à effectuer avant de revendiquer une conformité WCAG 2.2 AA complète. [WCAG 2.2, W3C](https://www.w3.org/TR/WCAG22/)

## Structure HTML, SEO et confidentialité B2B

Le contrôle initial a trouvé un en-tête `noindex` envoyé par Symfony sur la vitrine, des descriptions répétées, des titres hérités de WordPress qui altéraient la hiérarchie et des URL anciennes qui ne menaient plus à une page. Un titre principal unique est contrôlé sur chaque page du sitemap. Les pages partagent des repères HTML, un fil d’Ariane dans le document et des textes de remplacement pour les images informatives. Les titres éditoriaux importés sont normalisés au rendu. La fiche de la canule optique 7StarScope reprend un descriptif propre au produit après retrait d’un extrait provenant d’une autre fiche.

- La recette a vérifié le statut, le titre, la description, le H1, la hiérarchie, le canonical et l’indexabilité de **140 URL du sitemap**, dont une fiche de test. Elle a aussi vérifié **78 liens internes supplémentaires** et **1 186 ressources** recensées dans le HTML et les variantes d’images. Aucun échec dans ce scénario. Le nombre d’URL réel dépend du catalogue et des contenus publiés.
- Les canoniques sont absolues et la pagination possède sa propre URL. Les requêtes de recherche interne `?q=` et les catégories sans contenu utile sont exclues de l’indexation. Les pages de pagination hors limites renvoient 404. Les anciennes URL contrôlées redirigent en 301, notamment `/shop/`, `/accueil/`, `/actualites/`, `/contact-us/` et `/marque/comen/`. La dernière redirection mène à la section partenaires où COMEN est listé. Les chemins publics des produits sont conservés. [Google Search Central, URL canoniques](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) · [Google Search Central, pagination](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading)
- Les données structurées `Organization`, `WebSite`, `BreadcrumbList`, `Product` et `Article` ont été analysées comme JSON dans le navigateur. Les entrées des fils d’Ariane structurés ont été comparées aux liens visibles. Aucun prix confidentiel, avis ou note n’a été ajouté. L’objet `Offer` est réservé à un tarif réellement public. La conformité externe et l’éligibilité aux résultats enrichis n’ont pas été vérifiées sur un domaine de production. [Google Search Central, extraits de produits](https://developers.google.com/search/docs/appearance/structured-data/product-snippet)
- Les pages privées sont protégées côté serveur par l’authentification et les autorisations. La recette HTTP couvre les refus d’accès et les contrôles CSRF. En production, le fichier robots oriente l’exploration et les réponses privées portent `X-Robots-Tag: noindex, nofollow`. Le mode développement bloque l’indexation de l’aperçu. La recette a vérifié les pages produit en visite anonyme, avec un client autorisé et après désactivation de l’affichage des prix. Le prix personnalisé reste disponible uniquement dans le parcours autorisé et les données structurées restent publiques et stables.

## Inscription professionnelle et non-régression

Le contrôle du doublon intervient dès la recherche AJAX de l’ICE, avant de consulter l’annuaire. Le message invite le client à se connecter ou à contacter Relais Médical. Il s’applique à une demande existante comme à un compte actif. Le serveur revérifie l’ICE lors de la récupération de la fiche et lors de l’envoi de l’inscription. L’ICE et l’e-mail sont contrôlés dans la transaction d’écriture, y compris lorsque deux formulaires ont déjà reçu la même fiche d’établissement.

- `tests/audit-commerce.ps1` a terminé **113 contrôles HTTP**, le contrôle de migration historique et la vérification de l’intégrité SQLite. La suite a également testé 145 routes existantes et 742 ressources. Cas vérifiés pour l’inscription : établissement valide, deux sessions munies de la même fiche, ICE répété avec une autre adresse pendant la validation puis après l’activation, e-mail déjà utilisé avec un autre ICE, validation et accès au compte.
- `tests/audit-browser.mjs` a passé le parcours visuel et fonctionnel de régression dans Chrome. Le menu partagé, les modales, les opérations clients, le tableau de bord, la galerie produit, les téléchargements et la configuration finale du lit ont été vérifiés.
- `tests/audit-typography.mjs after` a reproduit le cas du doublon dans le vrai formulaire. Le message apparaît et l’étape e-mail reste fermée. La suite couvre aussi le responsive, le clavier, les contenus sans JavaScript, les trajectoires d’indexation et la confidentialité des prix. Aucun échec PHP, JavaScript, Twig ou Symfony dans les contrôles exécutés.

Le contrôle des doublons réutilise les données d’inscription existantes. Pour un ancien compte créé sans ICE enregistré, le contrôle se fait sur l’e-mail au moment de l’envoi. Aucune migration de schéma ni réécriture des comptes et conditions commerciales n’est nécessaire.

## Performance

AssetMapper compile les ressources locales. Les images concernées disposent de **1 126 variantes WebP** générées aux largeurs pertinentes parmi 192, 384, 768 et 1 152 px. Les originaux restent utilisés lorsqu’ils conviennent le mieux ou pour le zoom dans la galerie. Les images hors écran sont mises en chargement différé et l’image LCP de la fiche est prioritaire. La feuille Bootstrap de la vitrine est passée d’environ 232 Kio à 17 Kio en gardant la feuille complète dans l’administration. Le code GSAP est chargé lorsque la scène approche. L’image fixe de l’accueil apparaît avant le démarrage du média de fond et le bouton permet de contrôler la vidéo.

Lighthouse 12.8.2, profil mobile simulé, instance locale PHP intégrée. Valeurs avant/après arrondies au centième de seconde. Le serveur du passage initial est resté en mode développement en raison de l’ordre des variables PHP sous Windows. La recette finale a vérifié le mode production avec `variables_order=EGPCS`. Le changement de mode et l’absence de compression HTTP sur le serveur de recette doivent être pris en compte dans la comparaison.

| Page | Performance | Accessibilité | SEO | LCP | CLS | TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Accueil avant | 65 | 100 | 63 | 7,66 s | 0 | 17 ms |
| Accueil après | 93 | 100 | 100 | 2,86 s | 0 | 0 ms |
| Fiche VIVO avant | 74 | 99 | 63 | 5,55 s | 0 | 0 ms |
| Fiche VIVO après | 95 | 100 | 100 | 2,56 s | 0 | 0 ms |

La cible Lighthouse supérieure à 90 et la cible CLS de 0,1 sont atteintes sur les deux pages en laboratoire. Le LCP local reste supérieur à la cible de 2,5 s. Lighthouse identifie le délai de rendu, notamment le chargement des feuilles de styles, comme la phase principale du LCP. L’INP de terrain nécessite des données utilisateurs, indisponibles sur l’instance locale. Le TBT est une mesure de laboratoire distincte. PageSpeed Insights et Search Console pourront être utilisés sur le domaine public après déploiement. [Web Vitals, web.dev](https://web.dev/articles/vitals)

## Reproduction et déploiement

```powershell
composer validate --strict --no-check-publish
composer check-platform-reqs
composer audit
php bin/console lint:container --env=prod
php bin/console lint:twig templates --env=prod
php bin/console lint:yaml config --env=prod
php bin/console relais:images:build --env=prod
php bin/console cache:clear --env=prod
php bin/console asset-map:compile --env=prod
```

Les vérifications Composer et Symfony ci-dessus ont été exécutées avec succès. La compilation a produit 1 596 ressources. En production, définir `APP_ENV=prod`, `APP_DEBUG=0`, un `APP_SECRET` dédié et `RELAIS_PUBLIC_ORIGIN` sur l’origine HTTPS définitive. Pointer le serveur web vers `public/`, activer Brotli ou gzip pour HTML, CSS et JavaScript et conserver la base SQLite et les médias importés hors de ce répertoire. Puis vérifier `/robots.txt`, `/sitemap.xml`, les canoniques, les règles d’accès et les redirections sur le domaine réel.

```powershell
npm install --prefix var/typo-tools --no-audit --no-fund lighthouse@12.8.2 axe-core@4.14.1 playwright-core@1.65.1 purgecss@7.0.2
node scripts/build-bootstrap.mjs
php bin/console asset-map:compile --env=prod
pwsh -NoProfile -File tests/audit-commerce.ps1
node tests/audit-browser.mjs
node tests/audit-typography.mjs after
```

`scripts/build-bootstrap.mjs` sert à régénérer le fichier versionnable lorsque les classes Bootstrap utilisées changent. `RELAIS_TEST_CHROME` permet de désigner un autre exécutable Chrome pour les tests navigateur. Les rapports Lighthouse bruts sont sous `var/typography-before-651dfd230a/` et `var/typography-after-25ae45d214/`. Les mesures et captures après le dernier correctif de deux libellés accessibles sont sous `var/typography-after-02feaea53e/`. Le script écrit un nouveau dossier à chaque exécution.

## Fichiers concernés

- **Design System et JavaScript.** `assets/styles/design-system/typography.css`, `assets/styles/app.css`, `assets/styles/commerce.css`, `assets/styles/admin.css`, `assets/app.js`, `assets/assembly.js`, `assets/commerce.js`, `assets/admin.js`, `assets/fonts/Inter-OFL.txt`, `assets/fonts/inter-latin-variable.woff2`, `assets/fonts/inter-latin-ext-variable.woff2`. Les fichiers Manrope `assets/fonts/manrope.woff2` et `assets/fonts/OFL.txt` ont été retirés.
- **Rendu.** `templates/base.html.twig`, `templates/admin/index.html.twig`, `templates/commerce/account.html.twig`, `templates/commerce/basket.html.twig`, `templates/site/_assembly.html.twig`, `templates/site/_category-card.html.twig`, `templates/site/_document-card.html.twig`, `templates/site/_ui.html.twig`, `templates/site/about.html.twig`, `templates/site/catalog.html.twig`, `templates/site/contact.html.twig`, `templates/site/document.html.twig`, `templates/site/documents.html.twig`, `templates/site/home.html.twig`, `templates/site/not-found.html.twig`, `templates/site/product.html.twig`, `templates/site/specialties.html.twig` et `templates/site/support.html.twig`.
- **SEO et métiers.** `src/Controller/SeoController.php`, `src/Controller/SiteController.php`, `src/Controller/CommerceController.php`, `src/Controller/AdminController.php`, `src/Site/Seo.php`, `src/Site/PrivateIndexing.php`, `src/Site/EditorialHtml.php`, `src/Site/TextColor.php`, `src/Commerce/Accounts.php`, `src/Commerce/DuplicateIce.php`, `src/Commerce/Presentation.php`, `src/Commerce/Settings.php`, `config/packages/framework.yaml`, `config/managed-content.php` et `config/site-content.json`.
- **Ressources, configuration et recette.** `src/Command/BuildImageVariantsCommand.php`, `src/Site/ImageVariants.php`, `scripts/build-bootstrap.mjs`, `assets/lib/bootstrap/bootstrap.site.min.css`, `.gitignore`, `composer.json`, `composer.lock`, `README.md`, `tests/audit-commerce.ps1`, `tests/audit-browser.mjs`, `tests/audit-typography.mjs` et ce rapport.
