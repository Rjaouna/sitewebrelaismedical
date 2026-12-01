# Relais Médical — Audit du back-office

Recette locale du 28 novembre 2026 sur une base SQLite isolée, avec des clients, commandes, devis, zones, publications et médias de test. Le contrôle couvre la présentation, la navigation, le responsive et les parcours fonctionnels existants.

## Constats et corrections

| Point contrôlé | Avant | Après |
| --- | --- | --- |
| Menu sur ordinateur | Barre latérale de 252 px et libellés de 15 px en graisse 500 | Barre de 218 px sur grand écran et de 190 px sur tablette large, libellés de 14 px en graisse 400 et rubrique active en 500 |
| Navigation mobile | Rubriques dans un bandeau à défilement horizontal | Bouton Menu, rubriques groupées, fermeture après sélection ou avec Échap |
| Listes de gestion | Tableaux sur les écrans de données | Cartes avec accès aux mêmes filtres, à la pagination et aux actions. L’affichage Tableau reste disponible pour comparer plusieurs lignes |
| Grilles de cartes | Trois colonnes pour les partenaires et la médiathèque, une pour les blocs de page et les paramètres | Une grille commune à quatre colonnes dès 1 160 px, deux entre 621 et 1 159 px, puis une sur téléphone |
| Fiches clients | Toutes les actions côte à côte | Action principale visible, autres opérations regroupées sous un menu utilisable au clavier |
| Formulaires et modales | Largeurs de champ uniformes dans une grille de deux colonnes | Grille adaptée aux champs courts, largeur étendue pour les noms et les adresses, largeur complète pour les textes éditoriaux et les galeries |

Les cartes partagent des bordures, des espacements, des fonds et des états de focus communs. Les graphiques, panneaux de filtrage et textes longs disposent de la largeur dont ils ont besoin. Les modales restent utilisables en plein écran, avec leur bandeau et leurs actions visibles pendant le défilement du formulaire.

## Périmètre de vérification

| Espace | Rubriques contrôlées |
| --- | --- |
| Vue générale | Tableau de bord, statistiques |
| Commercial | Clients professionnels, inscriptions, commandes, devis, zones commerciales |
| Catalogue | Produits, catégories, marques, médiathèque |
| Site internet | Contenu des pages et ses sous-pages, Pages CMS, publications, partenaires |
| Administration | Administrateurs et accès, journal d’activité, paramètres |

Les mesures de mise en page couvrent 320, 390, 768, 1 024, 1 280, 1 440 et 1 920 px. La recette vérifie la largeur réelle du document et le nombre de colonnes sur écran large. La navigation Cartes/Tableau, le menu mobile et les actions secondaires ont des scénarios clavier distincts. Les outils automatisés complètent le contrôle visuel des captures dans Chrome.

## Résultats

- `tests/audit-admin-layout.mjs` a passé les 203 mesures de mise en page des 18 rubriques et 11 sous-pages de contenu. Aucun débordement du document. Les grilles présentes ont quatre colonnes à 1 280, 1 440 et 1 920 px. Le texte agrandi à 200 % a aussi été contrôlé sur les 29 écrans.
- Les 58 analyses axe à 390 et 1 440 px sur ces écrans n’ont remonté aucune violation. La bascule Cartes/Tableau, l’ouverture et la fermeture du menu au clavier, la navigation mobile vers Partenaires et les actions secondaires d’une fiche client ont été vérifiées. Les contrôles automatisés et clavier ont été exécutés dans Chrome.
- `tests/audit-browser.mjs` a confirmé la consultation et l’édition des clients, les modales plein écran sur ordinateur, tablette et téléphone, la gestion des zones, la pagination et les tarifs des produits, les images et documents, les graphiques et les paramètres. Les parcours publics et le compte professionnel ont aussi été parcourus.
- `tests/audit-typography.mjs after --no-lighthouse` a contrôlé 21 états publics ou privés à neuf largeurs, les espacements personnalisés et le zoom à 200 % de l’administration et de sa modale. Les contrôles du sitemap et des liens ont passé. Le premier passage a détecté un débordement du tableau de bord à 200 %. Le retour à la ligne dans les cartes a corrigé cet écart avant la recette finale.
- `tests/audit-commerce.ps1` a passé 114 contrôles HTTP, la vérification de migration historique et les contrôles d’intégrité SQLite et Doctrine. Les actions métier et les autorisations ont été vérifiées avec des données de recette.

Les captures de référence sont dans `var/admin-ux-before-5kSgiF/` et la recette finale dans `var/admin-ux-after-Ojaw0m/`. Les essais avec des lecteurs d’écran et sur d’autres moteurs de navigateur restent à faire.

## Reproduction

Les commandes de reproduction utilisent les dépendances de recette locales dans `var/typo-tools`. Les captures, journaux et mesures JSON sont générés dans `var/` sur une base temporaire.

```powershell
npm install --prefix var/typo-tools --no-audit --no-fund axe-core@4.14.1 playwright-core@1.65.1
php bin/console asset-map:compile --env=prod
node tests/audit-admin-layout.mjs
node tests/audit-browser.mjs
node tests/audit-typography.mjs after --no-lighthouse
pwsh -NoProfile -File tests/audit-commerce.ps1
```
