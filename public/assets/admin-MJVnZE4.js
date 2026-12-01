const sections = {
    overview: ['Vue d’ensemble', 'Suivez le catalogue, vos clients et les demandes entrantes.'],
    products: ['Catalogue', 'Gérez les fiches, la disponibilité et le coût de base des équipements.', 'Nouvel article'],
    clients: ['Comptes clients', 'Gérez les accès professionnels et les taux de marge personnalisés.', 'Nouveau client'],
    quotes: ['Demandes de devis', 'Retrouvez les demandes des clients et suivez leur traitement.'],
    documents: ['Publications', 'Gérez les actualités et les réalisations du site.', 'Nouvelle publication'],
    media: ['Médiathèque', 'Importez les visuels, fiches PDF et vidéos de démonstration.'],
    settings: ['Contenus et identité', 'Modifiez les textes, les étapes du lit, les couleurs et la typographie.'],
};

const statuses = { new: 'Reçue', processing: 'En cours', closed: 'Traitée' };
const availability = { request: 'Sur demande', available: 'Disponible', unavailable: 'Indisponible' };
const escape = (value = '') => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const money = (cents, currency) => new Intl.NumberFormat('fr', { style: 'currency', currency }).format(cents / 100);
const day = (value) => new Intl.DateTimeFormat('fr', { dateStyle: 'medium' }).format(new Date(value));

function input(label, name, value = '', options = '') {
    return `<label>${escape(label)}<input name="${name}" value="${escape(value)}" ${options}></label>`;
}

function area(label, name, value = '', hint = '') {
    return `<label class="admin-field-wide">${escape(label)}<textarea name="${name}" rows="4">${escape(value)}</textarea>${hint ? `<small>${escape(hint)}</small>` : ''}</label>`;
}

function select(label, name, values, current) {
    const options = Object.entries(values).map(([value, title]) => `<option value="${escape(value)}" ${String(current) === value ? 'selected' : ''}>${escape(title)}</option>`);
    return `<label>${escape(label)}<select name="${name}">${options.join('')}</select></label>`;
}

function checkbox(label, name, checked) {
    return `<label class="admin-checkbox"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}>${escape(label)}</label>`;
}

function registrationDetails(record) {
    if (!record.details) return '';
    const { address, city, postal_code, legal_form, registration_number, registration_court, company_status, tax_id, activity, phone } = record.details;
    if (record.pending) {
        return `<div class="admin-client-request admin-field-wide">
            <div class="admin-registration-review">
                <div><strong>Vérifier l’établissement</strong><p>ICE ${escape(record.ice)}</p></div>
                <a class="admin-secondary" href="https://r-entreprise.tax.gov.ma/rechercheentreprise/" target="_blank" rel="noopener noreferrer">Ouvrir SIMPL (DGI)</a>
            </div>
            <p class="admin-help">Contrôlez la fiche de l’établissement sur SIMPL et corrigez ses informations si nécessaire avant de valider.</p>
        </div>`;
    }
    const rows = [
        ['ICE', record.ice],
        ['Adresse', [address, [postal_code, city].filter(Boolean).join(' ')].filter(Boolean).join(', ')],
        ['Forme juridique', legal_form],
        ['Statut de l’établissement', company_status],
        ['Registre du commerce', registration_number],
        ['Tribunal d’immatriculation', registration_court],
        ['Identifiant fiscal', tax_id],
        ['Activité', activity],
        ['Téléphone', phone],
        ['Date de la demande', day(record.submitted_at * 1000)],
    ];
    return `<div class="admin-client-request admin-field-wide"><strong>Fiche de l’établissement</strong>
        <dl>${rows.filter(([, value]) => value).map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl></div>`;
}

