# Audit final de Relais Médical

Audit et corrections du 27 novembre 2026. Les scénarios modifiant des données utilisent des bases et des comptes fictifs isolés sous `var/`. La recherche ICE utilise une fiche publique de référence. Les résultats concernent le code du projet et l’environnement de test en mode Symfony production.

## Recette du 28 novembre 2026

| Contrôle | Statut | Résultat de la recette |
| --- | --- | --- |
| Présentation centrée de la vitrine et de l’espace professionnel | Validée | La présentation précédente est restaurée. Sur l’aperçu local à 1 920 px, les conteneurs de l’accueil, du catalogue et de la fiche produit mesurent 1 440 px et celui de l’inscription 784 px. 24 écrans et états ont été testés dans Chrome sur 10 largeurs entre 320 et 2 560 px. |
| Back-office et modales | Validée | 29 rubriques et vues de l’administration testées entre 320 et 2 560 px. Les grilles conservent quatre colonnes sur les grands écrans. Les outils de sélection des médias et des destinations ont enregistré des modifications visibles sur la vitrine de recette. |
| Scène du lit | Validée | La recette Chrome atteint le dernier chapitre et vérifie le chargement de toutes les pièces. |
| Geste commercial et commande | Validée | Le geste commercial réduit le HT. La fiche, le panier et la commande ont été contrôlés avec un geste commercial seul et avec une remise produit. Le TTC catalogue sert de référence barrée. Un taux supérieur à 100 % est refusé. |
| Accessibilité et référencement | Validée pour les scénarios automatisés | Aucun débordement horizontal ni violation axe dans les 24 états testés. Le nom accessible du lien panier inclut la quantité exacte sur mobile. 140 URL du sitemap, 86 liens internes supplémentaires et 1 101 ressources contrôlés par la recette SEO. |
| Contrôles commerciaux et techniques | Validée | 129 contrôles HTTP en mode production, dont vérification du fournisseur ICE, gestion commerciale, rôles et intégrité SQLite. 145 routes et 796 ressources recensées par cette recette HTTP. Contrôles PHP, JavaScript, Twig, conteneur Symfony et compilation AssetMapper réussis. |

Le libellé accessible du panier annonce la quantité complète. Le changement du geste commercial utilise le taux déjà enregistré dans chaque compte et le schéma SQLite existant.

- `node tests/audit-typography.mjs after --no-lighthouse` a réussi. Mesures dans `var/typography-after-652e94d499/results.json`.
- `node tests/audit-admin-layout.mjs` a réussi. Résultats dans `var/admin-ux-after-EZ2QmC/results.json`.
- `node tests/audit-browser.mjs` a réussi. Captures et journaux dans `var/browser-audit-6bbbd0cd2cca/`.
- `pwsh -NoProfile -File tests/audit-commerce.ps1` a réussi. Journal et base de recette dans `var/audit-c02aff04e46345fe95c52fccaaa5c6ca.*`.

## Exigences du cahier des charges

