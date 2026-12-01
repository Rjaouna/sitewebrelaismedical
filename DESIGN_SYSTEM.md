# Design System du back-office Relais Médical

## Sources

- [Layout Twig](templates/admin/base.html.twig) pour charger Bootstrap 5, Inter et les styles de l’administration.
- [Variables du back-office](assets/styles/design-system/admin-theme.css) pour la palette, la densité et les espacements.
- [Composants administratifs](assets/styles/admin.css) pour la navigation, les formulaires, les tableaux et les cartes.
- [Modale commune](templates/admin/_dialog.html.twig) pour les consultations et les formulaires AJAX.

## Palette et typographie

| Usage | Valeur |
| --- | --- |
| Fond de la zone de travail | `#F8FAFC` |
| Surface des composants | `#FFFFFF` |
| Action principale, lien actif, focus | `#0F766E` |
| Action principale au survol | `#115E59` |
| Sélection et information discrète | `#F0FDFA` |
| Texte principal | `#0F172A` |
| Texte secondaire | `#64748B` |
| Séparateurs et bordures de surface | `#E2E8F0` |
| Contour de champ interactif | `#8292A6` |

Inter est hébergée dans le projet. Le texte courant est en 14 px, les titres de page en 24 à 28 px et graisse 600. Les titres secondaires sont en 16 à 18 px. Les libellés secondaires, badges et métadonnées utilisent 12 à 13 px. Les champs de saisie passent à 16 px sur petit écran pour faciliter la saisie tactile. Les montants, ICE et taux utilisent des chiffres tabulaires.

## Layout et composants

- Utiliser le layout commun et la navigation groupée. La barre latérale fait 240 px sur ordinateur et 200 px sur tablette large. Jusqu’à 820 px, elle se replie derrière le bouton Menu.
- Donner toute la largeur disponible à la zone de travail. Les gouttières sont de 32 px sur ordinateur, 24 px sur tablette et 16 px sur mobile.
- Afficher un titre court, une description utile et, si disponible, l’action principale. Utiliser des surfaces unies pour les en-têtes. Espacer les composants de 4, 8, 12, 16, 24 ou 32 px, avec des rayons de 6 px pour les contrôles et de 8 px pour les surfaces. Réserver les ombres aux éléments flottants.
- Aligner recherche, filtres et tri avec le tableau. Réutiliser les tableaux Bootstrap `.table.table-hover` avec leurs en-têtes sémantiques. Limiter le défilement horizontal éventuel au conteneur d’un tableau générique.
- Afficher Clients et Inscriptions en tableau à partir de 1 200 px et en cartes compactes en dessous. Conserver les mêmes données et actions. Dans le tableau, garder les colonnes Entreprise, Contact, Adresse e-mail, ICE, Zone commerciale, Geste commercial, Statut du compte et Actions. Le badge rouge NEW dépend de l’indicateur serveur des comptes de moins de sept jours.
- Utiliser une action principale par groupe. Donner un libellé accessible aux boutons à icône et une infobulle aux actions de ligne compactes. Regrouper les actions secondaires sous « Autres actions ». Vérifier leur accès au clavier et la fermeture avec Échap.
- Réutiliser la modale plein écran pour les fiches administratives. L’en-tête contient le titre et la fermeture. Le corps défile et les actions restent accessibles dans le pied. Réutiliser les composants de sélection des médias et de la destination dans l’édition du contenu.
- Signaler les erreurs et confirmations avec les notifications partagées. Associer chaque champ à son libellé et chaque statut à un texte. Garder le focus visible. Prévoir les états de chargement, de résultat vide et d’erreur.

## Tableau de bord

Les statistiques commerciales sont intégrées dans Tableau de bord. Afficher les indicateurs au-dessus des graphiques et garder les raccourcis opérationnels dans une section distincte. Utiliser la devise de chaque rapport et les couleurs du thème. Associer les graphiques à des montants ou à des tableaux lisibles. Sur mobile, empiler les graphiques et conserver une grille compacte pour les indicateurs.

La courbe quotidienne et les barres mensuelles forment la première rangée de graphiques. Afficher les dates couvertes dans chaque bloc. Les graphiques couvrent au plus 31 jours ou 12 mois de la période choisie. Les jours et mois sans vente apparaissent à zéro. Le relevé quotidien permet de consulter l’ensemble de la période filtrée. Présenter les cinq produits en tête par des courbes de chiffre d’affaires HT, avec une légende qui affiche les totaux de la sélection et permet de masquer chaque courbe. Afficher les montants HT de l’anneau des catégories à côté du graphique.

La carte des zones place les repères sur les villes configurées dans les fiches commerciales. Un repère regroupe les zones de la même ville. Le tableau affiche le chiffre d’affaires HT et le nombre de commandes de chaque zone, y compris celles sans ville repère. Utiliser le fond local issu de [Natural Earth](https://www.naturalearthdata.com/downloads/50m-physical-vectors/) et les coordonnées de [GeoNames](https://www.geonames.org/MA/largest-cities-in-morocco.html).

Les filtres s’appliquent en AJAX. Leur sélection est conservée pendant la navigation dans le back-office. Les indicateurs et le graphique utilisent le même rapport serveur. Les permissions d’accès au rapport suivent le profil d’administration.

Les commandes reçues restent visibles dans un encart « Commandes à confirmer » avec leur montant HT. Les indicateurs, graphiques et classements présentent uniquement les commandes confirmées, en préparation, expédiées ou livrées. Une commande rejoint ces statistiques dès sa confirmation.
