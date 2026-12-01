function mountGallery(gallery) {
    const image = gallery.querySelector('[data-product-photo]');
    if (!image) return;
    const thumbs = [...gallery.querySelectorAll('[data-product-thumb]')];
    const dots = [...gallery.querySelectorAll('[data-gallery-dots] span')];
    const dialog = gallery.querySelector('[data-zoom-dialog]');
    let current = 0;

    const show = (index) => {
        if (!thumbs.length) return;
        current = (index + thumbs.length) % thumbs.length;
        const item = thumbs[current];
        image.src = item.dataset.src;
        image.alt = item.dataset.alt;
        thumbs.forEach((thumb, position) => {
            if (position === current) thumb.setAttribute('aria-current', 'true');
            else thumb.removeAttribute('aria-current');
            dots[position]?.classList.toggle('is-current', position === current);
        });
    };

    thumbs.forEach((thumb, index) => thumb.addEventListener('click', () => show(index)));
    gallery.querySelectorAll('[data-direction]').forEach((button) => {
        button.addEventListener('click', () => show(current + Number(button.dataset.direction)));
    });
    gallery.addEventListener('keydown', (event) => {
        if (!dialog.open && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
            event.preventDefault();
            show(current + (event.key === 'ArrowLeft' ? -1 : 1));
        }
    });
    gallery.querySelector('[data-gallery-zoom]').addEventListener('click', () => {
        const enlarged = dialog.querySelector('[data-zoom-image]');
        enlarged.src = image.currentSrc;
        enlarged.alt = image.alt;
        dialog.showModal();
    });
}

