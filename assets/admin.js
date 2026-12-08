import { mountFieldPickers } from './admin-field-pickers.js';

const sections = {
    overview: ['Tableau de bord', 'Retrouvez vos indicateurs et les raccourcis de votre espace de travail.'],
    products: ['Produits', 'Gérez les fiches, la disponibilité et le coût de base des équipements.', 'Nouvel article'],
    categories: ['Catégories', 'Associez chaque catégorie à son univers.', 'Nouvelle catégorie'],
    universes: ['Univers', 'Organisez les univers présentés dans le catalogue et le menu.', 'Nouvel univers'],
    brands: ['Marques', 'Gérez les fabricants et leur présentation publique.', 'Nouvelle marque'],
    pages: ['Pages CMS', 'Publiez des pages éditoriales avec les composants du site.', 'Nouvelle page'],
    'site-content': ['Contenu des pages', 'Choisissez une page pour retrouver ses blocs dans l’ordre d’affichage.'],
    clients: ['Clients professionnels', 'Gérez les accès et les gestes commerciaux de chaque client.', 'Nouveau client'],
    pending: ['Demandes d’inscription', 'Vérifiez les établissements et validez leurs accès.'],
    orders: ['Commandes', 'Consultez les commandes et suivez leur traitement.'],
    zones: ['Zones commerciales', 'Organisez vos établissements par secteur.', 'Nouvelle zone'],
    quotes: ['Demandes de devis', 'Retrouvez les demandes des clients et suivez leur traitement.'],
    documents: ['Publications', 'Gérez les actualités et les réalisations du site.', 'Nouvelle publication'],
    partners: ['Partenaires', 'Gérez les logos affichés sur l’accueil et la page À propos.', 'Ajouter un partenaire'],
    media: ['Médias et documents', 'Importez les visuels, fiches PDF et vidéos de démonstration.', 'Importer un média'],
    settings: ['Paramètres', 'Gérez les réglages commerciaux, les comptes professionnels et l’identité du site.'],
    admins: ['Administrateurs et accès', 'Attribuez les droits selon le périmètre de chaque administrateur.', 'Nouvel administrateur'],
    activity: ['Journal d’activité', 'Consultez les 500 dernières opérations administratives.'],
};

