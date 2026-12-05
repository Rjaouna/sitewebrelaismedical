# Relais Médical

Site vitrine en français réalisé avec Symfony et Twig. Il reprend les menus et l’arborescence éditoriale du site WordPress de Relais Médical. AssetMapper distribue les images, les styles Bootstrap 5, GSAP et ScrollTrigger.

## Aperçu local

Depuis la racine du projet, avec PHP 8.2 ou supérieur et Composer.

```powershell
composer install
php bin/console relais:images:build
php bin/console asset-map:compile
php -d upload_max_filesize=36M -d post_max_size=38M -S 127.0.0.1:8026 -t public
```

Ouvrir [l’accueil local](http://127.0.0.1:8026/). Relancer la compilation après toute modification dans `assets/`. Sur un serveur web, utiliser `public/` comme racine et compiler les ressources en environnement de production. Définir `RELAIS_PUBLIC_ORIGIN` sur l’origine HTTPS retenue pour les URLs canoniques et le sitemap. Le mode développement indique aux moteurs de recherche de ne pas indexer l’aperçu.

## Contenu repris de WordPress

- Les menus principal et mobile reprennent leur ordre et leurs rubriques. Les sept spécialités, les sous-catégories, les 104 fiches produits, les huit réalisations et les trois actualités reprennent leurs URL publiques.
- Le catalogue propose une recherche par nom ou référence. Les fiches utilisent les médias et les descriptions publics disponibles dans l’export. Les coordonnées de Contact et du SAV reprennent celles de la page WordPress.
- Les formulaires préparent un e-mail dans la messagerie du visiteur. La migration porte sur la vitrine publique, le catalogue et le contact.

Le contenu généré se trouve dans `config/site-content.json` et les images optimisées dans `assets/images/wordpress/`. Pour renouveler l’import, utiliser Python 3.10 ou supérieur et PHP avec GD et WebP. Le script lit les contenus publics sans exécuter le SQL.

```powershell
python scripts/import-wordpress.py 'C:/Users/wedigitall/Downloads/jaouna_relaisme.sql' --uploads 'F:/relais medical site web/relaismedical.com/wp-content/uploads' --uploads-zip 'F:/relais medical/wp-content.zip'
php bin/console relais:images:build
php bin/console asset-map:compile
```

## Espace B2B et administration

- Ouvrir `/admin/`. Pour la première installation locale, le formulaire utilise le code du fichier `var/installation-admin.txt` s’il a été généré. Une fois le premier compte créé, le site retire le fichier et désactive ce formulaire.
- On peut aussi créer un administrateur avec la commande interactive `php bin/console app:admin:create`. Le mot de passe est saisi de façon masquée. Aucun compte ni mot de passe par défaut n’est livré.
- Pour installer le compte `admin@relaismedical.com`, exécuter `php bin/console app:fixtures:admin --env=prod` et saisir puis confirmer le mot de passe de façon masquée. Pour une automatisation non interactive, injecter le secret dans la variable d’environnement `RELAIS_ADMIN_FIXTURE_PASSWORD` au moment de l’exécution, sans le stocker dans le dépôt. Si l’adresse existe déjà, la commande ne change ni son mot de passe ni ses droits ; si elle appartient à un compte non administrateur ou désactivé, elle refuse l’opération.
- Le back-office gère les articles, les publications, les comptes clients, les demandes de devis, les médias et les contenus éditables. Les modifications s’enregistrent par AJAX.
- Dans **Site internet → Contenu des pages**, choisir une page, puis ouvrir le bloc à modifier. **Éléments communs** regroupe le menu, le pied de page et les textes partagés. **Site internet → Partenaires** gère les logos et leur ordre sur l’accueil et la page À propos.
- Les résumés, descriptions et textes éditoriaux utilisent un éditeur visuel. Symfony filtre la mise en forme avant publication. Pour reconstruire la bibliothèque locale de l’éditeur, exécuter `npm ci --prefix scripts/editor`, `npm run build --prefix scripts/editor`, puis `php bin/console asset-map:compile`.
- Le catalogue importé sert de base. Les modifications persistent dans SQLite et suivent les URL existantes. Les visiteurs voient les fiches sans tarif. Le geste commercial du client est déduit du prix catalogue HT. La remise produit s’applique ensuite sur ce montant HT, puis la TVA est calculée sur le prix final.
- Le panier dirige les articles tarifés vers **Commandes** et les références sans prix validé vers **Demandes de devis**. Dans une demande, saisir le prix unitaire HT de chaque ligne pour envoyer une offre. Le client peut accepter cette offre dans **Mon compte**. La commande reprend la devise, la TVA et les prix convenus.
- Les commandes suivent les étapes Reçue, Confirmée, En préparation, Expédiée et Livrée. Les changements sont datés et visibles dans le suivi client.
- PHP doit disposer de PDO SQLite et Fileinfo. Par défaut, la base est `var/relais-commerce.sqlite` et les médias importés sont dans `var/media/`. Conserver et sauvegarder ces données au déploiement. La variable `RELAIS_COMMERCE_DB` permet d’utiliser un autre chemin de base hors du répertoire public.
- Après la sauvegarde, exécuter `php bin/console relais:commerce:migrate --env=prod` pour appliquer la migration et vérifier l’intégrité SQLite.
- L’inscription contrôle d’abord si l’ICE est déjà lié à une demande ou à un compte. Si l’inscription est possible, les informations publiques de l’établissement sont affichées en lecture seule avant la saisie des accès. PHP doit disposer de cURL pour contacter le [fournisseur des fiches publiques](https://annuairesocietes.ma/llms.txt).
- Les demandes apparaissent dans **Comptes clients** avec le statut **En attente**. Dans **Examiner**, contrôler la fiche avec [SIMPL Recherche Entreprise](https://r-entreprise.tax.gov.ma/rechercheentreprise/), saisir le taux du geste commercial, puis choisir **Valider le compte**.

### Jeu de données commercial de démonstration

La commande suivante installe un jeu de démonstration cohérent : cinq zones commerciales, quinze comptes professionnels et trois à six commandes par compte, ainsi que des devis à différents stades. Elle conserve le catalogue, les contenus éditoriaux et les administrateurs, mais **remplace les comptes clients, les zones, les commandes, les devis et leurs journaux associés**. Sauvegarder la base avant toute utilisation sur un environnement existant.

```powershell
php bin/console relais:commerce:migrate --env=prod --no-interaction
php bin/console app:fixtures:commerce-demo --force --password='Un-mot-de-passe-solide-de-12-caracteres-minimum' --seed=20261129 --env=prod --no-interaction
php bin/console cache:clear --env=prod --no-debug
php bin/console asset-map:compile --env=prod --no-debug
```

Utiliser d’abord `--dry-run` pour contrôler l’opération sans modifier la base. Le mot de passe fourni est attribué aux quinze comptes de démonstration : il doit être remplacé avant tout accès public. Les commandes et les devis peuvent ensuite être exportés individuellement depuis leur liste au format PDF.

## Visuels et animation

- Les 23 WebP fournis dans `public/assets/pieces/` sont copiés à l’identique dans `assets/images/bed-pieces/` pour AssetMapper.
- `php scripts/prepare-bed.php` génère `config/bed-pieces.json` à partir des dimensions des WebP et des points de fixation repérés dans les deux vues (1 448 × 1 086 px). Des masques fixes séparent les zones articulées du couchage et du châssis à l’affichage. Les barrières sont réutilisées pour l’autre côté du lit.
- La télécommande rejoint son support en dernier. Chaque image suit le scroll à opacité constante.
- La photo montée sert aussi à l’accueil et à l’affichage statique pour les navigateurs qui réduisent les animations.

### Photographie illustrative

`assets/images/room.webp` a été créée avec l’outil ImageGen intégré, puis optimisée en WebP. Elle illustre l’environnement de soins dans les sections consacrées au SAV.

<details>
<summary>Brief utilisé pour la photographie</summary>

> Use case photorealistic-natural. Asset for the lower editorial section of a premium French medical equipment website called Relais Médical. Generate a single wide landscape editorial interior photograph, 3:2, of a modern, bright and welcoming private healthcare room, with a single medical bed taking the foreground, white molded rails and subtle dark sea-green upholstery panels influenced by the attached medical bed references, a soft white bed linen, pale sage wall panel, a little light oak wood, ivory curtains and diffused daylight from a tall window at the left. Clean and practical modern healthcare, understated Parisian editorial art direction. View from the door at eye level, composition with bed centered, naturally lit with gentle shadows, quietly warm yet neutral white balance, slate green accents. Clinical environment without any person, clutter, visible text, graphics, brand, or watermark. Render as a genuine premium architecture photograph. This is an illustrative room, not a reproduction of the reference product.

</details>
