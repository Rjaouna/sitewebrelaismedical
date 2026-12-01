function mediaPreview(item, kind, miniature = false) {
    if (!item || (kind === 'video' && miniature)) {
        const message = document.createElement('span');
        message.textContent = item ? 'MP4' : kind === 'video' ? 'Aucune vidéo' : 'Aucune image';
        return message;
    }

    const preview = document.createElement(kind === 'video' ? 'video' : 'img');
    preview.src = item.url || item.path;
    if (kind === 'video') {
        preview.controls = true;
        preview.preload = 'metadata';
        preview.playsInline = true;
        preview.setAttribute('aria-label', 'Aperçu de la vidéo');
    } else {
        preview.alt = '';
        preview.loading = miniature ? 'lazy' : 'eager';
        preview.decoding = 'async';
    }

    return preview;
}

function mediaPicker(field, getLibrary, upload) {
    const value = field.querySelector('[data-picker-value]');
    const preview = field.querySelector('[data-picker-preview]');
    const name = field.querySelector('[data-picker-name]');
    const status = field.querySelector('[data-picker-status]');
    const fileInput = field.querySelector('[data-picker-upload]');
    const toggle = field.querySelector('[data-picker-library]');
    const panel = field.querySelector('[data-picker-panel]');
    const search = field.querySelector('[data-picker-search]');
    const results = field.querySelector('[data-picker-results]');
    const reset = field.querySelector('[data-picker-original]');
    const remove = field.querySelector('[data-picker-remove]');
    const { current, original } = JSON.parse(field.dataset.pickerMedia);
    const kind = field.dataset.mediaPicker;
    const matches = (item) => kind === 'video' ? item.type === 'video/mp4' : item.type.startsWith('image/');
    let items = [];
    let lastRequest = 0;

    const show = (selected) => {
        preview.replaceChildren(mediaPreview(selected, kind));
        name.textContent = selected ? (selected.path === original?.path ? 'Média d’origine' : selected.name) : value.value ? 'Média actuel introuvable' : '';
        reset.hidden = !original || value.value === original.path;
        if (remove) remove.hidden = value.value === '';
    };
    const choose = (selected) => {
        value.value = selected?.path ?? '';
        value.dispatchEvent(new Event('input', { bubbles: true }));
        show(selected);
        status.textContent = 'Choix modifié. Enregistrez pour le publier.';
    };
    const close = () => {
        panel.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus({ preventScroll: true });
    };
    const showMessage = (text) => {
        const message = document.createElement('p');
        message.className = 'admin-picker-message';
        message.setAttribute('role', 'status');
        message.textContent = text;
        results.replaceChildren(message);
    };
    const render = () => {
        const query = search.value.trim().toLocaleLowerCase('fr');
        const tiles = items.filter((item) => item.name.toLocaleLowerCase('fr').includes(query)).map((item) => {
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = 'admin-picker-tile';
            const visual = document.createElement('span');
            visual.className = 'admin-picker-tile-preview';
            visual.append(mediaPreview(item, kind, true));
            const label = document.createElement('span');
            label.textContent = item.name;
            tile.append(visual, label);
            tile.addEventListener('click', () => {
                choose(item);
                close();
            });
            return tile;
        });
        if (tiles.length) {
            results.replaceChildren(...tiles);
        } else {
            showMessage(query ? 'Aucun résultat pour cette recherche.' : 'Aucun fichier compatible dans la médiathèque.');
        }
    };

    toggle.addEventListener('click', async () => {
        if (!panel.hidden) {
            close();
            return;
        }
        panel.hidden = false;
        toggle.setAttribute('aria-expanded', 'true');
        search.value = '';
        search.focus({ preventScroll: true });
        showMessage('Chargement des médias…');
        const request = ++lastRequest;
        try {
            items = (await getLibrary()).filter(matches);
            if (request === lastRequest && !panel.hidden) render();
        } catch (error) {
            if (request === lastRequest && !panel.hidden) showMessage(error.message);
        }
    });
    search.addEventListener('input', render);
    field.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !panel.hidden) {
            event.preventDefault();
            close();
        }
    });
    reset.addEventListener('click', () => {
        choose(original);
        toggle.focus({ preventScroll: true });
    });
    remove?.addEventListener('click', () => {
        choose(null);
        toggle.focus({ preventScroll: true });
    });
    fileInput.addEventListener('change', async () => {
        const file = fileInput.files[0];
        if (!file) return;
        field.disabled = true;
        status.textContent = 'Import en cours…';
        try {
            choose(await upload(file, kind));
            panel.hidden = true;
            toggle.setAttribute('aria-expanded', 'false');
        } catch (error) {
            status.textContent = error.message;
        } finally {
            field.disabled = false;
            fileInput.value = '';
        }
    });
    show(current);
}

function destinationPicker(field) {
    const choice = field.querySelector('[data-destination-select]');
    const value = field.querySelector('[data-destination-value]');
    const custom = field.querySelector('[data-destination-custom]');
    const address = field.querySelector('[data-destination-url]');
    const sync = () => {
        value.value = choice.value === 'custom' ? address.value.trim() : choice.value;
        value.dispatchEvent(new Event('input', { bubbles: true }));
    };

    choice.addEventListener('change', () => {
        const personal = choice.value === 'custom';
        custom.hidden = address.disabled = !personal;
        address.required = personal;
        if (personal) address.focus();
        sync();
    });
    address.addEventListener('input', sync);
}

export function mountFieldPickers(form, { library, upload }) {
    let inventory;
    const getLibrary = () => {
        inventory ??= library().then(({ items }) => items).catch((error) => {
            inventory = null;
            throw error;
        });
        return inventory;
    };
    const add = async (file, kind) => {
        const item = await upload(file, kind);
        inventory = null;
        return item;
    };
    form.querySelectorAll('[data-media-picker]').forEach((field) => mediaPicker(field, getLibrary, add));
    form.querySelectorAll('[data-destination-picker]').forEach(destinationPicker);
}