function editorFields(resource, record, data) {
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
            + input(record.pending ? 'Raison sociale' : 'Établissement', 'company', record.company, 'required maxlength="150"')
            + registryFields
            + input('Nom du contact', 'name', record.name, 'required maxlength="150"')
            + input('E-mail professionnel', 'email', record.email, 'type="email" required maxlength="254"')
            + input('Taux de marge sur coût HT (%)', 'margin', (record.margin ?? 0) / 100, 'type="number" min="0" max="1000" step="0.01" required')
            + input(record.id ? 'Nouveau mot de passe (facultatif)' : 'Mot de passe initial', 'password', '', `type="password" autocomplete="new-password" minlength="12" maxlength="72" ${passwordRule}`)
            + (record.pending ? '' : checkbox('Accès autorisé', 'enabled', record.enabled ?? true))
            + '<p class="admin-field-wide admin-help">Le prix HT du client correspond au coût de base HT majoré de ce taux.</p>';
    }

    const existing = Boolean(record.path);
    const product = resource === 'products';
    const gallery = record.gallery?.length ? record.gallery : (record.image ? [record.image] : []);
    let fields = input('Titre', 'name', record.name, 'required maxlength="250"')
        + (existing ? input('Adresse publique', 'public_path', record.path, 'readonly') : input('Identifiant d’URL (facultatif)', 'slug'))
        + checkbox('Publié sur le site', 'published', record.published ?? true)
        + area('Résumé', 'excerpt', record.excerpt);
    if (product) {
        fields += input('Référence', 'sku', record.sku, 'maxlength="100"')
            + select('Disponibilité', 'availability', availability, record.availability ?? 'request')
            + input(`Coût de base HT (${data.currency})`, 'cost', record.cost_cents == null ? '' : record.cost_cents / 100, 'type="number" min="0" max="10000000" step="0.01"')
            + checkbox('Afficher dans les listes du catalogue', 'listed', record.listed ?? true)
            + `<fieldset class="admin-field-wide admin-categories"><legend>Catégories</legend>${data.categories.map((category) => checkbox(category.name, 'categories', record.categories?.includes(category.path)).replace('name="categories"', `name="categories" value="${escape(category.path)}"`)).join('')}</fieldset>`;
    } else {
        fields += select('Type de publication', 'kind', { news: 'Actualité', project: 'Réalisation' }, record.kind ?? 'news')
            + input('Date', 'date', record.date || new Date().toISOString().slice(0, 10), 'type="date" required');
    }
    fields += area('Description', 'description', record.description)
        + area('Galerie d’images', 'gallery_text', gallery.map((item) => item.src).join('\n'), 'Une adresse par ligne. La première image sert de visuel principal.')
        + `<div class="admin-field-wide admin-inline-upload"><label>Ajouter un fichier à cette fiche<input type="file" data-inline-upload accept="image/jpeg,image/png,image/webp${product ? ',application/pdf,video/mp4' : ''}"></label><p role="status" data-upload-status></p></div>`;
    if (product) {
        fields += area('Caractéristiques techniques', 'features', record.features)
            + area('Points clés', 'highlights_text', (record.highlights ?? []).join('\n'), 'Jusqu’à quatre points clés, un par ligne.')
            + area('Documents PDF', 'files_text', (record.files ?? []).map((file) => `${file.name} | ${file.path}`).join('\n'), 'Un document par ligne, sous la forme Titre | adresse du PDF.')
            + input('Vidéo MP4 (adresse média)', 'video', record.video);
    }
    return fields;
}