const availability = { request: 'Sur demande', available: 'Disponible', unavailable: 'Indisponible' };
const escape = (value = '') => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const money = (cents, currency) => new Intl.NumberFormat('fr', { style: 'currency', currency }).format(cents / 100);
const day = (value) => new Intl.DateTimeFormat('fr', { dateStyle: 'medium' }).format(new Date(value));
const dateTime = (value) => new Intl.DateTimeFormat('fr', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const badge = (label, style = '') => `<span class="admin-tag ${style}">${escape(label)}</span>`;
const salesStatusTone = { new: 'pending', confirmed: 'active', preparing: 'progress', shipped: 'progress', fulfilled: 'active', cancelled: 'error', processing: 'progress', offered: 'active', accepted: 'active' };
const choice = (records, key, label = 'name') => Object.fromEntries(records.map((record) => [record[key], record[label]]));
const fileTypes = {
    'application/pdf': ['PDF', 'document'],
    'video/mp4': ['MP4', 'play'],
    'image/jpeg': ['JPEG', 'image'],
    'image/png': ['PNG', 'image'],
    'image/webp': ['WebP', 'image'],
};

function fileSize(bytes) {
    if (bytes == null) return 'Taille indisponible';
    if (bytes < 1000) return `${bytes} o`;
    const unit = bytes < 1_000_000 ? ['Ko', 1000] : ['Mo', 1_000_000];
    return `${new Intl.NumberFormat('fr', { maximumFractionDigits: 1 }).format(bytes / unit[1])} ${unit[0]}`;
}

function articleMediaPanel(kind) {
    const logo = kind === 'logo';
    const images = kind !== 'files';
    return `<section class="admin-field-wide admin-article-media" data-article-media="${kind}">
        <div class="admin-section-heading"><h3>${icon(images ? 'image' : 'document')} ${logo ? 'Logo du partenaire' : images ? 'Galerie d’images' : 'Fichiers de l’article'}</h3></div>
        <div class="admin-article-media-items" data-media-items></div>
        <label class="admin-inline-upload admin-media-drop" data-media-drop>${icon('plus')}
            <span><strong>${logo ? 'Importer un logo' : images ? 'Importer des images' : 'Importer des fichiers'}</strong><small>${images ? 'JPEG, PNG et WebP' : 'Fiches PDF et vidéo MP4'} · déposer ou parcourir</small></span>
            <input type="file" class="visually-hidden" ${logo ? '' : 'multiple'} data-article-upload="${kind}" accept="${images ? 'image/jpeg,image/png,image/webp' : 'application/pdf,video/mp4'}">
        </label>
        <p role="status" class="admin-help" data-media-status></p>
    </section>`;
}

function renderArticleMedia(editor, draft) {
    const imagePanel = editor.querySelector('[data-article-media="images"], [data-article-media="logo"]');
    const images = imagePanel?.querySelector('[data-media-items]');
    if (images) {
        const logo = imagePanel.dataset.articleMedia === 'logo';
        const remove = logo ? 'Retirer le logo' : 'Retirer cette image';
        images.innerHTML = draft.images.map((item, index) => {
            const status = logo ? '' : index === 0 ? badge('Image principale', 'admin-tag--active')
                : `<button class="admin-secondary" type="button" data-media-action="primary" data-media-index="${index}">Utiliser en couverture</button>`;
            return `<article class="admin-file-card admin-image-card" data-image-tile>
                <a href="${escape(item.url || item.path)}" target="_blank" rel="noopener" class="admin-image-tile"><img src="${escape(item.url || item.path)}" alt="${escape(item.label || item.name)}" loading="lazy"></a>
                <div class="admin-file-meta"><strong title="${escape(item.name)}">${escape(item.name)}</strong><small>${escape(fileTypes[item.type]?.[0] ?? 'Image')} · ${fileSize(item.bytes)}</small></div>
                <div class="admin-file-actions">${status}<button type="button" class="admin-icon-button" aria-label="${remove}" title="${remove}" data-media-action="image" data-media-index="${index}">${icon('trash')}</button></div>
            </article>`;
        }).join('') || `<p class="admin-empty">${logo ? 'Aucun logo sélectionné.' : 'Aucune image dans cette galerie.'}</p>`;
        const library = editor.elements.partner_media;
        if (library) {
            const selected = draft.images[0]?.path;
            library.value = [...library.options].some(({ value }) => value === selected) ? selected : '';
        }
    }
    const files = editor.querySelector('[data-article-media="files"] [data-media-items]');
    if (files) {
        files.innerHTML = [...draft.files, ...(draft.video ? [draft.video] : [])].map((item, index) => {
            const [label, glyph] = fileTypes[item.type] ?? ['Fichier', 'document'];
            const pdf = item.type === 'application/pdf';
            return `<article class="admin-file-card admin-attachment" data-file-tile data-file-type="${escape(label)}">
                <span class="admin-file-glyph admin-file-glyph--${pdf ? 'pdf' : 'video'}">${icon(glyph)}</span>
                <div class="admin-file-meta">${pdf ? `<label>Titre du document<input aria-label="Titre du document" data-file-label="${index}" value="${escape(item.label ?? item.name)}" maxlength="140" required></label>` : `<strong title="${escape(item.name)}">${escape(item.name)}</strong>`}
                    <small>${escape(label)} · ${fileSize(item.bytes)} · ${escape(item.name)}</small>
                </div>
                <div class="admin-file-actions"><a class="admin-secondary" href="${escape(item.url || item.path)}" target="_blank" rel="noopener">Ouvrir</a>
                    <button type="button" class="admin-icon-button" title="Retirer ce fichier" aria-label="Retirer ce fichier" data-media-action="${pdf ? 'file' : 'video'}" data-media-index="${index}">${icon('trash')}</button>
                </div>
            </article>`;
        }).join('') || '<p class="admin-empty">Aucun document ni vidéo associé à cet article.</p>';
    }
}

function input(label, name, value = '', options = '') {
    return `<label>${escape(label)}<input name="${name}" value="${escape(value)}" ${options}></label>`;
}

function area(label, name, value = '', hint = '') {
    return `<label class="admin-field-wide">${escape(label)}<textarea name="${name}" rows="4">${escape(value)}</textarea>${hint ? `<small>${escape(hint)}</small>` : ''}</label>`;
}

function richArea(label, name, value, html, format = 'inline', hint = '') {
    const id = `admin-text-${name}`;
    return `<div class="admin-field-wide admin-rich-field" data-rich-format="${format}" data-rich-html="${escape(html)}">
        <label id="${id}-label" for="${id}">${escape(label)}</label>
        <textarea id="${id}" name="${name}" rows="4">${escape(value)}</textarea><div data-rich-host hidden></div>
        ${hint ? `<small id="${id}-help">${escape(hint)}</small>` : ''}</div>`;
}

function select(label, name, values, current) {
    const options = Object.entries(values).map(([value, title]) => `<option value="${escape(value)}" ${String(current) === value ? 'selected' : ''}>${escape(title)}</option>`);
    return `<label>${escape(label)}<select name="${name}">${options.join('')}</select></label>`;
}

function mediaPicker(label, name, value, media = {}, type = 'media', optional = false) {
    const id = `admin-library-${name}`;
    const video = type === 'video';
    const kind = video ? 'video' : 'image';
    const title = video ? 'une vidéo' : 'une image';
    const help = name === 'bed_still_image' ? '<p class="admin-help">Cette image s’affiche lorsque l’animation est désactivée.</p>' : '';
    return `<fieldset class="admin-field-wide admin-media-picker" data-media-picker="${kind}" data-picker-media="${escape(JSON.stringify(media))}">
        <legend>${escape(label)}</legend>
        <input type="hidden" name="${name}" value="${escape(value)}" data-picker-value>
        <div class="admin-picker-main">
            <div class="admin-picker-preview" data-picker-preview></div>
            <div class="admin-picker-info">
                <span data-picker-name></span>${help}
                <div class="admin-picker-actions">
                    <label class="admin-secondary admin-picker-upload">${icon('plus')} Importer ${title}<input type="file" class="visually-hidden" data-picker-upload accept="${video ? 'video/mp4,.mp4' : 'image/jpeg,image/png,image/webp'}"></label>
                    <button type="button" class="admin-secondary" data-picker-library aria-expanded="false" aria-controls="${id}">Médiathèque</button>
                    <button type="button" class="admin-secondary" data-picker-original hidden>Rétablir le média d’origine</button>
                    ${optional ? `<button type="button" class="admin-danger" data-picker-remove hidden>Retirer ${video ? 'la vidéo' : 'l’image'}</button>` : ''}
                </div>
                <p role="status" data-picker-status class="admin-help"></p>
            </div>
        </div>
        <div class="admin-picker-library" id="${id}" data-picker-panel hidden>
            <label>Rechercher dans la médiathèque<input type="search" data-picker-search placeholder="Nom du fichier"></label>
            <div class="admin-picker-results" data-picker-results></div>
        </div>
    </fieldset>`;
}

function destinationPicker(label, name, value, groups, optional) {
    const destinations = Object.entries(groups).map(([group, entries]) => [
        group, Object.entries(entries).map(([path, title]) => [name === 'footer_legal_link' && path.startsWith('#') ? '/' + path : path, title]),
    ]);
    const custom = Boolean(value && !destinations.some(([, entries]) => entries.some(([path]) => path === value)));
    const options = destinations.map(([group, entries]) => `<optgroup label="${escape(group)}">${entries.map(([path, title]) => `<option value="${escape(path)}"${path === value ? ' selected' : ''}>${escape(title)}</option>`).join('')}</optgroup>`).join('');
    return `<div class="admin-destination-picker" data-destination-picker>
        <input type="hidden" name="${name}" value="${escape(value)}" data-destination-value>
        <label>${escape(label)}<select data-destination-select ${optional ? '' : 'required'}>
            <option value=""${optional ? '' : ' disabled'}${value ? '' : ' selected'}>${optional ? 'Aucun lien' : 'Choisir une destination'}</option>
            ${options}<option value="custom"${custom ? ' selected' : ''}>Lien personnalisé</option>
        </select></label>
        <label class="admin-destination-custom" data-destination-custom${custom ? '' : ' hidden'}>Adresse du lien<input data-destination-url type="text" maxlength="250" placeholder="https://…" value="${custom ? escape(value) : ''}"${custom ? ' required' : ' disabled'}></label>
    </div>`;
}

function checkbox(label, name, checked) {
    return `<label class="admin-checkbox"><input type="checkbox" role="switch" name="${name}" ${checked ? 'checked' : ''}>${escape(label)}</label>`;
}

function registrationDetails(record) {
    if (!record.id) return '';
    const { address, city, postal_code, legal_form, registration_number, registration_court, company_status, tax_id, activity, phone } = record.details ?? {};
    const rows = [
        ['ICE', record.ice, 'document'],
        ['Adresse légale', [address, [postal_code, city].filter(Boolean).join(' ')].filter(Boolean).join(', '), 'pin'],
        ['Forme juridique', legal_form, 'building'],
        ['Registre du commerce', registration_number, 'document'],
        ['Tribunal d’immatriculation', registration_court, 'building'],
        ['Identifiant fiscal', tax_id, 'document'],
        ['Téléphone de l’établissement', phone, 'phone'],
        ['Date de la demande', record.submitted_at ? day(record.submitted_at * 1000) : '', 'scroll'],
        ['Activité principale', activity, 'layers', true],
    ];
    return `<section class="admin-establishment admin-field-wide">
        <div class="admin-establishment-image">${clientImage(record)}</div>
        <div><div class="admin-section-heading"><h3>${icon('building')} Fiche de l’établissement</h3>${company_status ? badge(company_status) : ''}</div>
        <dl>${rows.map(([label, value, glyph, wide]) => `<div class="${wide ? 'admin-field-wide' : label === 'ICE' ? 'admin-legal-ice' : ''}">${icon(glyph)}<div><dt>${escape(label)}</dt><dd>${escape(value || '—')}</dd></div></div>`).join('')}</dl>
        ${record.pending ? '<a class="admin-secondary" href="https://r-entreprise.tax.gov.ma/rechercheentreprise/" target="_blank" rel="noopener noreferrer">Vérifier sur SIMPL (DGI)</a>' : ''}
        </div></section>`;
}

function clientImage(record) {
    return record.image ? `<img src="/admin/images-clients/${escape(record.image)}" alt="Image de l’établissement">` : icon('building');
}

function editorSection(title, glyph) {
    return `<h3 class="admin-field-wide admin-editor-section">${icon(glyph)} ${escape(title)}</h3>`;
}

function contactDetails(record) {
    const contact = record.contact ?? {};
    const address = (prefix = '') => ['address', 'postal', 'city', 'country'].map((name) => contact[prefix + name]).filter(Boolean).join(', ');
    return input('Téléphone du contact', 'contact_phone', contact.phone || '—', 'readonly')
        + input('Adresse principale', 'contact_address', address() || '—', 'readonly')
        + input('Adresse de livraison', 'contact_shipping', address('shipping_') || '—', 'readonly');
}

function productPriceFields(record, currency) {
    return input(`Coût de base HT (${currency})`, 'cost', record.cost_cents == null ? '' : record.cost_cents / 100, 'type="number" min="0" max="10000000" step="0.01"')
        + input('Remise (%)', 'discount', (record.discount_bps ?? 0) / 100, 'type="number" min="0" max="100" step="0.01" aria-describedby="product-discount-help"')
        + checkbox('Prix provisoire réservé à l’administration', 'provisional_price', record.provisional_price ?? (record.cost_cents == null))
        + '<p class="admin-field-wide admin-help" id="product-discount-help">La remise produit s’applique sur le prix HT après le geste commercial du client. Saisissez 0 pour la retirer.</p>';
}

function salesCard(title, glyph, body) {
    return `<section class="admin-card admin-sales-card">
        <h3>${icon(glyph)} ${escape(title)}</h3>
        ${body}
    </section>`;
}

function salesTime(value) {
    const date = new Date(value);
    return `<time datetime="${date.toISOString()}">${escape(dateTime(date))}</time>`;
}

function salesArticles(title, lines, currency, priced) {
    const items = lines.map((item) => `<li class="admin-sales-item">
        <div><strong>${escape(item.name)}</strong>${item.sku ? `<small>Réf. ${escape(item.sku)}</small>` : ''}</div>
        <dl class="admin-sales-item-values">
            <div><dt>Qté</dt><dd>${escape(item.quantity)}</dd></div>
            ${priced && item.unit != null ? `<div><dt>Unitaire HT</dt><dd>${escape(money(item.unit, currency))}</dd></div>
                <div><dt>Total HT</dt><dd>${escape(money(item.unit * item.quantity, currency))}</dd></div>` : ''}
        </dl>
    </li>`).join('');
    return salesCard(title, 'box', items ? `<ul class="admin-sales-items">${items}</ul>` : '<p class="admin-help">Aucun article enregistré.</p>');
}

function salesClient(record) {
    return `<div class="admin-sales-contact">
        <strong>${escape(record.company || record.name)}</strong>
        ${record.company && record.name ? `<p>${escape(record.name)}</p>` : ''}
        ${record.email ? `<a href="mailto:${escape(record.email)}">${escape(record.email)}</a>` : ''}
    </div>`;
}

function salesTotals({ total, tax, tax_rate, currency }) {
    const rate = tax_rate == null ? '' : ` ${escape((tax_rate / 100).toLocaleString('fr'))} %`;
    return `<dl class="admin-sales-totals">
        <div><dt>Total HT</dt><dd>${escape(money(total, currency))}</dd></div>
        <div><dt>TVA${rate}</dt><dd>${escape(money(tax, currency))}</dd></div>
        <div class="admin-sales-grand-total"><dt>Total TTC</dt><dd>${escape(money(total + tax, currency))}</dd></div>
    </dl>`;
}

function orderFields(record, editable) {
    const stepIcons = { new: 'inbox', confirmed: 'check', preparing: 'box', shipped: 'truck', fulfilled: 'check-circle', cancelled: 'close' };
    const timeline = record.timeline.map((step) => `<li data-state="${escape(step.state)}"${step.state === 'current' ? ' aria-current="step"' : ''}>
        <span class="admin-sales-step-icon">${icon(step.state === 'done' ? 'check' : stepIcons[step.status])}</span>
        <div><strong>${escape(step.label)}</strong>${step.at ? salesTime(step.at * 1000) : ''}</div>
    </li>`).join('');
    const contact = record.contact ?? {};
    const locality = [contact.shipping_postal, contact.shipping_city].filter(Boolean).join(' ');
    const address = [contact.shipping_address, locality, contact.shipping_country].filter(Boolean).map(escape).join('<br>');
    const delivery = salesCard('Client et livraison', 'pin', `<div class="admin-sales-delivery">
        <div><h4>Client</h4>${salesClient(record)}</div>
        <div><h4>Adresse de livraison</h4><div class="admin-sales-contact">
            <p>${address || 'Adresse non renseignée.'}</p>
            ${contact.phone ? `<p>${icon('phone')} ${escape(contact.phone)}</p>` : ''}
        </div></div>
    </div>`);
    return `<div class="admin-field-wide admin-sales-sheet">
        <section class="admin-card admin-sales-card admin-sales-progress">
            <div class="admin-sales-progress-heading">
                <div>
                    <h3>${icon('truck')} Suivi de la commande</h3>
                    ${record.quote_id ? `<p class="admin-sales-origin">Issue du devis n°${escape(record.quote_id)}</p>` : ''}
                </div>
                ${editable ? select('Nouveau statut', 'status', { '': 'Choisir une étape…', ...record.next_statuses }, '') : ''}
            </div>
            <ol class="admin-sales-timeline" aria-label="Étapes de livraison">${timeline}</ol>
        </section>
        <div class="admin-sales-columns">
            <div class="admin-sales-stack">
                ${salesArticles('Articles commandés', record.lines, record.currency, true)}
                ${delivery}
            </div>
            ${salesCard('Récapitulatif', 'document', salesTotals(record))}
        </div>
    </div>`;
}

function quoteFields(record, editable) {
    const offer = record.offer;
    const fields = record.lines.map((item, index) => {
        const unit = offer?.lines[index]?.unit ?? item.unit;
        return input(`${item.quantity} × ${item.name} · Prix unitaire HT (${record.currency})`, 'offer_unit', unit == null ? '' : unit / 100,
            'type="number" min="0" max="110000000" step="0.01" required');
    }).join('');
    const action = editable ? salesCard('Traiter le devis', 'edit', `
        ${select('Action sur la demande', 'status', record.next_statuses, record.next_statuses.offered ? 'offered' : '')}
        <fieldset class="admin-offer-fields" data-offer-fields>
            <legend>Préparer l’offre</legend>
            <p class="admin-help">Saisissez les prix unitaires hors taxes. La TVA en vigueur sera enregistrée avec l’offre.</p>
            <div class="admin-offer-prices">${fields}</div>
            <label>Message au client<textarea name="offer_message" rows="4" maxlength="3000">${escape(offer?.message ?? '')}</textarea></label>
        </fieldset>`) : '';
    const lastOffer = offer ? salesCard('Dernière offre envoyée', 'document', `
        <p class="admin-help">${salesTime(offer.issued_at * 1000)}</p>
        ${salesTotals(offer)}
        ${offer.message ? `<p class="admin-sales-note">${escape(offer.message)}</p>` : ''}
        ${record.order_id ? `<p class="admin-sales-origin">Commande n°${escape(record.order_id)}</p>` : ''}`) : '';
    return `<div class="admin-field-wide admin-sales-sheet admin-sales-columns">
        <div class="admin-sales-stack">
            ${salesArticles('Articles du devis', offer?.lines ?? record.lines, offer?.currency ?? record.currency, Boolean(offer))}
            ${record.message ? salesCard('Message du client', 'message', `<p class="admin-sales-note">${escape(record.message)}</p>`) : ''}
            ${action}
        </div>
        <div class="admin-sales-stack">
            ${salesCard('Client', 'building', salesClient(record))}
            ${lastOffer}
        </div>
    </div>`;
}

function editorFields(resource, record, data) {
    if (resource === 'partners') {
        const position = record.position ?? Math.min(9999, (data.items.at(-1)?.position ?? 0) + 10);
        return input('Nom du partenaire', 'name', record.name, 'required maxlength="140"')
            + input('Position d’affichage', 'position', position, 'type="number" min="0" max="9999" required aria-describedby="partner-position-help"')
            + '<p class="admin-field-wide admin-help" id="partner-position-help">La position la plus basse s’affiche en premier.</p>'
            + (data.logos.length ? select('Choisir un logo dans la médiathèque', 'partner_media', { '': 'Sélectionner une image', ...choice(data.logos, 'path') }, '') : '')
            + articleMediaPanel('logo');
    }
    if (resource === 'clients') {
        const passwordRule = record.id ? '' : 'required';
        const details = record.details ?? {};
        const registryFields = record.pending
            ? input('Identifiant fiscal', 'tax_id', details.tax_id, 'maxlength="60"')
                + input('Registre du commerce', 'registration_number', details.registration_number, 'maxlength="100"')
                + input('Adresse', 'address', details.address, 'maxlength="250"')
                + input('Activité', 'activity', details.activity, 'maxlength="250"')
            : '';
        return registrationDetails(record)
            + editorSection('Paramètres du compte', 'account')
            + input(record.pending ? 'Raison sociale' : 'Établissement', 'company', record.company, 'required maxlength="150"')
            + registryFields
            + input('Nom du contact', 'name', record.name, 'required maxlength="150"')
            + input('E-mail professionnel', 'email', record.email, `type="email" required maxlength="254" ${record.id ? 'readonly' : ''}`)
            + input('Geste commercial sur le prix HT (%)', 'margin', (record.margin ?? 0) / 100, 'type="number" min="0" max="100" step="0.01" required')
            + (record.id ? '' : input('Mot de passe initial', 'password', '', `type="password" autocomplete="new-password" minlength="12" maxlength="72" ${passwordRule}`))
            + (record.pending ? '' : checkbox('Accès autorisé', 'enabled', record.enabled ?? true))
            + '<p class="admin-field-wide admin-help admin-info">Ce taux est déduit du prix catalogue HT. Par exemple, un geste de 10 % ramène 100 MAD HT à 90 MAD HT.</p>'
            + (record.id ? editorSection('Coordonnées et zone commerciale', 'pin') + contactDetails(record) + input('Zone commerciale', 'zone_display', record.zone || 'Sans zone', 'readonly') : '');
    }
    if (resource === 'zones') {
        return editorSection('Informations de la zone', 'pin')
            + input('Nom de la zone', 'name', record.name, 'required maxlength="100"')
            + input('Code unique', 'code', record.code, 'required maxlength="24"')
            + select('Ville repère sur la carte', 'map_city', { '': 'Non renseignée', ...Object.fromEntries(Object.entries(data.map_cities).map(([key, [name]]) => [key, name])) }, record.map_city ?? '')
            + input('Couleur', 'colour', record.colour ?? '#146b77', 'type="color"')
            + checkbox('Zone active', 'active', record.active ?? true)
            + area('Description', 'description', record.description);
    }
    if (resource === 'categories' || resource === 'universes') {
        const universe = resource === 'universes';
        return editorSection('Informations et arborescence', 'layers')
            + input('Nom', 'name', record.name, 'required maxlength="250"')
            + (record.path ? input('Adresse publique', 'public_path', record.path, 'readonly') : input('Identifiant d’URL', 'slug'))
            + (universe ? '' : select('Univers', 'parent', { '': 'Choisir un univers', ...choice(data.universes, 'path'), ...Object.fromEntries(data.legacy_parents.filter(({path}) => path === record.parent && !data.universes.some((item) => item.path === path)).map(({path, name}) => [path, `${name} (ancienne catégorie parente)`])) }, record.parent ?? '').replace('<select ', '<select required '))
            + input('Position', 'position', record.position ?? 0, 'type="number" min="0" max="9999"')
            + checkbox('Visible dans le catalogue', 'published', record.published ?? true)
            + mediaPicker(universe ? 'Image de l’univers' : 'Visuel de la catégorie', 'image', record.image?.src ?? '', { current: record.media?.images?.[0] }, 'media', true)
            + richArea('Description', 'description', record.description, record.description_html, 'block');
    }
    if (resource === 'admins') {
        return editorSection('Identité et permissions', 'shield')
            + input('Nom', 'name', record.name, 'required maxlength="150"')
            + input('E-mail', 'email', record.email, `type="email" required maxlength="254" ${record.id ? 'readonly' : ''}`)
            + input(record.id ? 'Nouveau mot de passe (facultatif)' : 'Mot de passe initial', 'password', '', `type="password" autocomplete="new-password" minlength="12" maxlength="72" ${record.id ? '' : 'required'}`)
            + (record.id === data.current ? input('Profil d’accès', 'profile_display', data.profiles[record.access_profile], 'readonly')
                : select('Profil d’accès', 'access_profile', data.profiles, record.access_profile ?? 'full'))
            + (record.id && record.id !== data.current ? checkbox('Accès administrateur actif', 'enabled', record.enabled) : '');
    }
    if (resource === 'media') {
        return record.path
            ? input('Nom du fichier', 'name', record.name, 'required maxlength="180"') + input('Adresse du média', 'media_path', record.path, 'readonly')
            : '<label class="admin-field-wide admin-inline-upload">Sélectionner un média<input type="file" name="file" required accept="image/jpeg,image/png,image/webp,application/pdf,video/mp4"></label>';
    }

    const existing = Boolean(record.path);
    const product = resource === 'products';
    let fields = input('Titre', 'name', record.name, 'required maxlength="250"')
        + (existing ? input('Adresse publique', 'public_path', record.path, 'readonly') : input('Identifiant d’URL (facultatif)', 'slug'))
        + checkbox('Publié sur le site', 'published', record.published ?? true)
        + richArea('Résumé', 'excerpt', record.excerpt, record.excerpt_html, 'inline', record.kind === 'project' ? 'Ce résumé remplace le paragraphe standard sur cette fiche.' : '');
    if (product) {
        fields += input('Référence', 'sku', record.sku, 'maxlength="100"')
            + select('Marque', 'brand', { '': 'Aucune', ...choice(data.brands, 'path') }, record.brand || '')
            + select('Disponibilité', 'availability', availability, record.availability ?? 'request')
            + productPriceFields(record, data.currency)
            + checkbox('Afficher dans les listes du catalogue', 'listed', record.listed ?? true)
            + `<fieldset class="admin-field-wide admin-categories"><legend>Catégories</legend>${data.categories.map((category) => checkbox(category.name, 'categories', record.categories?.includes(category.path)).replace('name="categories"', `name="categories" value="${escape(category.path)}"`)).join('')}</fieldset>`;
    } else if (resource === 'documents') {
        fields += select('Type de publication', 'kind', { news: 'Actualité', project: 'Réalisation' }, record.kind ?? 'news')
            + input('Date', 'date', record.date || new Date().toISOString().slice(0, 10), 'type="date" required');
    }
    fields += richArea('Description', 'description', record.description, record.description_html, 'block');
    if (product) {
        fields += richArea('Caractéristiques techniques', 'features', record.features, record.features_html, 'block')
            + area('Points clés', 'highlights_text', (record.highlights ?? []).join('\n'), 'Jusqu’à quatre points clés, un par ligne.');
    }
    return fields + articleMediaPanel('images') + (product ? articleMediaPanel('files') : '');
}

const tableLabels = {
    products: ['Article', 'Référence', 'Coût HT', 'Disponibilité'],
    categories: ['Catégorie', 'Univers', 'Position', 'Visibilité'],
    universes: ['Univers', 'Position', 'Visibilité'],
    clients: ['Entreprise', 'Contact', 'Adresse e-mail', 'ICE', 'Zone commerciale', 'Geste commercial', 'Statut du compte'],
    documents: ['Publication', 'Type', 'Statut'],
    pages: ['Page', 'Statut'],
    brands: ['Marque', 'Statut'],
    quotes: ['Demande et client', 'Reçue le', 'Articles', 'Offre HT', 'État'],
    orders: ['Commande et client', 'Reçue le', 'Articles', 'Total HT', 'État'],
    zones: ['Zone', 'Code', 'Clients', 'Statut'],
    admins: ['Administrateur', 'Profil d’accès', 'Statut'],
    activity: ['Opération', 'Ressource', 'Cible', 'Administrateur', 'Date'],
};

function salesLineSummary(record, resource) {
    const lines = record.offer?.lines ?? record.lines ?? [];
    if (!lines.length) return 'Aucun article';
    const first = lines[0];
    const remaining = lines.length - 1;
    return `<strong>${escape(first.quantity)} × ${escape(first.name)}</strong>${remaining ? `<small>+ ${remaining} autre${remaining > 1 ? 's' : ''} article${remaining > 1 ? 's' : ''}</small>` : ''}`;
}

function salesStatusCell(resource, record) {
    const next = Object.entries(record.next_statuses ?? {}).filter(([status]) => resource !== 'quotes' || status !== 'offered');
    const choices = next.length ? `<select data-sale-status data-sale-id="${record.id}" aria-label="Changer le statut de ${resource === 'orders' ? 'la commande' : 'la demande'} n°${record.id}">
        <option value="">Changer…</option>${next.map(([status, label]) => `<option value="${escape(status)}">${escape(label)}</option>`).join('')}</select>` : '';
    const updated = resource === 'quotes' ? record.status_at : record.timeline?.find((step) => step.status === record.status)?.at;
    return `<div class="admin-sales-status-cell">${badge(record.status_label, salesStatusTone[record.status] ? `admin-tag--${salesStatusTone[record.status]}` : '')}
        ${updated ? salesTime(updated * 1000) : ''}${choices}</div>`;
}

function salesRowActions(resource, record, index) {
    const documentLabel = resource === 'orders' ? 'Télécharger le bon de commande PDF' : 'Télécharger le devis PDF';
    const manage = resource === 'orders' ? 'Consulter le suivi' : record.status === 'accepted' ? 'Consulter le devis' : 'Gérer le devis';
    return `<a class="admin-icon-button" href="/admin/export/${resource}/${record.id}.pdf" data-tooltip="${escape(documentLabel)}" aria-label="${escape(documentLabel)}">${icon('document')}</a>
        <button type="button" class="admin-icon-button" data-edit="${index}" data-mode="edit" data-tooltip="${escape(manage)}" aria-label="${escape(manage)}">${icon(resource === 'orders' ? 'eye' : 'edit')}</button>`;
}

function rowColumns(resource, record, data, card = false) {
    const path = card ? '' : `<small>${escape(record.path)}</small>`;
    switch (resource) {
        case 'clients':
            return [
                `<div class="admin-client-cell"><strong>${escape(record.company)}</strong>${record.recent ? ' <span class="admin-tag admin-tag--new"><span aria-hidden="true">✦ NEW</span><span class="visually-hidden">Nouveau compte</span></span>' : ''}</div>`,
                escape(record.name || '—'),
                record.email ? `<a class="admin-client-email" href="mailto:${escape(record.email)}">${escape(record.email)}</a>` : '—',
                record.ice ? `<span class="admin-client-ice" dir="ltr">${escape(record.ice)}</span>` : '—',
                escape(record.zone || 'Sans zone'),
                `<span class="admin-client-rate">${escape((record.margin / 100).toLocaleString('fr'))}&nbsp;%</span>`,
                record.archived_at ? badge('Archivé') : record.pending ? badge('En attente', 'admin-tag--pending') : record.enabled ? badge('Actif', 'admin-tag--active') : badge('Suspendu'),
            ];
        case 'products':
            return [
                `<strong>${escape(record.name)}</strong>${path}`,
                escape(record.sku || '—'),
                record.cost_cents == null ? 'Sur devis' : escape(money(record.cost_cents, data.currency)) + (record.provisional_price ? badge('Provisoire', 'admin-tag--pending') : ''),
                badge(record.published === false ? 'Brouillon' : availability[record.availability ?? 'request']),
            ];
        case 'categories':
            return [`<strong>${escape(record.name)}</strong>${path}`, escape(data.universes.find((item) => item.path === record.parent)?.name ?? (record.parent ? 'Ancienne catégorie parente' : 'À affecter')), record.position ?? 0, badge(record.published === false ? 'Masquée' : 'Visible')];
        case 'universes':
            return [`<strong>${escape(record.name)}</strong>${path}`, record.position ?? 0, badge(record.published === false ? 'Masquée' : 'Visible')];
        case 'zones':
            return [`<strong>${escape(record.name)}</strong><small>${escape(data.map_cities[record.map_city]?.[0] ?? record.description)}</small>`, escape(record.code), record.clients, badge(record.active ? 'Active' : 'Inactive')];
        case 'documents':
            return [
                `<strong>${escape(record.name)}</strong>${path}`,
                record.kind === 'project' ? 'Réalisation' : 'Actualité',
                badge(record.published === false ? 'Brouillon' : 'Publié'),
            ];
        case 'activity':
            return [escape(({ save: 'Enregistrement', delete: 'Suppression', archive: 'Archivage', restore: 'Restauration', upload: 'Import', price: 'Modification de prix', access: 'Modification d’accès', password: 'Réinitialisation du mot de passe', zone: 'Affectation de zone', image: 'Modification d’image' })[record.operation] ?? record.operation), escape(sections[record.resource]?.[0] ?? record.resource), escape(record.subject), escape(record.name), escape(dateTime(record.created_at * 1000))];
        case 'admins':
            return [`<strong>${escape(record.name)}</strong><small>${escape(record.email)}</small>`, escape(data.profiles[record.access_profile]), badge(record.enabled ? 'Actif' : 'Suspendu')];
        case 'pages':
        case 'brands':
            return [`<strong>${escape(record.name)}</strong>${path}`, badge(record.published === false ? 'Brouillon' : 'Publié')];
        case 'orders':
        case 'quotes':
            {
                const isOrder = resource === 'orders';
                const created = isOrder ? record.created_at * 1000 : record.created;
                const amount = isOrder || record.offer ? money(record.offer?.total ?? record.total, record.currency) : 'À chiffrer';
            return [
                    `<strong>${isOrder ? 'Commande' : 'Demande'} n°${record.id}</strong><small>${escape(record.company)} · ${escape(record.name || record.email)}</small>`,
                    salesTime(created),
                    salesLineSummary(record, resource),
                    `<strong class="admin-sales-list-amount">${escape(amount)}</strong><small>${isOrder || record.offer ? 'HT' : 'En attente de chiffrage'}</small>`,
                    salesStatusCell(resource, record),
            ];
            }
    }
}

function recordActions(resource, record) {
    if (resource === 'activity') return [];
    if (resource === 'clients') {
        const consult = ['view', 'Consulter', 'eye'];
        if (record.archived_at) return [['restore', 'Restaurer', 'archive'], consult];
        return [['edit', record.pending ? 'Examiner et valider' : 'Modifier la fiche', 'edit'], consult,
            ...(record.pending ? [] : [['access', record.enabled ? 'Suspendre l’accès' : 'Activer l’accès', 'shield']]),
            ['password', 'Réinitialiser le mot de passe', 'lock'], ['zone', 'Affecter une zone', 'pin'],
            ['history', 'Historique des commandes', 'basket'], ['photo', 'Image de l’établissement', 'image'], ['archive', 'Archiver', 'archive'],
        ];
    }
    if (resource === 'orders') return [['edit', 'Voir le suivi', 'eye']];
    if (resource === 'quotes') return [['edit', record.status === 'accepted' ? 'Consulter le devis' : 'Gérer le devis', 'document']];
    return [['edit', 'Modifier', 'edit'], ...(resource === 'products' ? [['price', 'Modifier le prix', 'sliders']] : [])];
}

function actionButton([mode, label, glyph], index, text = false) {
    return `<button type="button" class="${text ? 'admin-secondary' : 'admin-icon-button'}" data-edit="${index}" data-mode="${mode}" aria-label="${escape(label)}"${text ? '' : ` data-tooltip="${escape(label)}"`}>${icon(glyph)}${text ? ` ${escape(label)}` : ''}</button>`;
}

function clientTableActions(record, index) {
    const [primary, ...actions] = recordActions('clients', record);
    const password = actions.find(([mode]) => mode === 'password');
    const menu = actions.filter(([mode]) => mode !== 'password');
    const menuId = `admin-client-actions-${index}`;
    return `${actionButton(primary, index)}${password ? actionButton(password, index) : ''}
        <button type="button" class="admin-icon-button" popovertarget="${menuId}" aria-label="Autres actions" data-tooltip="Autres actions">${icon('more')}</button>
        <div popover id="${menuId}" class="admin-action-menu" role="group" aria-label="Actions pour ${escape(record.company)}">
            ${menu.map((action) => actionButton(action, index, true)).join('')}
        </div>`;
}

function positionActionPanel(panel, button, above = false) {
    const anchor = button.getBoundingClientRect();
    const { width, height } = panel.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    const edge = 8;
    const below = anchor.bottom + edge;
    const top = anchor.top - height - edge;
    const y = above ? (top >= edge ? top : below) : (below + height <= clientHeight - edge ? below : top);
    const x = above ? anchor.left + (anchor.width - width) / 2 : anchor.right - width;
    panel.style.top = `${Math.max(edge, Math.min(y, clientHeight - height - edge))}px`;
    panel.style.left = `${Math.max(edge, Math.min(x, clientWidth - width - edge))}px`;
}

function recordCards(resource, data, labels) {
    const visual = { products: 'box', documents: 'document', brands: 'building' }[resource];
    const saleIcon = { orders: 'basket', quotes: 'document' }[resource];
    const client = resource === 'clients';
    const brands = new Map((data.brands ?? []).map((brand) => [brand.path, brand]));
    return `<div class="admin-grid admin-record-grid${client ? ' admin-client-cards' : ''}">${data.items.map((record, index) => {
        const [title, ...columns] = rowColumns(resource, record, data, true);
        const [main, ...secondary] = recordActions(resource, record);
        const image = record.media?.images?.[0];
        const brand = resource === 'products' ? brands.get(record.brand) : null;
        const brandLogo = brand?.logo ? `<span class="product-brand-logo" data-product-brand>
            <img src="${escape(brand.logo)}" alt="${escape(brand.name)}" loading="lazy" decoding="async">
            <span class="product-brand-tooltip" aria-hidden="true">${escape(brand.name)}</span>
        </span>` : '';
        const cover = visual ? `<div class="admin-record-cover">${image ? `<img src="${escape(image.url || image.path)}" alt="" loading="lazy">` : icon(visual)}</div>` : '';
        const more = secondary.length > 1
            ? `<details class="admin-record-more"><summary>Autres actions</summary><div>${secondary.map((action) => actionButton(action, index, true)).join('')}</div></details>`
            : secondary.map((action) => actionButton(action, index)).join('');
        const saleHeader = saleIcon ? `<div class="admin-record-sale-heading"><span class="admin-page-icon">${icon(saleIcon)}</span>${columns.pop()}</div>` : '';
        const clientStatus = client ? columns.pop() : '';
        return `<article class="admin-card admin-record-card" data-record-card${client ? ' data-client-record' : ''}>
            ${saleHeader}
            ${cover}${brandLogo}<div class="admin-record-title">${title}${clientStatus}</div>
            <dl class="admin-record-facts">${columns.map((column, columnIndex) => `<div><dt>${labels[columnIndex + 1]}</dt><dd>${column}</dd></div>`).join('')}</dl>
            ${main ? `<div class="admin-record-actions">${actionButton(main, index, true)}${more}</div>` : ''}
        </article>`;
    }).join('')}</div>`;
}

function settingsFields(fields, data) {
    const entries = Object.entries(fields);
    const isMedia = ([, [, , type]]) => ['media', 'video'].includes(type);
    return [...entries.filter((entry) => !isMedia(entry)), ...entries.filter(isMedia)].map(([key, [label, , type]]) => {
        const value = data.values[key];
        if (type === 'switch') return checkbox(label, key, value === '1').replace('role="switch"', 'role="switch" data-setting-switch');
        if (type === 'textarea') return area(label, key, value);
        if (type === 'richtext' || type === 'richtext_optional') return richArea(label, key, value, data.values[key + '_html']);
        if (type === 'currency') return select(label, key, data.currencies, value);
        if (type === 'color') return input(label, key, value, 'type="color"');
        if (type === 'tax') return input(label, key, value, 'type="number" min="0" max="100" step="0.01" required');
        if (['media', 'video'].includes(type)) return mediaPicker(label, key, value, data.media_fields?.[key], type, type === 'video');
        if (['business_linkedin', 'business_facebook'].includes(key)) return input(label, key, value, 'type="url" placeholder="https://…"');
        if (type === 'link' || type === 'optional_link') return destinationPicker(label, key, value, data.destinations ?? {}, type === 'optional_link');
        if (type === 'optional') return input(label, key, value);
        return input(label, key, value, type === 'email' ? 'type="email" required' : 'required');
    }).join('');
}

function pageTiles(pages) {
    return `<div class="admin-grid admin-page-grid">${Object.entries(pages).map(([key, page]) => {
        const count = Object.keys(page.blocks).length;
        return `<a class="admin-card admin-page-tile" href="#site-content/${escape(key)}">
            <span class="admin-page-icon">${icon(page.icon)}</span>
            <div><h2>${escape(page.title)}</h2><p>${count ? `${count} ${count === 1 ? 'bloc' : 'blocs'}` : 'Éditeur de pages'}</p></div>
        </a>`;
    }).join('')}</div>`;
}

function pageBlocks(page) {
    const blocks = Object.entries(page.blocks).map(([key, block]) => {
        const count = Object.keys(block.fields).length;
        return `<article class="admin-card admin-setting-card"><div><h2>${escape(block.title)}</h2><p>${count} ${count === 1 ? 'champ' : 'champs'}</p></div><button class="admin-secondary" type="button" data-content-block="${escape(key)}" aria-label="Modifier ${escape(block.title)}">Modifier</button></article>`;
    }).join('');
    const links = Object.entries(page.links).map(([href, label]) => `<a class="admin-secondary" href="${escape(href)}">${escape(label)}</a>`).join('');
    return `<div class="admin-page-actions"><a class="admin-secondary" href="#site-content">Toutes les pages</a>${page.path ? `<a class="admin-secondary" href="${escape(page.path)}" target="_blank" rel="noopener">Voir la page</a>` : ''}</div>
        ${blocks ? `<div class="admin-grid admin-settings">${blocks}</div>` : ''}
        ${links ? `<div class="admin-page-actions admin-page-links">${links}</div>` : ''}`;
}

const statsMetrics = { revenue: 'Chiffre d’affaires HT', orders: 'Commandes', quantity: 'Quantités vendues' };

function statsDates(form) {
    const custom = form.elements.period.value === 'custom';
    form.querySelector('[data-stats-dates]').hidden = !custom;
    for (const field of [form.elements.from, form.elements.to]) {
        field.disabled = !custom;
        field.required = custom;
    }
}

function statsFilterForm(data, filters) {
    const value = (key) => filters.get(key) ?? '';
    return `<form class="admin-stat-filters" data-stats-form>
        ${select('Période', 'period', { '': 'Toutes les dates', today: 'Aujourd’hui', week: 'Cette semaine', month: 'Ce mois', last30: '30 derniers jours', year: 'Cette année', last12: '12 derniers mois', custom: 'Période personnalisée' }, value('period'))}
        <details class="admin-stat-extra">
            <summary class="admin-secondary">${icon('sliders')} Filtres</summary>
            <div class="admin-card admin-stat-filter-grid">
                ${select('Client', 'client', { '': 'Tous les clients', ...choice(data.accounts, 'id', 'name') }, value('client'))}
                ${select('Zone', 'zone', { '': 'Toutes les zones', 0: 'Sans zone', ...choice(data.zones, 'id') }, value('zone'))}
                ${select('Catégorie', 'category', { '': 'Toutes les catégories', ...choice(data.categories, 'path') }, value('category'))}
                ${select('Produit', 'product', { '': 'Tous les produits', ...choice(data.products, 'path') }, value('product'))}
                <button class="admin-secondary" type="reset">Réinitialiser</button>
            </div>
        </details>
        <button class="admin-secondary" type="submit" data-stats-refresh>Actualiser</button>
        <div class="admin-card admin-stat-dates" data-stats-dates hidden>${input('Du', 'from', value('from'), 'type="date" disabled')}${input('Au', 'to', value('to'), 'type="date" disabled')}</div>
        <p class="admin-stats-status" data-stats-status role="status"></p>
    </form>`;
}

function statsPoints(rows, range, grain) {
    const monthly = grain === 'month';
    const date = (label) => new Date((monthly ? label.slice(0, 7) + '-01' : label) + 'T12:00:00Z');
    const last = date(range.to ?? rows.at(-1)?.label ?? range.today);
    let first = new Date(last);
    if (monthly) first.setUTCMonth(first.getUTCMonth() - 11);
    else first.setUTCDate(first.getUTCDate() - 30);
    if (range.from && date(range.from) > first) first = date(range.from);

    const key = (label) => label.slice(0, monthly ? 7 : 10);
    const format = new Intl.DateTimeFormat('fr', { timeZone: 'UTC', month: 'short', ...(monthly ? { year: '2-digit' } : { day: 'numeric' }) });
    const rangeFormat = new Intl.DateTimeFormat('fr', { timeZone: 'UTC', month: 'short', year: 'numeric', ...(monthly ? {} : { day: 'numeric' }) });
    const periods = new Map();
    for (const point = new Date(first); point <= last;) {
        periods.set(key(point.toISOString()), { label: format.format(point), revenue: 0, orders: 0, quantity: 0 });
        if (monthly) point.setUTCMonth(point.getUTCMonth() + 1);
        else point.setUTCDate(point.getUTCDate() + 1);
    }
    for (const row of rows) {
        const point = periods.get(key(row.label));
        if (!point) continue;
        for (const metric of Object.keys(statsMetrics)) point[metric] += row[metric] ?? 0;
    }
    return { points: [...periods.values()], caption: rangeFormat.formatRange(first, last) };
}

const categoryColors = ['--admin-accent', '--admin-chart-blue', '--admin-chart-violet', '--admin-chart-ochre', '--admin-chart-gray'];

function statsCategories(report) {
    const categories = report?.categories.filter(({ revenue }) => revenue > 0) ?? [];
    if (categories.length <= categoryColors.length) return categories;
    return [...categories.slice(0, 4), {
        label: 'Autres catégories',
        revenue: categories.slice(4).reduce((sum, item) => sum + item.revenue, 0),
    }];
}

function statsTrend(points, metric) {
    if (!metric) return '';
    const values = points.slice(-14).map((point) => metric === 'average' ? (point.orders ? point.revenue / point.orders : 0) : point[metric]);
    const max = Math.max(...values, 0);
    return max > 0 ? `<div class="admin-stat-trend" aria-hidden="true">${values.map((value) => `<i style="--height:${100 * value / max}%"></i>`).join('')}</div>` : '';
}

function statsAmount(cents, currency) {
    const parts = new Intl.NumberFormat('fr', { style: 'currency', currency }).formatToParts(cents / 100);
    const unit = parts.find(({ type }) => type === 'currency').value;
    const value = parts.filter(({ type }) => type !== 'currency').map((part) => part.value).join('').trim();
    return { value, unit };
}

function statsTimeCard(series, currency, grain) {
    const title = grain === 'day' ? 'Ventes par jour' : 'Ventes par mois';
    return `<section class="admin-card admin-dashboard-evolution admin-dashboard-${grain}" data-chart-card>
        <div class="admin-chart-heading">
            <div><h3>${title}</h3><p>${escape(series.caption)}</p></div>
            ${select('Indicateur', 'indicator', statsMetrics, 'revenue')}
        </div>
        ${series.points.some(({ orders }) => orders > 0) ? '' : '<p class="admin-chart-status">Aucune vente sur cet intervalle.</p>'}
        <div class="admin-chart"><canvas role="img" aria-label="${title}, chiffre d’affaires HT" data-sales-chart="${escape(currency)}" data-grain="${grain}"></canvas></div>
        <p class="admin-chart-status" data-chart-error role="status" hidden></p>
    </section>`;
}

function statsProductCard(products, currency, grain) {
    return `<section class="admin-card admin-dashboard-leaders" data-chart-card>
        <div class="admin-chart-heading">
            <div><h3>Produits en tête</h3><p>Chiffre d’affaires HT · totaux de la sélection</p></div>
            ${products.length ? select('Périodicité', 'product_grain', { day: 'Par jour', month: 'Par mois' }, grain) : ''}
        </div>
        ${products.length ? `
            <ul class="admin-product-series" aria-label="Produits affichés sur le graphique">${products.map(({ label, revenue }, index) => `
                <li><button type="button" data-product-series="${index}" aria-pressed="true" style="--series-color:var(${categoryColors[index]})">
                    <i aria-hidden="true"></i><span>${escape(label)}</span><strong>${escape(money(revenue, currency))}</strong>
                </button></li>`).join('')}</ul>
            <div class="admin-chart"><canvas role="img" aria-label="Chiffre d’affaires HT par produit" data-product-trend-chart="${escape(currency)}"></canvas></div>
            <p class="admin-chart-status" data-product-caption></p>
        ` : '<p class="admin-chart-status">Aucun produit vendu sur la sélection.</p>'}
        <p class="admin-chart-status" data-chart-error role="status" hidden></p>
    </section>`;
}

function statsZoneCard(zones, directory, cities, currency, mapUrl) {
    const locations = new Map(directory.map(({ id, map_city, name }) => [String(id), { city: map_city, name }]));
    const markers = new Map();
    const rows = zones.map(({ label, revenue, orders, zone_id }) => {
        const zone = locations.get(String(zone_id));
        const city = zone?.city && cities[zone.city] ? zone.city : '';
        if (city) markers.set(city, (markers.get(city) ?? 0) + revenue);
        const location = city ? cities[city][0] : (zone_id === null && label === 'Sans zone' ? '' : 'Ville non renseignée');
        return `<tr data-zone-city="${escape(city)}"><th scope="row">${escape(zone?.name ?? label)}${location ? `<small>${escape(location)}</small>` : ''}</th>
            <td>${orders}</td><td>${escape(statsAmount(revenue, currency).value)}</td></tr>`;
    });
    const maximum = Math.max(1, ...markers.values());
    return `<section class="admin-card admin-dashboard-zones" data-zone-report>
        <div class="admin-chart-heading">
            <div><h3>Ventes par zone commerciale</h3><p>Chiffre d’affaires HT et commandes · par ville repère</p></div>
            ${markers.size ? select('Ville repère', 'zone_map_city', { '': 'Toutes les villes', ...Object.fromEntries(Array.from(markers.keys(), (city) => [city, cities[city][0]])) }, '') : ''}
        </div>
        <div class="admin-zone-layout">
            <figure class="admin-zone-figure">
                <div class="admin-zone-map" aria-hidden="true">
                    <img src="${escape(mapUrl)}" width="900" height="535" loading="lazy" alt="">
                    <span class="admin-zone-map-land">Maroc</span>
                    <span class="admin-zone-map-sea">Atlantique</span>
                    ${Array.from(markers, ([city, revenue]) => {
                        const [name, latitude, longitude] = cities[city];
                        const x = 100 * (longitude + 16) / 18;
                        const y = 100 * (37.5 - latitude) / 9;
                        const diameter = 10 + 12 * Math.sqrt(Math.max(0, revenue) / maximum);
                        return `<span class="admin-zone-marker" data-zone-marker="${escape(city)}"
                            style="--map-x:${x}%;--map-y:${y}%;--map-size:${diameter}px;--map-label-shift:${x > 70 ? -80 : -50}%">
                            <span class="admin-zone-marker-label"><strong>${escape(name)}</strong><span>${escape(money(revenue, currency))} HT</span></span>
                        </span>`;
                    }).join('')}
                </div>
                <figcaption>Fond <a href="https://www.naturalearthdata.com/downloads/50m-physical-vectors/">Natural Earth</a> · Villes <a href="https://www.geonames.org/MA/largest-cities-in-morocco.html">GeoNames</a></figcaption>
            </figure>
            <div class="admin-zone-summary">
                ${rows.length ? `<table class="table table-hover admin-zone-table" aria-label="Ventes par zone commerciale">
                    <thead><tr><th scope="col">Zone commerciale</th><th scope="col">Commandes</th><th scope="col">CA HT <small>${escape(currency)}</small></th></tr></thead>
                    <tbody>${rows.join('')}</tbody></table>
                    ${markers.size ? '<p class="admin-chart-status" role="status" data-zone-status>Toutes les zones de la sélection.</p>' : '<p class="admin-chart-status">Aucune ville repère renseignée pour ces zones.</p>'}
                ` : '<p class="admin-chart-status">Aucune vente par zone sur la sélection.</p>'}
            </div>
        </div>
    </section>`;
}

function statsReport(data, mapUrl, grains) {
    const metrics = (items, points = []) => `<div class="admin-grid admin-overview">${items.map(([label, result, glyph, metric]) => {
        const { value, unit } = typeof result === 'object' ? result : { value: result };
        return `<div class="admin-card admin-stat"><div class="admin-stat-heading">${glyph ? `<span class="admin-page-icon">${icon(glyph)}</span>` : ''}<span>${escape(label)}</span>${statsTrend(points, metric)}</div>
            <strong>${escape(value)}${unit ? ` <small>${escape(unit)}</small>` : ''}</strong></div>`;
    }).join('')}</div>`;
    const currencies = Object.keys(data.sales);
    const pending = Object.entries(data.pending_orders);
    const groups = (currencies.length ? currencies : [data.currency]).map((currency) => {
        const report = data.sales[currency];
        const totals = report?.totals ?? { revenue: 0, orders: 0, quantity: 0 };
        const timeline = report?.timeline ?? [];
        const daily = statsPoints(timeline, data.range, 'day');
        const monthly = statsPoints(timeline, data.range, 'month');
        const rankings = { clients: 'Clients', zones: 'Zones', categories: 'Catégories', products: 'Produits' };
        const leading = (report?.products ?? []).slice(0, 5);
        const categories = statsCategories(report);
        return `<section class="admin-report" data-currency-report>
            <h2>Ventes en ${escape(currency)}</h2>
            ${metrics([['Chiffre d’affaires confirmé HT', statsAmount(totals.revenue, currency), 'bars', 'revenue'], ['Commandes confirmées', totals.orders, 'basket', 'orders'], ['Panier moyen HT', totals.orders ? statsAmount(totals.revenue / totals.orders, currency) : '—', 'document', 'average'], ['Quantités vendues', totals.quantity, 'box', 'quantity']], monthly.points)}
            <div class="admin-dashboard-charts">
                ${statsTimeCard(daily, currency, 'day')}
                ${statsTimeCard(monthly, currency, 'month')}
                ${statsProductCard(leading, currency, grains.get(currency) ?? 'month')}
                <section class="admin-card admin-dashboard-categories" data-chart-card>
                    <div class="admin-chart-heading"><div><h3>Ventes par catégorie</h3><p>Répartition du chiffre d’affaires HT</p></div></div>
                    ${categories.length ? `<div class="admin-category-breakdown">
                        <div class="admin-category-chart"><canvas role="img" aria-label="Répartition du chiffre d’affaires HT par catégorie" data-category-chart="${escape(currency)}"></canvas></div>
                        <ul>${categories.map(({ label, revenue }, index) => `<li>
                            <i style="--category-color:var(${categoryColors[index]})" aria-hidden="true"></i>
                            <span>${escape(label)}</span><strong>${escape(money(revenue, currency))}</strong>
                        </li>`).join('')}</ul>
                    </div>` : '<p class="admin-chart-status">Aucun chiffre d’affaires à répartir.</p>'}
                    <p class="admin-chart-status" data-chart-error role="status" hidden></p>
                </section>
            </div>
            ${statsZoneCard(report?.zones ?? [], data.zones, data.map_cities, currency, mapUrl)}
            ${timeline.length ? `<details class="admin-card admin-stats-details"><summary>Relevé des ventes par jour</summary>
                <ul>${timeline.map((item) => `<li>${escape(day(item.label + 'T12:00:00'))} · ${escape(money(item.revenue, currency))} · ${item.orders} commande(s) · ${item.quantity} unité(s)</li>`).join('')}</ul></details>` : ''}
            ${report ? `<div class="admin-grid admin-report-rank">${Object.entries(rankings).map(([key, title]) => `<details><summary>${title}</summary><ul>${report[key].map((item) => `<li><strong>${escape(item.label)}</strong><span>${escape(money(item.revenue, currency))} · ${item.quantity} unité(s)${item.orders ? ` · ${item.orders} commande(s) · moyenne ${escape(money(item.revenue / item.orders, currency))} · dernière vente ${escape(day(item.latest + 'T12:00:00'))}` : ''}</span></li>`).join('')}</ul></details>`).join('')}</div>` : ''}
        </section>`;
    }).join('');
    const sold = new Set(data.sold);
    const scope = data.product_scope === null ? null : new Set(data.product_scope);
    const unsold = data.products.filter(({ path }) => !sold.has(path) && (!scope || scope.has(path)));
    const clients = metrics([['Clients', data.clients.total], ['Actifs', data.clients.active], ['Nouveaux · 7 jours', data.clients.recent], ['Sans zone', data.clients.unassigned]]);
    return `${pending.length ? `<section class="admin-card admin-stats-pending" data-stats-orders-pending>
        <div><h2>Commandes à confirmer</h2>
            <p>${pending.map(([currency, { orders, revenue }]) => `${orders} commande${orders === 1 ? '' : 's'} · ${escape(money(revenue, currency))} HT`).join(' / ')}</p>
        </div><a class="admin-secondary" href="#orders/new">Voir les commandes reçues</a>
    </section>` : ''}${groups}<details class="admin-card admin-stats-clients"><summary>Comptes clients · ensemble du site</summary>${clients}</details>
        <details class="admin-card"><summary>Produits sans vente pour ces filtres (${unsold.length})</summary><ul>${unsold.map(({ name }) => `<li>${escape(name)}</li>`).join('')}</ul></details>`;
}

export function mountAdmin(root) {
    const content = root.querySelector('[data-admin-content]');
    const title = root.querySelector('[data-admin-title]');
    const description = root.querySelector('[data-admin-description]');
    const create = root.querySelector('[data-admin-create]');
    const tooltip = root.querySelector('[data-admin-tooltip]');
    const notice = root.querySelector('[data-admin-notice]');
    const dialog = root.querySelector('[data-admin-dialog]');
    const editor = root.querySelector('[data-admin-editor]');
    const editorError = root.querySelector('[data-editor-error]');
    const editorSave = root.querySelector('[data-editor-save]');
    const menuToggle = root.querySelector('[data-admin-menu-toggle]');
    const navigation = root.querySelector('#admin-navigation');
    const token = root.dataset.token;
    const allowed = new Set(root.dataset.modules.split(','));
    const clientTable = window.matchMedia('(min-width: 1200px)');
    let resource;
    let data;
    let page = 1;
    let query = '';
    let filter = '';
    let sort = '';
    let zone = '';
    let section = 'overview';
    let recordView = 'cards';
    let sectionHash = 'overview';
    let contentPage = '';
    let searchTimer;
    let requestId = 0;
    let editing;
    let textEditors = [];
    let articleMedia;
    let mode;
    let dirty = false;
    let closing = false;
    let preview;
    let busy = false;
    let noticeTimer;
    let graphs = [];
    const productGrains = new Map();
    let statsRequest;
    let dashboardFilters = new URLSearchParams();
    let tooltipButton;

    const hideTooltip = () => {
        tooltip.hidden = true;
        tooltipButton = null;
    };

    const showTooltip = (event) => {
        const button = event.target.closest('button[data-tooltip]');
        if (!button || button === tooltipButton || dialog.open) return;
        tooltipButton = button;
        tooltip.textContent = button.dataset.tooltip;
        tooltip.hidden = false;
        positionActionPanel(tooltip, button, true);
    };

    const updateFloatingActions = () => {
        hideTooltip();
        const menu = content.querySelector('.admin-action-menu:popover-open');
        if (!menu) return;
        const button = menu.previousElementSibling;
        const anchor = button.getBoundingClientRect();
        if (anchor.bottom <= 0 || anchor.top >= innerHeight) menu.hidePopover();
        else positionActionPanel(menu, button);
    };

    const api = async (target, payload, signal) => {
        const headers = { Accept: 'application/json' };
        if (payload !== undefined) headers['X-CSRF-Token'] = token;
        const options = { headers, credentials: 'same-origin', signal };
        if (payload !== undefined) {
            options.method = 'POST';
            options.body = payload instanceof FormData ? payload : JSON.stringify(payload);
            if (!(payload instanceof FormData)) headers['Content-Type'] = 'application/json';
        }
        const response = await fetch('/admin/api/' + target, options);
        const result = await response.json().catch(() => null);
        if (!response.ok || !result) {
            const fallback = response.status === 413 ? 'Le fichier ou le formulaire dépasse la taille autorisée.' : 'Impossible de traiter cette demande. Réessayez dans un instant.';
            throw new Error(result?.error || fallback);
        }
        return result;
    };

    const tell = (message, error = false) => {
        clearTimeout(noticeTimer);
        notice.setAttribute('role', error ? 'alert' : 'status');
        notice.textContent = message;
        notice.hidden = false;
        notice.classList.toggle('is-error', error);
        noticeTimer = setTimeout(() => { notice.hidden = true; }, 5500);
    };

    const drawCharts = async (report) => {
        graphs.forEach((graph) => graph.destroy());
        graphs = [];
        const canvases = [...content.querySelectorAll('[data-sales-chart], [data-category-chart], [data-product-trend-chart]')];
        if (!canvases.length) return;
        try {
            await import(root.dataset.chartScript);
            const theme = getComputedStyle(root);
            const color = (name) => theme.getPropertyValue(name).trim();
            const accent = color('--admin-accent');
            const blue = color('--admin-chart-blue');
            const area = color('--admin-chart-area');
            const muted = color('--admin-muted');
            const grid = color('--admin-line');
            const font = { family: theme.fontFamily, size: 12 };
            const options = { maintainAspectRatio: false, animation: false };
            const axisFormat = new Intl.NumberFormat('fr', { notation: 'compact', maximumFractionDigits: 1 });
            const timeOptions = {
                ...options,
                interaction: { intersect: false, mode: 'index' },
                scales: { x: { grid: { display: false }, ticks: { color: muted, font, autoSkipPadding: 12, maxRotation: 0, maxTicksLimit: 7 } }, y: { beginAtZero: true, suggestedMax: 1, grid: { color: grid }, ticks: { color: muted, font, maxTicksLimit: 5, callback: (value) => axisFormat.format(value) } } },
            };
            for (const canvas of canvases) {
                if (!canvas.isConnected) continue;
                const currency = canvas.dataset.salesChart ?? canvas.dataset.categoryChart ?? canvas.dataset.productTrendChart;
                const sales = report.sales[currency];
                if (canvas.dataset.productTrendChart) {
                    const card = canvas.closest('[data-chart-card]');
                    const selector = card.querySelector('[name=product_grain]');
                    const caption = card.querySelector('[data-product-caption]');
                    const range = { ...report.range, to: report.range.to ?? sales.timeline.at(-1).label };
                    const productData = () => {
                        const series = sales.products.slice(0, 5).map(({ label, timeline }, index) => ({
                            label,
                            color: color(categoryColors[index]),
                            ...statsPoints(timeline, range, selector.value),
                        }));
                        caption.textContent = series[0].caption;
                        return {
                            labels: series[0].points.map(({ label }) => label),
                            datasets: series.map(({ label, color: lineColor, points }) => ({
                                label, data: points.map(({ revenue }) => revenue / 100), borderColor: lineColor,
                                backgroundColor: lineColor, borderWidth: 2, cubicInterpolationMode: 'monotone',
                                pointRadius: points.length > 20 ? 1 : 3, pointHoverRadius: 5,
                            })),
                        };
                    };
                    const graph = new window.Chart(canvas, {
                        type: 'line',
                        data: productData(),
                        options: {
                            ...timeOptions,
                            plugins: { legend: { display: false }, tooltip: { titleFont: font, bodyFont: font, callbacks: { label: ({ dataset, raw }) => `${dataset.label} · ${money(raw * 100, currency)}` } } },
                        },
                    });
                    graphs.push(graph);
                    selector.addEventListener('change', () => {
                        productGrains.set(currency, selector.value);
                        const updated = productData();
                        graph.data.labels = updated.labels;
                        graph.data.datasets.forEach((dataset, index) => { dataset.data = updated.datasets[index].data; });
                        graph.update();
                    });
                    card.querySelectorAll('[data-product-series]').forEach((button) => button.addEventListener('click', () => {
                        const index = Number(button.dataset.productSeries);
                        const show = !graph.isDatasetVisible(index);
                        graph.setDatasetVisibility(index, show);
                        button.setAttribute('aria-pressed', String(show));
                        graph.update();
                    }));
                    continue;
                }
                if (canvas.dataset.categoryChart) {
                    const categories = statsCategories(sales);
                    graphs.push(new window.Chart(canvas, {
                        type: 'doughnut',
                        data: {
                            labels: categories.map(({ label }) => label),
                            datasets: [{ data: categories.map(({ revenue }) => revenue), backgroundColor: categoryColors.map(color), borderWidth: 2, borderColor: color('--admin-surface') }],
                        },
                        options: {
                            ...options, cutout: '74%',
                            plugins: { legend: { display: false }, tooltip: { titleFont: font, bodyFont: font, callbacks: { label: ({ raw }) => money(raw, currency) } } },
                        },
                    }));
                    continue;
                }

                const grain = canvas.dataset.grain;
                const { points } = statsPoints(sales?.timeline ?? [], report.range, grain);
                const indicator = canvas.closest('[data-chart-card]').querySelector('[name=indicator]');
                const values = (key) => points.map((point) => key === 'revenue' ? point.revenue / 100 : point[key]);
                const format = (value) => indicator.value === 'revenue' ? money(value * 100, currency) : new Intl.NumberFormat('fr').format(value);
                const line = grain === 'day';
                const graph = new window.Chart(canvas, {
                    type: line ? 'line' : 'bar',
                    data: {
                        labels: points.map(({ label }) => label),
                        datasets: [{ label: statsMetrics.revenue, data: values('revenue'), backgroundColor: line ? area : blue, borderColor: line ? accent : blue, borderWidth: line ? 2 : 0, tension: .22, cubicInterpolationMode: 'monotone', borderRadius: 4, maxBarThickness: 36, fill: line, pointRadius: points.length > 20 ? 0 : 3 }],
                    },
                    options: {
                        ...timeOptions,
                        plugins: { legend: { display: false }, tooltip: { titleFont: font, bodyFont: font, callbacks: { label: ({ raw }) => format(raw) } } },
                    },
                });
                graphs.push(graph);
                indicator.addEventListener('change', () => {
                    const key = indicator.value;
                    graph.data.datasets[0].data = values(key);
                    graph.data.datasets[0].label = statsMetrics[key];
                    graph.options.scales.y.ticks.precision = key === 'revenue' ? undefined : 0;
                    canvas.setAttribute('aria-label', `${statsMetrics[key]} ${grain === 'day' ? 'par jour' : 'par mois'} · ${currency}`);
                    graph.update();
                });
            }
        } catch {
            for (const canvas of canvases) {
                if (!canvas.isConnected) continue;
                canvas.parentElement.hidden = true;
                const card = canvas.closest('[data-chart-card]');
                card.querySelectorAll('[data-product-series], [name=product_grain]').forEach((control) => { control.disabled = true; });
                const message = card.querySelector('[data-chart-error]');
                message.textContent = 'Le graphique est indisponible. Les chiffres restent disponibles sur cette page.';
                message.hidden = false;
            }
        }
    };

    const loadDashboardStatistics = async (panel, filters = dashboardFilters) => {
        statsRequest?.abort();
        const request = new AbortController();
        statsRequest = request;
        const status = panel.querySelector('[data-stats-status]');
        const results = panel.querySelector('[data-stats-results]');
        if (results) {
            results.setAttribute('aria-busy', 'true');
            status.textContent = 'Actualisation des données…';
            status.classList.remove('is-error');
        } else {
            panel.innerHTML = '<p class="admin-card admin-skeleton" role="status">Chargement des indicateurs…</p>';
        }
        try {
            const report = await api('stats?' + filters, undefined, request.signal);
            if (request.signal.aborted || !panel.isConnected) return;
            dashboardFilters = filters;
            if (results) {
                results.innerHTML = statsReport(report, root.dataset.zoneMap, productGrains);
                status.textContent = 'Indicateurs mis à jour.';
            } else {
                panel.innerHTML = statsFilterForm(report, filters) + `<div class="admin-report-stack" data-stats-results>${statsReport(report, root.dataset.zoneMap, productGrains)}</div>`;
                statsDates(panel.querySelector('[data-stats-form]'));
            }
            drawCharts(report);
        } catch (error) {
            if (request.signal.aborted || !panel.isConnected) return;
            if (status) {
                status.textContent = error.message;
                status.classList.add('is-error');
            } else {
                panel.innerHTML = `<div class="admin-card admin-dashboard-error"><p role="alert">${escape(error.message)}</p>
                    <button class="admin-secondary" type="button" data-stats-retry>Réessayer</button></div>`;
            }
        } finally {
            if (!request.signal.aborted) results?.removeAttribute('aria-busy');
        }
    };

    const renderRows = () => {
        const target = content.querySelector('[data-records]');
        if (!target) return;
        hideTooltip();
        const hasActions = resource !== 'activity';
        const clients = resource === 'clients';
        page = data.page.number;
        const labels = tableLabels[resource];
        if (!data.items.length) {
            const emptyMessage = query || zone || (filter && section !== 'pending') ? 'Aucun résultat pour ces critères.' : ({
                pending: 'Aucune inscription à valider.', orders: 'Aucune commande enregistrée.', quotes: 'Aucune demande de devis.', activity: 'Aucune opération enregistrée.',
            })[section] ?? 'Aucun élément à afficher.';
            target.innerHTML = `<p class="admin-card admin-empty">${icon('inbox')} ${emptyMessage}</p>`;
        } else if (clients ? !clientTable.matches : !['orders', 'quotes'].includes(resource) && recordView === 'cards') {
            target.innerHTML = recordCards(resource, data, labels);
        } else {
            const sales = ['orders', 'quotes'].includes(resource);
            const rows = data.items.map((record, index) => `<tr${clients ? ' data-client-record' : ''}${sales ? ' class="admin-sales-list-row"' : ''}>
                ${rowColumns(resource, record, data).map((column, position) => (clients || sales) && position === 0 ? `<th scope="row">${column}</th>` : `<td>${column}</td>`).join('')}
                ${hasActions ? `<td><div class="admin-row-actions">${clients ? clientTableActions(record, index) : sales ? salesRowActions(resource, record, index) : recordActions(resource, record).map((action) => actionButton(action, index)).join('')}</div></td>` : ''}</tr>`);
            target.innerHTML = `<div class="admin-table-scroll admin-card" tabindex="0" role="region" aria-label="${escape(sections[section][0])}">
                <table class="table table-hover${clients ? ' admin-client-table' : ''}${sales ? ' admin-sales-list-table' : ''}">
                    <thead><tr>${labels.map((label) => `<th scope="col">${label}</th>`).join('')}${hasActions ? '<th scope="col">Actions</th>' : ''}</tr></thead><tbody>${rows.join('')}</tbody>
                </table></div>`;
        }
        content.querySelectorAll('[data-record-view]').forEach((button) => { button.setAttribute('aria-pressed', String(button.dataset.recordView === recordView)); });
        content.querySelector('[data-pagination]').innerHTML = `<span>${data.page.total} résultat(s)</span><div>
            <button class="admin-secondary" type="button" data-page="-1" ${page === 1 ? 'disabled' : ''}>Précédent</button>
            <span>${page} / ${data.page.count}</span>
            <button class="admin-secondary" type="button" data-page="1" ${page === data.page.count ? 'disabled' : ''}>Suivant</button></div>`;
    };

    const render = () => {
        if (resource === 'overview') {
            const stats = [
                ['products', 'Articles au catalogue', data.products, 'box'], ['clients', 'Comptes clients', data.clients, 'account'],
                ['quotes', 'Devis à traiter', data.requests, 'document'], ['pending', 'Inscriptions en attente', data.pending, 'inbox'],
            ].filter(([target]) => allowed.has(target));
            const links = [
                ['site-content', 'Contenu des pages', 'layers', 'Modifier les pages par bloc'],
                ['documents', 'Publications', 'message', `${data.documents} publications`],
                ['partners', 'Partenaires', 'building', 'Gérer les logos du site'],
                ['media', 'Médiathèque', 'image', 'Gérer les images et documents'],
            ].filter(([target]) => allowed.has(target));
            content.innerHTML = `${allowed.has('stats') ? '<div data-stats-dashboard></div>' : ''}
                ${stats.length ? `<section class="admin-quick"><h2>Suivi opérationnel</h2><div class="admin-grid admin-overview">${stats.map(([target, label, count, glyph]) => `<a class="admin-card admin-stat" href="#${target}"><div class="admin-stat-heading"><span class="admin-page-icon">${icon(glyph)}</span><span>${label}</span></div><strong>${count}</strong></a>`).join('')}</div></section>` : ''}
                ${links.length ? `<section class="admin-quick"><h2>Site internet</h2><div class="admin-card admin-quick-list">${links.map(([target, label, glyph, detail]) => `<a class="admin-page-tile" href="#${target}"><span class="admin-page-icon">${icon(glyph)}</span><div><h3>${label}</h3><p>${detail}</p></div>${icon('arrow-right')}</a>`).join('')}</div></section>` : ''}
                ${!stats.length && !links.length ? '<p class="admin-card">Utilisez le menu pour accéder à vos rubriques.</p>' : ''}`;
            const dashboard = content.querySelector('[data-stats-dashboard]');
            if (dashboard) loadDashboardStatistics(dashboard);
        } else if (resource === 'partners') {
            content.innerHTML = `<div class="admin-partner-header"><a class="admin-secondary" href="/a-propos/${data.items.length ? '#partners-title' : ''}" target="_blank" rel="noopener">Voir sur le site</a></div>
                <div class="admin-grid admin-media-grid">${data.items.map((item, index) => `<article class="admin-card" data-partner-card>
                    <div class="admin-media-preview admin-partner-logo">${item.logo ? `<img src="${escape(item.logo.url)}" alt="" loading="lazy">` : '<span>Logo indisponible</span>'}</div>
                    <div class="admin-partner-meta"><div><h2>${escape(item.name)}</h2><small>Position ${escape(item.position)}</small></div><button type="button" class="admin-secondary" data-edit="${index}" data-mode="edit">Modifier</button></div>
                </article>`).join('')}</div>
                ${data.items.length ? '' : '<p class="admin-card admin-empty">Aucun partenaire à afficher.</p>'}`;
        } else if (resource === 'media') {
            content.innerHTML = `<div class="admin-grid admin-media-grid">${data.items.map((item, index) => `<article class="admin-card"><div class="admin-media-preview">${item.type.startsWith('image/') ? `<img src="${escape(item.path)}" alt="" loading="lazy">` : `<span>${item.type === 'application/pdf' ? 'PDF' : 'MP4'}</span>`}</div><strong>${escape(item.name)}</strong><label>Adresse du média <input readonly value="${escape(item.path)}"></label><div class="admin-row-actions"><a class="admin-secondary" href="${escape(item.path)}" target="_blank" rel="noopener">Ouvrir</a>${recordActions('media', item).map((action) => actionButton(action, index)).join('')}</div></article>`).join('')}</div>
                ${data.items.length ? '' : '<p class="admin-card">Les fichiers importés apparaîtront ici.</p>'}`;
        } else if (resource === 'site-content') {
            const selected = Object.hasOwn(data.pages, contentPage) ? data.pages[contentPage] : null;
            if (selected) {
                title.textContent = selected.title;
                description.textContent = Object.keys(selected.blocks).length ? 'Choisissez le bloc à modifier.' : 'Gérez vos pages complémentaires.';
                root.querySelector('[data-admin-crumb]').textContent = 'Contenu des pages / ' + selected.title;
            }
            content.innerHTML = selected ? pageBlocks(selected) : pageTiles(data.pages);
        } else if (resource === 'settings') {
            const taxPercent = new Intl.NumberFormat('fr', { style: 'percent', maximumFractionDigits: 2 }).format(Number(data.values.tax_rate) / 100);
            content.innerHTML = `<div class="admin-grid admin-settings">${Object.entries(data.general_groups).map(([group, fields]) => {
                const summary = fields.tax_rate ? `TVA enregistrée à ${taxPercent}` : `${Object.keys(fields).length} réglages`;
                const glyph = fields.tax_rate ? 'basket' : ({ 'Comptes professionnels': 'shield', 'Identité visuelle': 'image', Référencement: 'search' })[group] ?? 'sliders';
                return `<section class="admin-card admin-setting-card"><span class="admin-page-icon">${icon(glyph)}</span><div><h2>${escape(group)}</h2><p>${escape(summary)}</p></div><button class="admin-secondary" type="button" data-settings-group="${escape(group)}">Modifier</button></section>`;
            }).join('')}</div>`;
        } else {
            const filters = {
                clients: { '': 'Tous', pending: 'En attente', active: 'Actifs', suspended: 'Suspendus', archived: 'Archivés' },
                products: { '': 'Tous', missing: 'Sans prix', provisional: 'Prix provisoires', unpublished: 'Brouillons' },
                documents: { '': 'Toutes les publications', news: 'Actualités', project: 'Réalisations' },
                orders: { '': 'Toutes', ...data.statuses },
                quotes: { '': 'Tous', ...data.statuses },
            }[resource];
            const sales = resource === 'orders' || resource === 'quotes';
            const clients = resource === 'clients';
            const sortOptions = sales ? { '': 'Plus récents', oldest: 'Plus anciens', asc: 'Client A à Z', desc: 'Client Z à A' } : { '': clients ? 'Plus récents' : 'Ordre par défaut', asc: 'A à Z', desc: 'Z à A' };
            const searchHint = sales ? 'Numéro, client ou e-mail…' : clients ? 'Entreprise, contact, e-mail ou ICE…' : 'Nom ou référence…';
            content.innerHTML = `<section class="admin-list${clients ? ' admin-client-list' : ''}">
                <div class="admin-list-head">
                    <label>Rechercher<span class="admin-search-field">${icon('search')}<input type="search" name="q" data-admin-search maxlength="140" value="${escape(query)}" placeholder="${searchHint}"></span></label>
                    ${section !== 'pending' && filters ? select(clients ? 'Statut' : 'Filtrer', 'filter', filters, filter) : ''}
                    ${clients ? select('Zone commerciale', 'zone', { '': 'Toutes les zones', 0: 'Sans zone', ...choice(data.zones, 'id') }, zone) : ''}
                    ${select('Trier', 'sort', sortOptions, sort)}
                    ${resource === 'products' ? '<button type="button" class="admin-secondary" data-estimate>Préparer les prix manquants</button>' : ''}
                    ${clients || sales ? '' : `<div class="admin-view-choice" role="group" aria-label="Affichage">
                        <button type="button" data-record-view="cards">${icon('layers')} Cartes</button>
                        <button type="button" data-record-view="table">${icon('menu')} Tableau</button>
                    </div>`}
                </div>
                <div data-records></div><div class="admin-pagination" data-pagination aria-live="polite"></div>
            </section>`;
            renderRows();
        }
    };

    const updatePending = (count) => {
        const badge = root.querySelector('[data-pending-count]');
        if (badge) {
            badge.hidden = !count;
            badge.textContent = count;
        }
    };
    const listUrl = () => resource + '?' + new URLSearchParams({ q: query, page, filter, sort, zone });

    const refreshRows = async () => {
        const id = ++requestId;
        content.setAttribute('aria-busy', 'true');
        try {
            const result = await api(listUrl());
            if (id !== requestId) return;
            data = result;
            renderRows();
        } catch (error) {
            if (id === requestId) tell(error.message, true);
        } finally {
            if (id === requestId) content.setAttribute('aria-busy', 'false');
        }
    };

    const load = async (target, reset = true, initialFilter = '') => {
        statsRequest?.abort();
        graphs.forEach((graph) => graph.destroy());
        graphs = [];
        clearTimeout(searchTimer);
        section = target;
        resource = target === 'pending' ? 'clients' : target;
        if (reset) {
            page = 1;
            query = sort = zone = '';
            filter = target === 'pending' ? 'pending' : initialFilter;
        }
        const id = ++requestId;
        const [name, intro, action] = sections[target];
        title.textContent = name;
        root.querySelector('[data-admin-crumb]').textContent = name;
        description.textContent = intro;
        create.querySelector('[data-admin-create-label]').textContent = action || '';
        create.hidden = !action;
        create.disabled = true;
        root.querySelectorAll('[data-section]').forEach((link) => {
            if (link.dataset.section === target) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });
        content.setAttribute('aria-busy', 'true');
        content.innerHTML = '<div class="admin-card admin-skeleton" role="status"><span>Chargement des données…</span><i></i><i></i><i></i></div>';
        try {
            const result = await api(Object.hasOwn(tableLabels, resource) ? listUrl() : resource);
            if (id !== requestId) return;
            data = result;
            if (Object.hasOwn(data, 'pending')) updatePending(data.pending);
            render();
        } catch (error) {
            if (id === requestId) {
                tell(error.message, true);
                content.innerHTML = '<button class="admin-secondary" data-retry type="button">Réessayer</button>';
            }
        } finally {
            if (id === requestId) {
                content.setAttribute('aria-busy', 'false');
                create.disabled = false;
            }
        }
    };

    const navigate = () => {
        if (dialog.open) {
            history.replaceState(null, '', '#' + sectionHash);
            return;
        }
        const [requested, slug = ''] = location.hash.slice(1).split('/');
        if (requested === 'stats') history.replaceState(null, '', '#overview');
        const target = requested !== 'stats' && allowed.has(requested) ? requested : 'overview';
        contentPage = target === 'site-content' ? slug : '';
        const hasFilter = (target === 'documents' && ['news', 'project'].includes(slug)) || (target === 'orders' && slug === 'new');
        const initialFilter = hasFilter ? slug : '';
        sectionHash = target + (contentPage || initialFilter ? '/' + (contentPage || initialFilter) : '');
        window.scrollTo(0, 0);
        load(target, true, initialFilter);
    };

    const openEditor = (record = {}, action = 'edit') => {
        hideTooltip();
        editing = record;
        articleMedia = structuredClone(record.media ?? { images: record.logo ? [record.logo] : [], files: [], video: null });
        mode = action;
        dirty = closing = false;
        const sales = resource === 'orders' || resource === 'quotes';
        editor.classList.toggle('admin-editor--sales', sales);
        editor.querySelector('[data-editor-symbol]').innerHTML = icon(({ orders: 'box', quotes: 'document', clients: 'building' })[resource] ?? 'sliders');
        editor.querySelector('[data-editor-account-badge]').hidden = resource !== 'clients';
        const salesStatus = editor.querySelector('[data-editor-sales-status]');
        salesStatus.hidden = !sales;
        salesStatus.textContent = sales ? record.status_label : '';
        if (sales) salesStatus.dataset.status = record.status;
        const closeButton = editor.querySelector('footer [data-editor-close]');
        closeButton.textContent = ['view', 'history'].includes(action) ? 'Fermer' : 'Annuler';
        editorError.textContent = '';
        editorSave.disabled = false;
        editorSave.hidden = ['view', 'history'].includes(action);
        editorSave.textContent = ({ archive: 'Archiver le compte', restore: 'Restaurer le compte', estimate: 'Créer les prix provisoires', access: 'Confirmer' })[action]
            || (resource === 'clients' && record.pending && action === 'edit' ? 'Valider le compte' : 'Enregistrer');
        const identity = record.group || record.name || record.company || '';
        const caption = { password: 'Réinitialiser le mot de passe', zone: 'Affecter une zone commerciale', photo: 'Image de l’établissement', history: 'Commandes et statistiques du client', access: record.enabled ? 'Suspendre l’accès' : 'Activer l’accès', archive: 'Archiver le compte', restore: 'Restaurer le compte', price: 'Modifier le prix HT et la remise', estimate: 'Préparer les prix provisoires' }[action];
        root.querySelector('[data-editor-title]').textContent = caption || ({ quotes: `Demande n°${record.id}`, orders: `Commande n°${record.id}` })[resource] || identity || create.textContent;
        const editorDescription = root.querySelector('[data-editor-description]');
        editorDescription.textContent = caption && identity ? identity : sections[section][1];
        if (sales) {
            const received = resource === 'orders' ? record.created_at * 1000 : record.created;
            editorDescription.textContent = received ? `Reçue le ${dateTime(received)}` : identity;
        }
        let fields;
        if (resource === 'settings') {
            fields = settingsFields(data.general_groups[record.group], data);
        } else if (resource === 'site-content') {
            fields = settingsFields(data.pages[record.page].blocks[record.block].fields, data);
            root.querySelector('[data-editor-description]').textContent = data.pages[record.page].title;
        } else if (action === 'password') {
            fields = editorSection('Nouveaux identifiants', 'lock')
                + input('Nouveau mot de passe', 'password', '', 'type="password" autocomplete="new-password" required minlength="12" maxlength="72"')
                + input('Confirmer le mot de passe', 'confirmation', '', 'type="password" autocomplete="new-password" required minlength="12" maxlength="72"')
                + '<div class="admin-field-wide admin-password-tools"><button type="button" class="admin-secondary" data-password-show>Afficher</button><button type="button" class="admin-secondary" data-password-generate>Générer un mot de passe</button><label>Robustesse <meter data-password-strength min="0" max="4" value="0"></meter></label></div>';
        } else if (action === 'zone') {
            fields = input('Zone actuelle', 'current_zone', record.zone || 'Sans zone', 'readonly')
                + select('Nouvelle zone', 'zone_id', { '': 'Sans zone', ...choice(data.zones.filter((entry) => entry.active || entry.id === record.zone_id), 'id') }, record.zone_id ?? '')
                + input('Rechercher une zone', 'zone_search', '', 'type="search" data-zone-search');
        } else if (action === 'photo') {
            fields = `<div class="admin-field-wide admin-photo-editor"><div class="admin-establishment-image" data-client-preview>${clientImage(record)}</div>
                <label class="admin-inline-upload" data-photo-drop>Déposer une image ou parcourir<input type="file" name="file" data-client-photo accept="image/jpeg,image/png,image/webp" required><small>Formats JPEG, PNG ou WebP · 5 Mo maximum</small></label>
                ${record.image ? '<button type="button" class="admin-danger" data-remove-photo>Retirer l’image</button>' : ''}</div>`;
        } else if (action === 'archive' || action === 'restore') {
            fields = `<p class="admin-field-wide admin-info">${action === 'archive' ? 'L’accès sera suspendu immédiatement. L’historique des devis et commandes sera conservé.' : 'Le compte réapparaîtra dans la liste. L’activation de son accès reste à votre décision.'}</p>`;
        } else if (action === 'access') {
            fields = `<p class="admin-field-wide admin-info">${record.enabled ? 'Suspendre la connexion et fermer les sessions ouvertes de ce client.' : 'Rétablir la connexion de ce client à son espace professionnel.'}</p>`;
        } else if (action === 'history') {
            fields = '<div class="admin-field-wide admin-skeleton" data-client-history role="status">Chargement de l’historique…</div>';
        } else if (action === 'price') {
            fields = productPriceFields(record, data.currency);
        } else if (action === 'estimate') {
            fields = '<p class="admin-field-wide admin-info">Cette opération remplit les coûts manquants avec une valeur indicative par catégorie. Les coûts saisis restent inchangés. Chaque proposition doit être vérifiée avant sa publication.</p>';
        } else if (sales) {
            const order = resource === 'orders';
            const editable = action !== 'view' && Object.keys(record.next_statuses).length > 0;
            fields = order ? orderFields(record, editable) : quoteFields(record, editable);
            editorSave.hidden = !editable;
            if (!editable) closeButton.textContent = 'Fermer';
        } else {
            fields = editorFields(resource, record, data);
        }
        const canDelete = action === 'edit' && ((record.path && ['products', 'documents', 'categories', 'universes', 'pages', 'brands', 'partners', 'media'].includes(resource)) || (record.id && resource === 'zones'));
        const footer = canDelete
            ? `<div class="admin-editor-utilities admin-field-wide">${resource !== 'partners' && record.path && record.published !== false ? `<a href="${escape(record.path)}" target="_blank" rel="noopener">Voir la page publique</a>` : ''}<button type="button" class="admin-danger" data-delete>${resource === 'partners' ? 'Retirer le partenaire du site' : 'Supprimer'}</button></div>`
            : '';
        root.querySelector('[data-editor-fields]').innerHTML = `<div class="admin-form-grid">${fields}${footer}</div>`;
        const orderStatus = resource === 'orders' ? editor.elements.status : null;
        if (orderStatus) {
            editorSave.textContent = 'Mettre à jour le statut';
            editorSave.disabled = !orderStatus.value;
            orderStatus.addEventListener('change', () => { editorSave.disabled = !orderStatus.value; });
        }
        const offerFields = editor.querySelector('[data-offer-fields]');
        if (offerFields) {
            const updateOfferFields = () => {
                const sending = editor.elements.status.value === 'offered';
                offerFields.hidden = offerFields.disabled = !sending;
                editorSave.textContent = sending ? 'Envoyer le devis' : 'Enregistrer';
            };
            editor.elements.status.addEventListener('change', updateOfferFields);
            updateOfferFields();
        }
        renderArticleMedia(editor, articleMedia);
        mountFieldPickers(editor, {
            library: () => api('media'),
            upload: async (file, kind) => {
                if (busy) throw new Error('Un import est déjà en cours.');
                const form = new FormData();
                form.append('file', file);
                form.append('kind', kind);
                busy = editorSave.disabled = true;
                try {
                    return (await api('media', form)).item;
                } finally {
                    busy = editorSave.disabled = false;
                }
            },
        });
        if (action === 'view') {
            editor.querySelectorAll('input, select, textarea').forEach((field) => { field.disabled = true; });
        }
        dialog.showModal();
        const richFields = [...editor.querySelectorAll('[data-rich-format]')];
        if (richFields.length && action !== 'view') {
            import('./admin-rich-text.js').then(({ mountRichText }) => {
                if (dialog.open && richFields[0].isConnected) textEditors = richFields.map(mountRichText);
            }).catch(() => {
                editorError.textContent = 'L’éditeur de mise en forme est indisponible. Vous pouvez saisir le texte dans les champs.';
            });
        }
        if (action === 'history') {
            const target = editor.querySelector('[data-client-history]');
            api('client-history?id=' + record.id).then((history) => {
                if (!target.isConnected) return;
                const totals = Object.entries(history.sales).map(([currency, { totals }]) => `<p>${escape(money(totals.revenue, currency))} HT · ${totals.orders} commande(s)</p>`).join('');
                const orders = history.orders.map((order) => `<li>Commande n°${order.id} · ${escape(day(order.created_at * 1000))} · ${escape(order.status_label)} · ${escape(money(order.total, order.currency))} HT</li>`).join('');
                target.classList.remove('admin-skeleton');
                target.innerHTML = `<div class="admin-card"><h3>Ventes confirmées et livrées</h3>${totals || '<p>Aucune vente comptabilisée.</p>'}</div>
                    <div class="admin-card"><h3>Historique des commandes</h3>${orders ? `<ul>${orders}</ul>` : '<p>Aucune commande enregistrée.</p>'}</div>`;
            }).catch((error) => { if (target.isConnected) target.textContent = error.message; });
        }
    };

    const saveEditor = async (payload, target = resource) => {
        busy = true;
        editorSave.disabled = true;
        const caption = editorSave.textContent;
        editorSave.textContent = 'Enregistrement…';
        editorError.textContent = '';
        try {
            const response = await api(target, payload);
            dialog.close();
            tell(payload.action === 'estimate' ? `${response.result} prix provisoire(s) enregistré(s).` : resource === 'quotes' && payload.status === 'offered'
                ? 'Le devis est disponible dans l’espace du client.' : resource === 'clients' && editing.pending && mode === 'edit'
                ? 'Compte validé. Le client peut se connecter.'
                : payload.action === 'delete' ? 'L’élément a été supprimé.' : 'Modifications enregistrées.');
        } catch (error) {
            editorError.textContent = error.message;
            return;
        } finally {
            busy = false;
            editorSave.disabled = false;
            editorSave.textContent = caption;
        }
        await load(section, false);
        if (target === 'clients' || target === 'client-image') {
            const overview = await api('overview').catch(() => null);
            if (overview) updatePending(overview.pending);
        }
    };

    const closeEditor = () => {
        if (busy) return;
        if (dirty && !closing) {
            closing = true;
            editorError.textContent = 'Des modifications sont en cours. Fermez une seconde fois pour les abandonner.';
            return;
        }
        dialog.close();
    };

    window.addEventListener('hashchange', navigate);
    clientTable.addEventListener('change', () => {
        if (resource === 'clients') renderRows();
    });
    root.addEventListener('pointerover', showTooltip);
    root.addEventListener('focusin', showTooltip);
    root.addEventListener('pointerout', (event) => {
        if (tooltipButton?.contains(event.target) && !tooltipButton.contains(event.relatedTarget)) hideTooltip();
    });
    root.addEventListener('focusout', (event) => {
        if (event.target === tooltipButton) hideTooltip();
    });
    window.addEventListener('scroll', updateFloatingActions, { passive: true, capture: true });
    window.addEventListener('resize', updateFloatingActions, { passive: true });
    menuToggle.addEventListener('click', () => {
        menuToggle.setAttribute('aria-expanded', String(menuToggle.getAttribute('aria-expanded') !== 'true'));
    });
    navigation.addEventListener('click', (event) => {
        if (event.target.closest('[data-section]') && menuToggle.getAttribute('aria-expanded') === 'true') {
            menuToggle.setAttribute('aria-expanded', 'false');
            menuToggle.focus({ preventScroll: true });
        }
    });
    root.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || dialog.open) return;
        hideTooltip();
        const details = event.target.closest('.admin-record-more[open]');
        if (details) {
            details.open = false;
            details.querySelector('summary').focus();
        } else if (menuToggle.getAttribute('aria-expanded') === 'true') {
            menuToggle.setAttribute('aria-expanded', 'false');
            menuToggle.focus();
        }
    });
    content.addEventListener('toggle', (event) => {
        if (event.target.matches('.admin-action-menu:popover-open')) {
            hideTooltip();
            positionActionPanel(event.target, event.target.previousElementSibling);
        }
        if (event.target.matches('.admin-record-more[open]')) {
            content.querySelectorAll('.admin-record-more[open]').forEach((details) => {
                if (details !== event.target) details.open = false;
            });
        }
    }, true);
    create.addEventListener('click', () => openEditor(resource === 'documents' && filter ? { kind: filter } : {}));
    dialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        closeEditor();
    });
    dialog.addEventListener('close', () => {
        textEditors.forEach((textEditor) => textEditor.destroy());
        textEditors = [];
        if (preview) URL.revokeObjectURL(preview);
        preview = null;
    });
    root.addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.hasAttribute('data-editor-close')) closeEditor();
        if (button.hasAttribute('data-retry')) load(section, false);
        if (button.hasAttribute('data-stats-retry')) loadDashboardStatistics(button.closest('[data-stats-dashboard]'));
        if (button.hasAttribute('data-record-view') && recordView !== button.dataset.recordView) {
            recordView = button.dataset.recordView;
            renderRows();
        }
        if (button.hasAttribute('data-estimate')) openEditor({}, 'estimate');
        if (button.hasAttribute('data-settings-group')) openEditor({ group: button.dataset.settingsGroup });
        if (button.hasAttribute('data-content-block')) {
            const block = button.dataset.contentBlock;
            openEditor({ page: contentPage, block, group: data.pages[contentPage].blocks[block].title });
        }
        if (button.hasAttribute('data-edit')) {
            button.closest('.admin-action-menu')?.hidePopover();
            openEditor(data.items[Number(button.dataset.edit)], button.dataset.mode);
        }
        if (button.hasAttribute('data-page')) {
            page += Number(button.dataset.page);
            button.disabled = true;
            refreshRows();
        }
        if (button.matches('[data-delete], [data-remove-photo]') && !busy) {
            if (button.dataset.confirm !== 'true') {
                button.dataset.confirm = 'true';
                button.textContent = 'Confirmer le retrait';
            } else if (button.hasAttribute('data-remove-photo')) {
                saveEditor({ action: 'image', id: editing.id, image: null });
            } else {
                saveEditor({ action: 'delete', path: editing.path, id: editing.id });
            }
        }
        if (button.hasAttribute('data-password-show')) {
            const show = editor.elements.password.type === 'password';
            editor.elements.password.type = editor.elements.confirmation.type = show ? 'text' : 'password';
            button.textContent = show ? 'Masquer' : 'Afficher';
        }
        if (button.hasAttribute('data-password-generate')) {
            const bytes = crypto.getRandomValues(new Uint8Array(18));
            const password = 'Aa1!' + [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
            editor.elements.password.value = editor.elements.confirmation.value = password;
            editor.elements.password.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (button.hasAttribute('data-media-action') && !busy) {
            const index = Number(button.dataset.mediaIndex);
            if (button.dataset.mediaAction === 'primary') articleMedia.images.unshift(...articleMedia.images.splice(index, 1));
            if (button.dataset.mediaAction === 'image') articleMedia.images.splice(index, 1);
            if (button.dataset.mediaAction === 'file') articleMedia.files.splice(index, 1);
            if (button.dataset.mediaAction === 'video') articleMedia.video = null;
            dirty = true;
            renderArticleMedia(editor, articleMedia);
        }
    });

    content.addEventListener('input', (event) => {
        if (event.target.matches('[data-admin-search]')) {
            query = event.target.value.trim();
            page = 1;
            clearTimeout(searchTimer);
            searchTimer = setTimeout(refreshRows, 220);
        }
    });

    content.addEventListener('change', async (event) => {
        if (event.target.matches('[data-sale-status]')) {
            const field = event.target;
            const status = field.value;
            if (!status) return;
            const record = data.items.find((item) => item.id === Number(field.dataset.saleId));
            if (!record) return;
            field.disabled = true;
            try {
                const payload = { id: record.id, status };
                if (resource === 'quotes') payload.offer_version = record.offer_version;
                await api(resource, payload);
                await refreshRows();
                tell(`Statut ${status === 'processing' ? 'mis en cours' : 'mis à jour'} sans quitter la liste.`);
            } catch (error) {
                field.disabled = false;
                field.value = '';
                tell(error.message, true);
            }
            return;
        }
        if (event.target.matches('[name=zone_map_city]')) {
            const select = event.target;
            const report = select.closest('[data-zone-report]');
            report.querySelectorAll('[data-zone-marker]').forEach((marker) => {
                marker.classList.toggle('is-selected', select.value === marker.dataset.zoneMarker);
                marker.classList.toggle('is-muted', Boolean(select.value) && select.value !== marker.dataset.zoneMarker);
            });
            report.querySelectorAll('[data-zone-city]').forEach((row) => { row.hidden = Boolean(select.value) && row.dataset.zoneCity !== select.value; });
            report.querySelector('[data-zone-status]').textContent = select.value
                ? `Zones à ${select.selectedOptions[0].textContent}.`
                : 'Toutes les zones de la sélection.';
        }
        if (event.target.matches('[data-stats-form] :is(select, input)')) {
            const form = event.target.form;
            if (event.target.name === 'period') statsDates(form);
            if (form.checkValidity()) form.requestSubmit();
            return;
        }
        if (!event.target.closest('.admin-list-head')) return;
        if (event.target.name === 'filter') filter = event.target.value;
        if (event.target.name === 'sort') sort = event.target.value;
        if (event.target.name === 'zone') zone = event.target.value;
        page = 1;
        refreshRows();
    });

    editor.addEventListener('input', (event) => {
        if (event.target.hasAttribute('data-zone-search')) {
            const term = event.target.value.toLowerCase();
            Array.from(editor.elements.zone_id.options).forEach((option) => {
                option.hidden = Boolean(option.value && !option.textContent.toLowerCase().includes(term));
            });
            return;
        }
        dirty = true;
        if (event.target.hasAttribute('data-file-label')) articleMedia.files[Number(event.target.dataset.fileLabel)].label = event.target.value;
        if (closing) editorError.textContent = '';
        closing = false;
        if (mode === 'password') {
            const password = editor.elements.password.value;
            editor.querySelector('[data-password-strength]').value = password.length < 12 ? 0
                : [/[a-z]/, /[A-Z]/, /\d/, /[^a-z\d]/i].filter((pattern) => pattern.test(password)).length;
        }
    });

    editor.addEventListener('submit', (event) => {
        event.preventDefault();
        if (busy || editorSave.hidden) return;
        const values = new FormData(editor);
        const richText = Object.fromEntries([...editor.querySelectorAll('textarea[data-rich-value]')].map((field) => [field.name, field.dataset.richValue]));
        if (resource === 'media' && !editing.path) {
            saveEditor(values);
            return;
        }
        if (resource === 'settings' || resource === 'site-content') {
            const valuesObject = Object.fromEntries(values);
            editor.querySelectorAll('[data-setting-switch]').forEach((field) => { valuesObject[field.name] = field.checked ? '1' : '0'; });
            const location = resource === 'settings' ? { group: editing.group } : { page: editing.page, block: editing.block };
            saveEditor({ ...location, values: valuesObject, rich_text: richText });
            return;
        }
        if (mode === 'photo') {
            values.set('id', String(editing.id));
            saveEditor(values, 'client-image');
            return;
        }
        const payload = Object.fromEntries(values);
        if (Object.keys(richText).length) payload.rich_text = richText;
        if (editing.path) payload.path = editing.path;
        if (editing.id) payload.id = editing.id;
        if (mode !== 'edit') payload.action = mode;
        if (mode === 'zone') payload.zone_id = payload.zone_id ? Number(payload.zone_id) : null;
        for (const flag of ['published', 'listed', 'enabled', 'active', 'provisional_price']) payload[flag] = values.has(flag);
        if (resource === 'admins' && editing.id === data.current) payload.enabled = true;
        if (mode === 'access') payload.enabled = !editing.enabled;
        if (resource === 'clients' && editing.pending && mode === 'edit') payload.enabled = true;
        if (resource === 'products' && mode === 'edit') payload.categories = values.getAll('categories');
        if (resource === 'partners') {
            payload.logo = articleMedia.images[0]?.path ?? '';
            delete payload.partner_media;
        } else if (editor.querySelector('[data-article-media]')) {
            payload.gallery_paths = articleMedia.images.map(({ path }) => path);
            payload.documents = articleMedia.files.map(({ path, label, name }) => ({ path, name: (label ?? name).trim() }));
            payload.video = articleMedia.video?.path || '';
        }
        if (resource === 'orders' && (!payload.status || payload.status === editing.status)) {
            editorError.textContent = 'Sélectionnez le nouveau statut.';
            return;
        }
        if (resource === 'quotes') {
            payload.offer_version = editing.offer_version;
            payload.offer_units = values.getAll('offer_unit');
            delete payload.offer_unit;
        }
        saveEditor(payload);
    });

    const showPhoto = (field) => {
        if (preview) URL.revokeObjectURL(preview);
        const photo = field.files[0];
        if (!photo || !['image/png', 'image/jpeg', 'image/webp'].includes(photo.type) || photo.size > 5_000_000) {
            field.value = '';
            editorError.textContent = 'Sélectionnez une image JPEG, PNG ou WebP de 5 Mo maximum.';
            return;
        }
        editorError.textContent = '';
        preview = URL.createObjectURL(photo);
        const image = document.createElement('img');
        image.src = preview;
        image.alt = 'Aperçu de l’image à importer';
        editor.querySelector('[data-client-preview]').replaceChildren(image);
        dirty = true;
    };
    const uploadArticleMedia = async (kind, sourceFiles) => {
        const logo = kind === 'logo';
        const files = logo ? Array.from(sourceFiles).slice(0, 1) : Array.from(sourceFiles);
        if (busy || !files.length) return;
        const panel = editor.querySelector(`[data-article-media="${kind}"]`);
        const status = panel.querySelector('[data-media-status]');
        const field = panel.querySelector('[data-article-upload]');
        const images = kind !== 'files';
        const errors = [];
        let added = 0;
        busy = editorSave.disabled = field.disabled = true;
        panel.setAttribute('aria-busy', 'true');
        try {
            for (const [index, file] of files.entries()) {
                status.textContent = `Import ${index + 1} / ${files.length}…`;
                try {
                    if (!fileTypes[file.type] || file.type.startsWith('image/') !== images) {
                        throw new Error('Format non accepté.');
                    }
                    if ((images && articleMedia.images.length >= 25) || (file.type === 'application/pdf' && articleMedia.files.length >= 15)) {
                        throw new Error('Limite de fichiers atteinte.');
                    }
                    if (file.size > 35_000_000) throw new Error('Le fichier dépasse 35 Mo.');
                    const payload = new FormData();
                    payload.append('file', file);
                    const { item } = await api('media', payload);
                    if (logo) articleMedia.images = [item];
                    else if (images) articleMedia.images.push(item);
                    else if (item.type === 'application/pdf') articleMedia.files.push({ ...item, label: item.name.slice(0, 140) });
                    else articleMedia.video = item;
                    added++;
                    dirty = true;
                    renderArticleMedia(editor, articleMedia);
                } catch (error) {
                    errors.push(file.name + ' · ' + error.message);
                }
            }
            const uploaded = logo ? 'Logo importé. Enregistrez le partenaire pour le publier.' : 'Médias importés. Enregistrez l’article pour confirmer les associations.';
            status.textContent = [added ? uploaded : '', ...errors].filter(Boolean).join(' ');
        } finally {
            busy = editorSave.disabled = field.disabled = false;
            panel.removeAttribute('aria-busy');
            field.value = '';
        }
    };
    editor.addEventListener('dragover', (event) => {
        if (event.target.closest('[data-photo-drop], [data-media-drop]')) event.preventDefault();
    });
    editor.addEventListener('drop', (event) => {
        const drop = event.target.closest('[data-photo-drop], [data-media-drop]');
        if (!drop) return;
        event.preventDefault();
        if (busy) return;
        if (drop.hasAttribute('data-media-drop')) {
            uploadArticleMedia(drop.querySelector('[data-article-upload]').dataset.articleUpload, event.dataTransfer.files);
            return;
        }
        const field = editor.querySelector('[data-client-photo]');
        field.files = event.dataTransfer.files;
        showPhoto(field);
    });

    editor.addEventListener('change', (event) => {
        const field = event.target;
        if (field.name === 'partner_media') {
            const item = data.logos.find(({ path }) => path === field.value);
            if (item) {
                articleMedia.images = [item];
                dirty = true;
            }
            renderArticleMedia(editor, articleMedia);
            return;
        }
        if (field.matches('[data-client-photo]')) {
            showPhoto(field);
            return;
        }
        if (field.matches('[data-article-upload]')) uploadArticleMedia(field.dataset.articleUpload, field.files);
    });

    content.addEventListener('reset', (event) => {
        const form = event.target;
        if (!form.matches('[data-stats-form]')) return;
        event.preventDefault();
        form.querySelectorAll('input, select').forEach((field) => { field.value = ''; });
        form.querySelector('.admin-stat-extra').open = false;
        statsDates(form);
        form.requestSubmit();
    });

    content.addEventListener('submit', (event) => {
        const form = event.target;
        if (!form.matches('[data-stats-form]')) return;
        event.preventDefault();
        loadDashboardStatistics(form.closest('[data-stats-dashboard]'), new URLSearchParams(new FormData(form)));
    });

    navigate();
    if (section !== 'overview') api('overview').then((result) => updatePending(result.pending)).catch(() => {});
}