function mountDetails(details) {
    const tabs = [...details.querySelectorAll('[data-product-tabs] a')];
    const panels = [...details.querySelectorAll('[data-product-panel]')];
    details.querySelector('[data-product-tabs]').setAttribute('role', 'tablist');
    tabs.forEach((tab, index) => {
        tab.id = 'product-tab-' + index;
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', panels[index].id);
        panels[index].setAttribute('role', 'tabpanel');
        panels[index].setAttribute('aria-labelledby', tab.id);
        panels[index].tabIndex = 0;
    });

    const choose = (active, focus = false) => {
        tabs.forEach((tab, index) => {
            tab.setAttribute('aria-selected', String(index === active));
            tab.tabIndex = index === active ? 0 : -1;
            panels[index].hidden = index !== active;
        });
        if (focus) tabs[active].focus();
    };

    tabs.forEach((tab, index) => {
        tab.addEventListener('click', (event) => {
            event.preventDefault();
            choose(index);
        });
        tab.addEventListener('keydown', (event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
                : (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
            choose(next, true);
        });
    });
    choose(Math.max(0, tabs.findIndex((tab) => tab.hash === location.hash)));
}

async function basketRequest(payload, token) {
    const response = await fetch('/api/panier/', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token, Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Impossible de mettre à jour le panier.');
    return data;
}

function updateCounter(count) {
    document.querySelectorAll('[data-basket-count]').forEach((item) => { item.textContent = String(count); });
}

function withBusy(form, action) {
    if (form.getAttribute('aria-busy') === 'true') return;
    form.setAttribute('aria-busy', 'true');
    action().finally(() => { form.removeAttribute('aria-busy'); });
}

function mountRegistration(wizard) {
    const search = wizard.querySelector('[data-ice-search]');
    const company = wizard.querySelector('[data-company-summary]');
    const form = wizard.querySelector('[data-register]');
    const ice = search.elements.ice;
    const lookup = search.querySelector('button[type="submit"]');
    const lookupError = search.querySelector('[data-ice-error]');
    const progress = search.querySelector('[data-ice-progress]');
    const progressTitle = progress.querySelector('[data-ice-progress-title]');
    const progressDetail = progress.querySelector('[data-ice-progress-detail]');
    const errorMessage = form.querySelector('[data-register-error]');
    const submit = form.querySelector('button[type="submit"]');
    const token = form.elements.token.value;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function showPanel(panel) {
        for (const item of [search, company, form]) item.hidden = item !== panel;
        wizard.querySelectorAll('[data-registration-step]').forEach((step) => {
            if (step.dataset.registrationStep === (panel === form ? 'contact' : 'company')) {
                step.setAttribute('aria-current', 'step');
            } else {
                step.removeAttribute('aria-current');
            }
        });
        (panel.querySelector('h2[tabindex]') ?? ice).focus();
    }

    function showLookupError(message) {
        lookupError.textContent = message;
        lookupError.hidden = false;
        lookupError.focus();
    }

    function showProgress(state, title, detail) {
        progress.dataset.state = state;
        progressTitle.textContent = title;
        progressDetail.textContent = detail;
        progress.hidden = false;
    }

    async function requestCompany(number, action) {
        const response = await fetch(wizard.dataset.iceUrl, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token, Accept: 'application/json' },
            body: JSON.stringify({ ice: number, action }),
        }).catch(() => null);
        const result = await response?.json().catch(() => ({}));
        if (!response?.ok) throw new Error(result?.error || 'La recherche a échoué. Réessayez dans un instant.');
        return result;
    }

    lookup.disabled = false;
    ice.addEventListener('input', () => {
        lookupError.hidden = true;
    });

    search.addEventListener('submit', (event) => {
        event.preventDefault();
        withBusy(search, async () => {
            const number = ice.value.replace(/\s/g, '');
            if (!/^[0-9]{15}$/.test(number)) {
                showLookupError('Saisissez un ICE de 15 chiffres.');
                return;
            }
            lookupError.hidden = true;
            lookup.disabled = true;
            ice.readOnly = true;
            showProgress('searching', 'Recherche en cours', 'Nous recherchons la fiche de votre établissement.');
            try {
                const found = await requestCompany(number, 'search');
                if (found.found !== true) throw new Error('Aucun établissement trouvé pour cet ICE.');
                showProgress('found', 'Compte professionnel trouvé', 'Récupération des informations en cours…');
                const transition = reducedMotion.matches ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, 550));
                const [{ company: details }] = await Promise.all([requestCompany(number, 'details'), transition]);
                if (!details?.company) throw new Error('La fiche entreprise est indisponible. Relancez la recherche.');
                const profile = { ...details, ice: number };
                for (const field of company.querySelectorAll('[data-company-field]')) {
                    const value = profile[field.dataset.companyField] || '';
                    field.querySelector('[readonly]').value = value;
                    field.hidden = !value;
                }
                form.elements.ice.value = number;
                form.querySelector('[data-selected-company]').textContent = details.company;
                showPanel(company);
            } catch (error) {
                showLookupError(error.message);
            } finally {
                progress.hidden = true;
                lookup.disabled = false;
                ice.readOnly = false;
            }
        });
    });

    wizard.querySelector('[data-ice-change]').addEventListener('click', () => showPanel(search));
    wizard.querySelector('[data-registration-next]').addEventListener('click', () => showPanel(form));
    wizard.querySelector('[data-registration-back]').addEventListener('click', () => showPanel(company));

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        withBusy(form, async () => {
            errorMessage.hidden = true;
            submit.disabled = true;
            try {
                const response = await fetch(form.action, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                    body: new FormData(form),
                });
                if (response.redirected) {
                    location.assign(response.url);
                    return;
                }
                const result = await response.json();
                if (response.ok && result.redirect) {
                    location.assign(result.redirect);
                    return;
                }
                if (response.status === 409) {
                    showPanel(search);
                    showLookupError(result.error);
                    return;
                }
                errorMessage.textContent = result.error || 'La demande n’a pas pu être envoyée.';
            } catch {
                errorMessage.textContent = 'L’envoi a échoué. Réessayez dans un instant.';
            } finally {
                submit.disabled = false;
            }
            errorMessage.hidden = false;
            errorMessage.focus();
        });
    });
}