export function mountAdmin(root) {
    const content = root.querySelector('[data-admin-content]');
    const title = root.querySelector('[data-admin-title]');
    const description = root.querySelector('[data-admin-description]');
    const create = root.querySelector('[data-admin-create]');
    const notice = root.querySelector('[data-admin-notice]');
    const dialog = root.querySelector('[data-admin-dialog]');
    const editor = root.querySelector('[data-admin-editor]');
    const editorError = root.querySelector('[data-editor-error]');
    const editorSave = root.querySelector('[data-editor-save]');
    const token = root.dataset.token;
    let resource;
    let data;
    let page = 0;
    let query = '';
    let requestId = 0;
    let editing;
    let busy = false;
    let noticeTimer;

    const api = async (target, payload) => {
        const headers = { Accept: 'application/json' };
        if (payload !== undefined) headers['X-CSRF-Token'] = token;
        const options = { headers, credentials: 'same-origin' };
        if (payload !== undefined) {
            options.method = 'POST';
            options.body = payload instanceof FormData ? payload : JSON.stringify(payload);
            if (!(payload instanceof FormData)) headers['Content-Type'] = 'application/json';
        }
        const response = await fetch('/admin/api/' + target, options);
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Impossible de traiter cette demande.');
        return result;
    };

    const tell = (message, error = false) => {
        clearTimeout(noticeTimer);
        notice.textContent = message;
        notice.hidden = false;
        notice.classList.toggle('is-error', error);
        noticeTimer = setTimeout(() => { notice.hidden = true; }, 5500);
    };

    const renderRows = () => {
        const target = content.querySelector('[data-records]');
        if (!target) return;
        const matches = data.items.map((record, index) => ({ record, index })).filter(({ record }) => {
            const terms = [record.name, record.sku, record.company, record.email, record.ice, record.path, record.id]
                .join(' ').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
            return terms.includes(query);
        });
        const limit = 12;
        const last = Math.max(0, Math.ceil(matches.length / limit) - 1);
        page = Math.min(page, last);
        const displayed = matches.slice(page * limit, (page + 1) * limit);
        const rows = displayed.map(({ record, index }) => {
            let columns;
            if (resource === 'products') {
                columns = [
                    `<strong>${escape(record.name)}</strong><small>${escape(record.path)}</small>`,
                    escape(record.sku || '—'), record.cost_cents == null ? 'Sur devis' : escape(money(record.cost_cents, data.currency)),
                    `<span class="admin-tag">${record.published === false ? 'Brouillon' : escape(availability[record.availability ?? 'request'])}</span>`,
                ];
            } else if (resource === 'clients') {
                columns = [
                    `<strong>${escape(record.company || 'Demande par ICE')}</strong><small>${escape(record.name)} · ${escape(record.email)}</small>${record.ice ? `<small>ICE ${escape(record.ice)}</small>` : ''}`,
                    `${(record.margin / 100).toLocaleString('fr')} %`,
                    `<span class="admin-tag${record.pending ? ' admin-tag--pending' : ''}">${record.pending ? 'En attente' : record.enabled ? 'Actif' : 'Suspendu'}</span>`,
                ];
            } else if (resource === 'documents') {
                columns = [
                    `<strong>${escape(record.name)}</strong><small>${escape(record.path)}</small>`,
                    record.kind === 'project' ? 'Réalisation' : 'Actualité',
                    `<span class="admin-tag">${record.published === false ? 'Brouillon' : 'Publié'}</span>`,
                ];
            } else {
                columns = [
                    `<strong>Demande n°${record.id}</strong><small>${escape(record.company)} · ${escape(record.email)}</small>`,
                    escape(day(record.created)),
                    escape(money(record.total, record.currency)),
                    `<span class="admin-tag">${statuses[record.status]}</span>`,
                ];
            }
            const action = resource === 'clients' && record.pending ? 'Examiner' : resource === 'quotes' ? 'Ouvrir' : 'Modifier';
            return `<tr>${columns.map((column) => `<td>${column}</td>`).join('')}<td><button type="button" class="admin-secondary" data-edit="${index}">${action}</button></td></tr>`;
        });
        const labels = {
            products: ['Article', 'Référence', 'Coût HT', 'Disponibilité'],
            clients: ['Établissement', 'Marge', 'Accès'],
            documents: ['Publication', 'Type', 'Statut'],
            quotes: ['Demande', 'Date', 'Montant saisi HT', 'État'],
        }[resource];
        target.innerHTML = rows.length
            ? `<div class="admin-table-scroll"><table><thead><tr>${labels.map((label) => `<th scope="col">${label}</th>`).join('')}<th scope="col">Action</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
            : '<p class="admin-empty">Aucun résultat pour cette recherche.</p>';
        content.querySelector('[data-pagination]').innerHTML = `<span>${matches.length} résultat(s)</span><div>
            <button class="admin-secondary" type="button" data-page="-1" ${page === 0 ? 'disabled' : ''}>Précédent</button>
            <span>${page + 1} / ${last + 1}</span>
            <button class="admin-secondary" type="button" data-page="1" ${page === last ? 'disabled' : ''}>Suivant</button></div>`;
    };

    const render = () => {
        if (resource === 'overview') {
            const stats = [
                ['products', 'Articles au catalogue', data.products], ['clients', 'Comptes clients', data.clients],
                ['quotes', 'Devis à traiter', data.requests], ['documents', 'Publications', data.documents],
            ];
            content.innerHTML = `<div class="admin-overview">${stats.map(([target, label, count]) => `<a class="admin-card admin-stat" href="#${target}"><strong>${count}</strong><span>${label}</span></a>`).join('')}</div>
                <section class="admin-card admin-quick"><h2>Gérer le site</h2><p>Actualisez le catalogue ou adaptez les textes et l’identité visuelle.</p><div><a class="admin-primary" href="#products">Gérer les articles</a><a class="admin-secondary" href="#settings">Modifier les contenus</a></div></section>`;
        } else if (resource === 'media') {
            content.innerHTML = `<form class="admin-card admin-upload" data-upload><label>Importer un fichier <input name="file" type="file" required accept="image/png,image/jpeg,image/webp,application/pdf,video/mp4"></label><button class="admin-primary" type="submit">Importer</button></form>
                <div class="admin-media-grid">${data.items.map((item) => `<article class="admin-card"><div class="admin-media-preview">${item.type.startsWith('image/') ? `<img src="${escape(item.path)}" alt="" loading="lazy">` : `<span>${item.type === 'application/pdf' ? 'PDF' : 'MP4'}</span>`}</div><strong>${escape(item.name)}</strong><label>Adresse du média <input readonly value="${escape(item.path)}"></label><a class="admin-secondary" href="${escape(item.path)}" target="_blank" rel="noopener">Ouvrir</a></article>`).join('')}</div>
                ${data.items.length ? '' : '<p class="admin-card">Les fichiers importés apparaîtront ici.</p>'}`;
        } else if (resource === 'settings') {
            content.innerHTML = `<div class="admin-settings">${Object.entries(data.groups).map(([group, fields], index) => {
                const items = Object.entries(fields).map(([key, [label, , type]]) => {
                    const value = data.values[key];
                    if (type === 'textarea') return area(label, key, value);
                    if (type === 'font' || type === 'currency') return select(label, key, type === 'font' ? data.fonts : data.currencies, value);
                    if (type === 'color') return input(label, key, value, 'type="color"');
                    if (type === 'video') return input(label, key, value);
                    return input(label, key, value, type === 'email' ? 'type="email" required' : 'required');
                }).join('');
                return `<details class="admin-card" ${index === 0 ? 'open' : ''}><summary>${escape(group)}</summary><form data-settings-form data-group="${escape(group)}"><div class="admin-form-grid">${items}</div><button type="submit" class="admin-primary">Enregistrer ce groupe</button></form></details>`;
            }).join('')}</div>`;
        } else {
            content.innerHTML = '<section class="admin-card admin-list"><div class="admin-list-head"><label>Rechercher <input type="search" data-admin-search placeholder="Nom, référence ou e-mail…"></label></div><div data-records></div><div class="admin-pagination" data-pagination></div></section>';
            renderRows();
        }
    };

    const load = async (target, reset = true) => {
        resource = target;
        if (reset) {
            page = 0;
            query = '';
        }
        const id = ++requestId;
        const [name, intro, action] = sections[target];
        title.textContent = name;
        description.textContent = intro;
        create.textContent = action || '';
        create.hidden = !action;
        root.querySelectorAll('[data-section]').forEach((link) => {
            if (link.dataset.section === target) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });
        content.setAttribute('aria-busy', 'true');
        content.innerHTML = '<p class="admin-card">Chargement des données…</p>';
        try {
            const result = await api(target);
            if (id !== requestId) return;
            data = result;
            render();
        } catch (error) {
            if (id === requestId) tell(error.message, true);
        } finally {
            if (id === requestId) content.setAttribute('aria-busy', 'false');
        }
    };

    const navigate = () => {
        const target = location.hash.slice(1);
        load(Object.hasOwn(sections, target) ? target : 'overview');
    };

    const openEditor = (record = {}) => {
        editing = record;
        editorError.textContent = '';
        editorSave.textContent = resource === 'clients' && record.pending ? 'Valider le compte' : 'Enregistrer';
        const identity = record.name || record.company || '';
        root.querySelector('[data-editor-title]').textContent = resource === 'quotes' ? `Demande n°${record.id}` : identity || create.textContent;
        root.querySelector('[data-editor-description]').textContent = resource === 'quotes' ? record.company : sections[resource][1];
        const fields = resource === 'quotes'
            ? `<div class="admin-field-wide"><p>${escape(record.name)} · ${escape(record.email)}</p><ul>${record.lines.map((item) => `<li>${item.quantity} × ${escape(item.name)}</li>`).join('')}</ul><p>${escape(record.message)}</p></div>${select('État de la demande', 'status', statuses, record.status)}`
            : editorFields(resource, record, data);
        const footer = record.path && ['products', 'documents'].includes(resource)
            ? `<div class="admin-editor-utilities admin-field-wide"><a href="${escape(record.path)}" target="_blank" rel="noopener">Voir la page publique</a><button type="button" class="admin-danger" data-delete>Supprimer</button></div>`
            : '';
        root.querySelector('[data-editor-fields]').innerHTML = `<div class="admin-form-grid">${fields}${footer}</div>`;
        dialog.showModal();
    };

    const saveEditor = async (payload) => {
        busy = true;
        editorSave.disabled = true;
        editorError.textContent = '';
        try {
            await api(resource, payload);
            dialog.close();
            tell(resource === 'clients' && editing.pending
                ? 'Compte validé. Le client peut se connecter.'
                : payload.action === 'delete' ? 'L’élément a été supprimé.' : 'Modifications enregistrées.');
            await load(resource);
        } catch (error) {
            editorError.textContent = error.message;
        } finally {
            busy = false;
            editorSave.disabled = false;
        }
    };

    window.addEventListener('hashchange', navigate);
    create.addEventListener('click', () => openEditor());
    dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
    root.addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.hasAttribute('data-editor-close') && !busy) dialog.close();
        if (button.hasAttribute('data-edit')) openEditor(data.items[Number(button.dataset.edit)]);
        if (button.hasAttribute('data-page')) {
            page += Number(button.dataset.page);
            renderRows();
        }
        if (button.hasAttribute('data-delete') && !busy) {
            if (button.dataset.confirm !== 'true') {
                button.dataset.confirm = 'true';
                button.textContent = 'Confirmer la suppression';
            } else {
                saveEditor({ action: 'delete', path: editing.path });
            }
        }
    });

    content.addEventListener('input', (event) => {
        if (event.target.matches('[data-admin-search]')) {
            query = event.target.value.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
            page = 0;
            renderRows();
        }
    });

    editor.addEventListener('submit', (event) => {
        event.preventDefault();
        if (busy) return;
        const values = new FormData(editor);
        const payload = Object.fromEntries(values);
        if (editing.path) payload.path = editing.path;
        if (editing.id) payload.id = editing.id;
        for (const flag of ['published', 'listed', 'enabled']) payload[flag] = values.has(flag);
        if (resource === 'clients' && editing.pending) payload.enabled = true;
        if (resource === 'products') payload.categories = values.getAll('categories');
        saveEditor(payload);
    });

    editor.addEventListener('change', async (event) => {
        const field = event.target;
        if (!field.matches('[data-inline-upload]') || !field.files[0] || busy) return;
        const status = editor.querySelector('[data-upload-status]');
        const payload = new FormData();
        payload.append('file', field.files[0]);
        editorSave.disabled = true;
        busy = true;
        status.textContent = 'Import en cours…';
        try {
            const { item } = await api('media', payload);
            if (item.type === 'video/mp4') {
                if (!editor.elements.video) throw new Error('Les publications utilisent des images. La vidéo est disponible dans la médiathèque.');
                editor.elements.video.value = item.path;
            } else {
                const document = item.type === 'application/pdf';
                const target = document ? editor.elements.files_text : editor.elements.gallery_text;
                if (!target) throw new Error('Les publications utilisent des images. Le PDF est disponible dans la médiathèque.');
                const line = document ? item.name.replace(/[|\r\n]+/g, ' ') + ' | ' + item.path : item.path;
                target.value = [target.value.trim(), line].filter(Boolean).join('\n');
            }
            status.textContent = 'Fichier ajouté à la fiche. Enregistrez pour le publier.';
        } catch (error) {
            status.textContent = error.message;
        } finally {
            busy = false;
            editorSave.disabled = false;
            field.value = '';
        }
    });

    content.addEventListener('submit', async (event) => {
        const form = event.target;
        if (!form.matches('[data-settings-form], [data-upload]')) return;
        event.preventDefault();
        const button = form.querySelector('button[type="submit"]');
        if (button.disabled) return;
        button.disabled = true;
        const values = new FormData(form);
        try {
            if (form.matches('[data-upload]')) {
                await api('media', values);
                tell('Fichier importé.');
                await load('media');
            } else {
                await api('settings', { group: form.dataset.group, values: Object.fromEntries(values) });
                tell('Ce groupe a été enregistré.');
            }
        } catch (error) {
            tell(error.message, true);
        } finally {
            button.disabled = false;
        }
    });

    navigate();
}