| Exigence | Statut | Vérification et périmètre |
| --- | --- | --- |
| 1. Audit initial de Symfony, Twig, JavaScript, stockage et interfaces | Validée | Inspection des services, routes publiques et privées, composants, dépendances, données importées et modèle de données préexistant. Compilation et parcours réels décrits ci-dessous. |
| 2. Refonte graphique du back-office | Validée | Bootstrap 5, Manrope, palette Relais Médical et fiche établissement inspirée de la référence fournie. Contrôle visuel et mesures de la fiche sur trois tailles. |
| 3. Design System Twig, CSS et JavaScript | Partiellement validée | Navigation, fil d’Ariane, en-têtes, cartes, listes, champs, modale, actions, badges, interrupteurs, états vides, squelette, toast, filtres, pagination, graphique et médias sont partagés. Contrôle navigateur des composants utilisés dans les parcours. Conformité exhaustive d’accessibilité et couverture de tous les états de chaque composant non mesurées. |
| 4. CRUD AJAX | Validée | Création, lecture, mises à jour et retraits via Fetch sur les ressources qui le permettent. Suppression commerciale par archivage pour les clients et gestion par état pour les commandes existantes. Tests HTTP des opérations et essais Chrome des interactions principales. |
| 5. Modales plein écran | Validée | Composant unique `modal-fullscreen`, défilement interne, pied fixe, confirmation de fermeture si modification et protection pendant les requêtes. Géométrie plein écran mesurée sur trois formats. |
| 6. Listings | Partiellement validée | Recherche, filtres par état et par zone, tri alphabétique, pagination et totaux AJAX sur les listes métier. Le navigateur a exécuté la recherche et la pagination. La médiathèque est une grille et conserve un chargement global. Aucun test de charge sur un volume commercial important. |
| 7. Gestion des clients | Validée | Ordre récent, badge NEW calculé sur sept jours, validation manuelle, édition, suspension, activation, archivage, restauration, historique, paramètres commerciaux, zone et image. Mot de passe Symfony, confirmation, révocation des sessions et adresse e-mail immuable vérifiées. |
| 7.6. Image d’établissement | Partiellement validée | Import WebP vérifié, format non image refusé, lecture privée, retrait et ancienne URL contrôlés. Aperçu et glisser-déposer implémentés. L’import d’une image réelle a été testé par formulaire HTTP. Tous les gestes natifs de glisser-déposer ne sont pas couverts. |
| 8. Espace client | Validée | ICE et registre en lecture seule, nom et téléphone modifiables, deux adresses. Coordonnées AJAX testées en HTTP et dans Chrome. Aucun coût d’achat ni taux interne dans les données du compte client. |
| 9. Onboarding | Validée | Adresses absentes à l’inscription, écran de bienvenue, enregistrement et copie de l’adresse, action « Compléter plus tard » mémorisée. Essai après reconnexion dans une nouvelle session. |
| 10. Zones commerciales | Validée | Entité Doctrine `Zone` et relation vers le compte. CRUD, unicité, affectation et retrait, filtrage, suppression interdite pour une zone utilisée. Migrations, contrôle des clés étrangères et exécution depuis des modales testés. |
| 11. Catégories et sous-catégories | Validée | CRUD, ordre, visuel, visibilité et parents. Cycles et retraits avec associations refusés. La catégorie héritée `/categorie-produit/208/` affichait « ? » dans l’import statique et aucun produit importé n’y est associé. URL conservée sous un libellé explicite. Le libellé WordPress d’origine n’a pas été établi. |
| 12. Prix des produits | Validée | Coûts en centimes, filtre sans prix et prix provisoires, prix rapide, TVA sur les commandes, activation et désactivation via la publication du produit. Génération de propositions par catégorie sur la base de test, sans écrasement d’un coût validé. Ces propositions internes sont à contrôler avant publication. |
| 13. Gestes commerciaux et historique | Validée | Le taux client est déduit du prix catalogue HT. Une remise produit éventuelle s’applique ensuite, avant la TVA. La recette HTTP avec 100,00 MAD HT et un geste de 23,50 % a confirmé 76,50 MAD HT par unité, 153,00 MAD HT pour deux unités et 30,60 MAD de TVA. Les montants restent figés dans les commandes enregistrées et dans les offres de devis acceptées. |
| 14. Paramètres généraux, éditoriaux et commerciaux | Partiellement validée | Tous les groupes configurés acceptent une lecture et une écriture AJAX, avec validation. Visibilité tarifaire, inscriptions, identité, SEO, accueil, navigation, devis, commandes, TVA et notes de livraison/règlement sont gérés. Les mentions légales et les réseaux sociaux sont facultatifs. Le traitement d’un paiement et l’envoi de notifications par un prestataire restent à raccorder à un service. |
| 14. Paiement en ligne, livraison automatisée et notifications externes | Non validée | Le projet ne dispose pas de prestataires ni de paramètres de connexion pour ces services. Les commandes, le suivi administratif et les informations affichées dans le panier ont été testés indépendamment. |
| 15. Statistiques | Partiellement validée | Chart.js, ventes par devise, panier moyen, quantités, évolution journalière, clients, zones, catégories, produits et produits sans vente. Filtres calendaires et dimensions disponibles. Jeu de commandes vérifiant les regroupements, l’exclusion des annulations et l’état vide. Tous les croisements et grands historiques n’ont pas été éprouvés. |
| 16. Administration du site | Partiellement validée | Clients et administrateurs, profils d’accès, produits, catégories, marques, médias et documents, caractéristiques, pages CMS, publications, paramètres, SEO, textes, vidéo et visuels d’accueil, étapes et image de repli du lit. Les structures d’animation et la hiérarchie du méga-menu restent définies par les données du projet. Aucun gestionnaire de campagnes ou de slider multi-bannières distinct n’est fourni. |
| 16. Éditeur de hiérarchie du menu et campagnes multi-bannières | Non validée | Les libellés, les images du méga-menu et les contenus d’accueil sont administrables. L’ajout et le déplacement d’entrées de navigation ainsi que la gestion d’une suite de campagnes ne sont pas couverts par une interface dédiée. |
| 17. Sidebar et compteurs | Validée | Sections Vue générale, Commercial, Catalogue, Site internet et Administration. Indicateur des inscriptions en attente mis à jour, entrées filtrées selon le profil. |
| 18. Sécurité et traçabilité | Partiellement validée | Tests CSRF, rôle, profil éditorial, données privées, mauvais champs, doublons, accès aux médias et invalidation de session. Journal des écritures administratives avec identité, opération, cible et date. Vérifications fonctionnelles sur serveur de test. Infrastructure TLS, politique d’hébergement et analyse de sécurité externe hors de cet environnement. |
| 19. Architecture et migrations | Validée | Symfony, Twig, Bootstrap et Bootstrap Icons locaux, Fetch, AssetMapper, Chart.js, PDO/DBAL partagé et ORM pour les zones et l’affectation client. Doctrine Migrations enregistre les versions. Contrôle du mapping et des relations sur la base historique de test. |
| 20. Vérifications fonctionnelles finales | Partiellement validée | Tests réels de bout en bout et analyse des erreurs, routes et ressources. La matrice complète des navigateurs, appareils physiques, tailles, actions secondaires et hébergeurs reste à couvrir. |
| 21. Méthode, migrations et dossier de livraison | Validée | Corrections intégrées, scénarios rejouables, procédures de sauvegarde, migration, déploiement et validation ci-dessous. |
| Demande complémentaire. Galerie et fichiers dans la fiche article | Validée | Chrome a importé deux images, un PDF et un MP4. Vignettes, couverture, étiquette, icône et taille affichées. Associations et titre retrouvés après enregistrement et réouverture. Retrait d’un document enregistré en AJAX. |
| Demande complémentaire. Menu partagé et finition visuelle | Validée | Un bloc dans le gabarit public de base. Chrome a confirmé la liste des liens sur l’accueil et sept pages internes, la pastille Réalisations, le méga-menu, le contour Contact avec enveloppe et la visibilité de la rubrique active à 390 pixels. |

