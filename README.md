# Relais Médical

Site vitrine en français réalisé avec Symfony et Twig. Il reprend les menus et l’arborescence éditoriale du site WordPress de Relais Médical. AssetMapper distribue les images, les styles Bootstrap 5, GSAP et ScrollTrigger.

## Aperçu local

Depuis la racine du projet, avec PHP 8.2 ou supérieur et Composer.

```powershell
composer install
php bin/console asset-map:compile
php -S 127.0.0.1:8026 -t public
```

Ouvrir [l’accueil local](http://127.0.0.1:8026/). Relancer la compilation après toute modification dans `assets/`. Sur un serveur web, utiliser `public/` comme racine et compiler les ressources en environnement de production.

## Contenu repris de WordPress

- Les menus principal et mobile reprennent leur ordre et leurs rubriques. Les sept spécialités, les sous-catégories, les 104 fiches produits, les huit réalisations et les trois actualités reprennent leurs URL publiques.
- Le catalogue propose une recherche par nom ou référence. Les fiches utilisent les médias et les descriptions publics disponibles dans l’export. Les coordonnées de Contact et du SAV reprennent celles de la page WordPress.
- Les formulaires préparent un e-mail dans la messagerie du visiteur. La migration porte sur la vitrine publique, le catalogue et le contact.

Le contenu généré se trouve dans `config/site-content.json` et les images optimisées dans `assets/images/wordpress/`. Pour renouveler l’import, utiliser Python 3.10 ou supérieur et PHP avec GD et WebP. Le script lit les contenus publics sans exécuter le SQL.

```powershell
python scripts/import-wordpress.py 'C:/Users/wedigitall/Downloads/jaouna_relaisme.sql' --uploads 'F:/relais medical site web/relaismedical.com/wp-content/uploads' --uploads-zip 'F:/relais medical/wp-content.zip'
php bin/console asset-map:compile
```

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