function mountProductPurchase(form, token) {
    const quantity = form.elements.quantity;
    const status = form.querySelector('[data-shop-status]');
    form.querySelectorAll('[data-quantity]').forEach((button) => {
        button.addEventListener('click', () => {
            quantity.value = Math.max(1, Math.min(999, (Number(quantity.value) || 1) + Number(button.dataset.quantity)));
        });
    });
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        withBusy(form, async () => {
            status.textContent = '';
            try {
                const result = await basketRequest({ action: 'add', path: form.dataset.product, quantity: Number(quantity.value) }, token);
                updateCounter(result.count);
                if (event.submitter?.value === 'quote') {
                    location.assign('/panier/');
                    return;
                }
                status.textContent = 'Équipement ajouté au panier de devis.';
            } catch (error) {
                status.textContent = error.message;
            }
        });
    });
}

function mountBasket(page, token) {
    const quote = page.querySelector('[data-quote-form]');
    const status = quote.querySelector('[data-shop-status]');
    const submit = quote.querySelector('button[type="submit"]');

    const refresh = (data) => {
        const formatter = new Intl.NumberFormat('fr', { style: 'currency', currency: data.currency });
        page.querySelectorAll('[data-basket-line]').forEach((form) => {
            const line = data.lines.find((entry) => entry.path === form.dataset.path);
            if (!line) {
                form.remove();
                return;
            }
            form.elements.quantity.value = line.quantity;
            form.querySelector('.basket-unit').textContent = line.unit === null ? 'Sur devis' : formatter.format(line.unit / 100) + ' HT';
        });
        page.querySelector('[data-basket-empty]').hidden = data.lines.length > 0;
        page.querySelector('[data-total-label]').textContent = data.pending ? 'Sous-total indicatif HT' : 'Total indicatif HT';
        page.querySelector('[data-basket-total]').textContent = formatter.format(data.total / 100);
        page.querySelector('[data-basket-pending]').hidden = !data.pending;
        submit.disabled = data.lines.length === 0;
        updateCounter(data.count);
    };

    const update = (form, quantity) => withBusy(form, async () => {
        try {
            refresh(await basketRequest({ action: 'set', path: form.dataset.path, quantity }, token));
            status.textContent = 'Panier mis à jour.';
        } catch (error) {
            status.textContent = error.message;
        }
    });

    page.querySelectorAll('[data-basket-line]').forEach((form) => {
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            update(form, Number(form.elements.quantity.value));
        });
        form.querySelector('[data-basket-remove]').addEventListener('click', () => update(form, 0));
    });
    quote.addEventListener('submit', (event) => {
        event.preventDefault();
        withBusy(quote, async () => {
            try {
                const result = await basketRequest({ action: 'quote', message: quote.elements.message.value }, token);
                const link = document.createElement('a');
                link.href = '/compte/';
                link.textContent = `Consulter la demande n°${result.quote}`;
                status.replaceChildren('Votre demande a été enregistrée. ', link);
                page.querySelectorAll('[data-basket-line]').forEach((line) => line.remove());
                page.querySelector('[data-basket-empty]').hidden = false;
                page.querySelector('.basket-total').hidden = true;
                page.querySelector('[data-basket-pending]').hidden = true;
                quote.elements.message.disabled = true;
                submit.disabled = true;
                updateCounter(0);
            } catch (error) {
                status.textContent = error.message;
            }
        });
    });
}

export function mountCommerce() {
    document.querySelectorAll('[data-registration]').forEach(mountRegistration);
    document.querySelectorAll('[data-product-gallery]').forEach(mountGallery);
    document.querySelectorAll('[data-product-details]').forEach(mountDetails);
    const token = document.body.dataset.commerceToken;
    document.querySelectorAll('[data-basket-add]').forEach((form) => mountProductPurchase(form, token));
    const basket = document.querySelector('[data-basket-page]');
    if (basket) mountBasket(basket, token);
}