## Vérifications exécutées

- `php -l`, `lint:container`, `lint:twig templates` pour 33 fichiers, `lint:yaml config` pour 4 fichiers, vérification JavaScript par `node --check` et contrôle du diff réussis. AssetMapper a compilé 467 ressources.
- `tests/audit-commerce.ps1` a terminé un passage en production avec 110 contrôles HTTP, 145 routes et 451 ressources locales. Les réponses 403, 404, 409 et 422 attendues sont des cas d’erreur contrôlés. Un jeu historique préexistant vérifie la date, le statut NEW, la marge et les informations ICE après migration.
- `tests/audit-browser.mjs` ouvre Chrome sans fenêtre sur le serveur PHP. Le scénario contrôle la recherche, les modales, la protection des modifications, la zone, le prix rapide, Chart.js, la mise à jour du compte professionnel, les médias de l’article, le menu et l’arrivée au lit assemblé avec toutes ses pièces chargées. La fiche client a été vérifiée à 1 440 × 920, 820 × 1 000 et 390 × 844. Le dernier passage n’a relevé aucune exception JavaScript ni réponse HTTP imprévue sur ses écrans.
- Captures de recette dans `var/browser-audit-b6cbf30ed41c/`, notamment `menu-realisations.png`, `galerie-article.png`, `client-desktop.png`, `client-tablette.png` et `client-mobile.png`.
- `relais:commerce:migrate` vérifie `PRAGMA integrity_check`, `PRAGMA foreign_key_check` et le mapping ORM. Les tests démarrent sur une base isolée. Ils ne modifient pas les comptes ou les tarifs de l’établissement.
- `composer validate --strict --no-check-publish` et `composer check-platform-reqs --no-dev` ont réussi. Composer n’a signalé aucune alerte de sécurité pour les dépendances installées lors de l’actualisation du verrou.
- L’aperçu local est revenu sur le port 8026 après configuration des limites d’import. La route Réalisations renvoie 200 et utilise le bloc partagé.
- Les ventes statistiques sont comptées au moment de la création de la commande pour les statuts **Confirmée** et **Livrée**. Les commandes **Reçues** et **Annulées** sont exclues. Les périodes utilisent l’heure de Casablanca et les devises sont rapportées séparément.

