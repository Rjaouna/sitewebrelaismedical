<?php

return [
    'accueil' => ['Accueil', '/', 'image', [
        'banniere' => ['Bannière vidéo', 'Accueil', ['hero_*']],
        'services' => ['Bandeau des services', 'Accueil', ['strip_*']],
        'lit' => ['Lit médicalisé · boutons et visuel', 'Démonstration du lit', ['bed_label', 'bed_catalog*', 'bed_still_image', 'bed_demo*']],
        'lit-etapes' => ['Lit médicalisé · les six étapes', 'Démonstration du lit', ['step_*']],
        'lit-reperes' => ['Lit médicalisé · points clés et repères', 'Démonstration du lit', ['bed_highlight_*', 'bed_note_*']],
        'specialites' => ['Bloc Nos spécialités', 'Accueil', ['category_*']],
        'sav' => ['Bloc Service après-vente', 'Services et contact', ['support_*']],
        'realisations' => ['Bloc Réalisations', 'Accueil', ['projects_*']],
        'actualites' => ['Bloc Actualités', 'Accueil', ['news_*']],
        'seo' => ['Référencement de l’accueil', 'Référencement', ['seo_*']],
    ]],
    'a-propos' => ['À propos', '/a-propos/', 'building', [
        'introduction' => ['En-tête et introduction', 'Pages institutionnelles', ['about_title', 'about_intro']],
        'mission' => ['Notre mission', 'Pages institutionnelles', ['about_mission*']],
        'activites' => ['Nos activités', 'Pages institutionnelles', ['about_activit*']],
        'partenaires' => ['Titre du bloc Partenaires', 'Pages institutionnelles', ['partners_title']],
    ], ['#partners' => 'Gérer les logos des partenaires']],
    'specialites' => ['Nos spécialités', '/nos-specialites/', 'layers', [
        'introduction' => ['En-tête et introduction', 'Pages institutionnelles', ['specialties_page_*']],
    ], ['#categories' => 'Gérer les spécialités et catégories']],
    'catalogue' => ['Catalogue', '/boutique/', 'box', [
        'introduction' => ['En-tête et introduction', 'Pages institutionnelles', ['catalog_page_*']],
    ], ['#products' => 'Gérer les fiches produits', '#categories' => 'Gérer les catégories']],
    'realisations' => ['Réalisations', '/realisations/', 'image', [
        'introduction' => ['En-tête et introduction', 'Réalisations', ['portfolio_title', 'portfolio_intro']],
        'fiches' => ['Paragraphe standard des fiches', 'Réalisations', ['portfolio_project_intro']],
    ], ['#documents/project' => 'Gérer les fiches Réalisations']],
    'actualites' => ['Actualités', '/category/actualites/', 'document', [
        'introduction' => ['En-tête et introduction', 'Pages institutionnelles', ['news_page_*']],
    ], ['#documents/news' => 'Gérer les actualités']],
    'sav' => ['Service après-vente', '/service-apres-vente/', 'tools', [
        'introduction' => ['En-tête et introduction', 'Pages institutionnelles', ['support_page_title', 'support_page_intro']],
        'prestations' => ['Prestations', 'Pages institutionnelles', ['support_page_services']],
        'image' => ['Image du service après-vente', 'Services et contact', ['support_image']],
        'formulaire' => ['Bloc Demander une intervention', 'Pages institutionnelles', ['support_request_*']],
    ]],
    'contact' => ['Contact', '/contact/', 'mail', [
        'introduction' => ['En-tête et introduction', 'Pages institutionnelles', ['contact_page_*']],
        'coordonnees' => ['Coordonnées et horaires', 'Coordonnées', ['business_phone', 'business_email', 'business_address', 'business_hours']],
    ]],
    'panier' => ['Panier', '/panier/', 'basket', [
        'conditions' => ['Livraison et règlement', 'Paramètres commerciaux', ['delivery_notes', 'payment_notes']],
    ]],
    'elements-communs' => ['Éléments communs', null, 'layers', [
        'menu' => ['Menu principal et libellés', 'Navigation', ['menu_*']],
        'mega-menu' => ['Méga-menu Nos univers', 'Navigation', ['mega_*']],
        'contact' => ['Bloc d’invitation à contacter Relais Médical', 'Services et contact', ['contact_*']],
        'pied-de-page' => ['Pied de page et mentions légales', 'Services et contact', ['footer_*']],
        'reseaux' => ['Réseaux sociaux', 'Coordonnées', ['business_linkedin', 'business_facebook']],
    ], ['#partners' => 'Gérer les logos des partenaires']],
    'pages-cms' => ['Pages CMS', null, 'document', [], ['#pages' => 'Ajouter ou modifier une page CMS']],
];