## Anomalies traitées

- Modification de l’e-mail professionnel depuis le back-office. L’e-mail est désormais en lecture seule et le serveur rejette une mutation forcée.
- Compte client et entités commerciales sans date ou zone. Migration additive, reprise de la date ICE lorsqu’elle est connue et conservation des historiques.
- Commandes indisponibles. Ajout des commandes, de leurs transitions et de snapshots immuables HT, TVA, devise et quantités.
- Erreur 500 réelle lors du rendu des adresses dans « Mon compte ». Correction de la boucle Twig et reprise du scénario jusqu’à la commande.
- Absence de secret Symfony pour la configuration de production. Activation d’`APP_SECRET` avec valeur locale de développement dédiée.
- Pas de protection contre la suppression de certaines données référencées. Contrôles des zones, catégories, marques et médias utilisés.
- Images d’établissement sans stockage privé ni redimensionnement. Conversion WebP, accès authentifié et vérification de l’ancienne URL après retrait.
- Catégorie « ? » héritée de l’import. Libellé clarifié, URL conservée et produits vérifiés avant modification.
- Deux en-têtes publics différents. Centralisation de l’en-tête commerce dans `base.html.twig` et réutilisation par les pages publiques.
- Galerie administrée au moyen de champs texte. Import de fichiers, vignettes, sélection d’image principale et métadonnées de fichiers dans l’éditeur.
- Défilement de l’éditeur masquant son en-tête lors du ciblage d’une section. Défilement limité au corps de la modale et reprise du contrôle d’en-tête et de pied.
- Référence JavaScript résiduelle au précédent menu lors d’un redimensionnement. Suppression et reprise du parcours mobile et ordinateur, sans exception sur la recette finale.

## Fichiers clés

- `templates/admin/`, `assets/admin.js` et `assets/styles/admin.css` portent la navigation, les éditeurs plein écran, les listes et le Design System.
- `src/Commerce/Accounts.php`, `AdminAccess.php`, `Zones.php`, `src/Entity/` et `src/Migration/` portent les comptes, les droits et leurs relations.
- `src/Commerce/Basket.php`, `Sales.php` et `SalesStatistics.php` couvrent les tarifs, les devis, les commandes et le rapport commercial.
- `src/Commerce/CatalogEditor.php` et `Media.php` valident les associations et les métadonnées des images, PDF et vidéos.
- `templates/base.html.twig` inclut `templates/site/_commerce-header.html.twig` pour toute la vitrine. `assets/styles/commerce.css` porte la finition du menu.
- `tests/audit-commerce.ps1` et `tests/audit-browser.mjs` permettent de rejouer l’audit.

## Migrations et exploitation

- `App\Migration\Version202611270001` ajoute les zones, coordonnées, dates, images, commandes, journal et index utiles. Les comptes, devis et contenus existants sont conservés.
- `App\Migration\Version202611270002` ajoute les profils d’accès. Les administrateurs existants conservent l’accès complet.
- Le schéma est enregistré par Doctrine Migrations et sa version SQLite finale est **3**. Le retour arrière passe par restauration de la sauvegarde SQLite et des médias, avec une version du code compatible.
- La zone et son affectation utilisent le gestionnaire ORM sur la même connexion SQLite que les opérations historiques. La migration se fait par le point d’entrée contrôlé du projet. [Documentation Doctrine ORM](https://www.doctrine-project.org/projects/doctrine-orm/en/current/reference/advanced-configuration.html)
- Le catalogue importé est conservé dans `config/site-content.json`. Les éditions et retraits passent par les surcharges de la base. L’action « Préparer les prix manquants » propose des montants internes estimatifs. En production, vérifier ces coûts contre les tarifs des fournisseurs et valider les prix article par article.
- La tarification actuelle applique la devise paramétrée aux montants saisis. Préparer une mise à jour des tarifs si la devise change. Les commandes existantes gardent leur devise et leurs montants enregistrés.

## Recommandations et points restant à résoudre

- Renseigner la politique de livraison, les conditions de règlement, les mentions légales et les liens sociaux qui doivent être publiés.
- Définir les prestataires de notifications, de paiement et de livraison avant de raccorder et de tester ces intégrations de bout en bout. Le panier actuel enregistre une commande commerciale.
- Vérifier la disponibilité et les conditions d’accès au fournisseur ICE depuis l’hébergement de production. La recherche réelle a été vérifiée depuis l’environnement local.
- Mesurer le temps de réponse, les écritures simultanées, la conservation des images et le volume du journal avec des données représentatives. Les requêtes métier disposent d’index SQLite et les listes renvoient des pages limitées à douze éléments. Certains agrégats et listings parcourent encore les données côté serveur avant pagination.
- Compléter les essais sur Safari, Firefox et appareils physiques, ainsi que la recette d’accessibilité au clavier et lecteur d’écran. Aucune recette certifiante ni validation de l’hébergement cible n’a été exécutée.
- La refonte graphique concerne l’administration. Le nouveau menu commun et sa finition, ainsi que l’espace client et la commande, sont les exceptions demandées au maintien du rendu public. La vidéo et la scène du lit conservent leurs ressources et leur logique de défilement.

## Déploiement

Configurer le serveur pour PHP 64 bits 8.2 ou supérieur, SQLite 3.35 ou supérieur, PDO SQLite, Fileinfo, Mbstring, Iconv, cURL, ainsi que GD avec prise en charge de WebP. Le processus PHP doit écrire dans les dossiers de cache, de sessions et de médias et dans le répertoire de la base. La seule racine web doit être `public/`.

Pour accepter les fichiers jusqu’à 35 Mo, définir au moins `upload_max_filesize=36M` et `post_max_size=38M` dans la configuration PHP et adapter la limite de taille du serveur HTTP.

Définir `APP_ENV=prod`, `APP_DEBUG=0` et un `APP_SECRET` aléatoire fourni par l’environnement d’hébergement. Définir `RELAIS_COMMERCE_DB` et `RELAIS_MEDIA_DIR` si les données sont dans un volume persistant distinct. Les valeurs par défaut sont `var/relais-commerce.sqlite` et `var/media/`.

```sh
composer install --no-dev --prefer-dist --no-interaction --optimize-autoloader
composer check-platform-reqs --no-dev
php bin/console relais:commerce:migrate --env=prod --no-debug
php bin/console cache:clear --env=prod --no-debug
php bin/console asset-map:compile --env=prod --no-debug
```

Sur une installation vide, initialiser un administrateur avec `php bin/console app:admin:create`. La saisie du mot de passe est masquée. Les comptes existants ne nécessitent pas de nouvelle initialisation.

Sur Windows, la recette automatisée se rejoue depuis la racine avec PowerShell 7 et Node 22 ou supérieur. Chrome peut être indiqué via `RELAIS_TEST_CHROME`. Compiler les ressources de production avant la suite.

```powershell
./tests/audit-commerce.ps1
node tests/audit-browser.mjs
```

## Checklist de mise en production

- [ ] Sauvegarder la base SQLite de manière cohérente et sauvegarder les médias avant la mise en ligne.
- [ ] Vérifier la restauration de cette sauvegarde sur un environnement de recette.
- [ ] Confirmer les extensions PHP, la version SQLite, la racine `public/`, les permissions de fichiers, HTTPS et la configuration des cookies.
- [ ] Exécuter la migration, le contrôle d’intégrité et la compilation AssetMapper en mode production.
- [ ] Valider les profils administratifs et révoquer les anciens accès non utilisés.
- [ ] Vérifier une inscription, sa validation et une commande de bout en bout sur l’hébergement cible.
- [ ] Vérifier l’ICE, la taille maximale des téléversements, les médias privés et le routage des ressources statiques.
- [ ] Valider les prix, le taux de TVA, les délais, modes de règlement et informations légales saisis par l’entreprise.
- [ ] Contrôler le menu partagé, la vidéo, l’animation et les pages publiques après mise en cache.
- [ ] Vérifier le journal d’activité, le suivi des erreurs et la procédure de retour arrière avant ouverture.
