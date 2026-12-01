function mountGallery(gallery) {
    const image = gallery.querySelector('[data-product-photo]');
    if (!image) return;
    const thumbs = [...gallery.querySelectorAll('[data-product-thumb]')];
    const dots = [...gallery.querySelectorAll('[data-gallery-dots] span')];
    const dialog = gallery.querySelector('[data-zoom-dialog]');
    const zoom = gallery.querySelector('[data-gallery-zoom]');
    const enlarged = dialog.querySelector('[data-zoom-image]');
    const positionLabel = gallery.querySelector('[data-gallery-position]');
    const rail = gallery.querySelector('[data-gallery-rail]');
    let current = 0;

    const updatePosition = () => {
        if (positionLabel) positionLabel.textContent = `Photo ${current + 1} sur ${thumbs.length}`;
    };
    const updateZoom = () => {
        enlarged.src = image.src;
        enlarged.alt = image.alt;
    };

    const show = (index) => {
        if (!thumbs.length) return;
        current = (index + thumbs.length) % thumbs.length;
        const item = thumbs[current];
        if (item.dataset.srcset) image.srcset = item.dataset.srcset;
        else image.removeAttribute('srcset');
        image.src = item.dataset.src;
        image.alt = item.dataset.alt;
        if (zoom instanceof HTMLAnchorElement) zoom.href = image.src;
        if (dialog.open) updateZoom();
        updatePosition();
        thumbs.forEach((thumb, position) => {
            if (position === current) thumb.setAttribute('aria-current', 'true');
            else thumb.removeAttribute('aria-current');
            dots[position]?.classList.toggle('is-current', position === current);
        });
        if (rail) {
            const frame = rail.getBoundingClientRect();
            const thumb = item.getBoundingClientRect();
            rail.scrollLeft += Math.max(0, thumb.right - frame.right) + Math.min(0, thumb.left - frame.left);
        }
    };

    thumbs.forEach((thumb, index) => thumb.addEventListener('click', (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        show(index);
    }));
    gallery.querySelectorAll('[data-direction]').forEach((button) => {
        button.addEventListener('click', () => show(current + Number(button.dataset.direction)));
    });
    gallery.addEventListener('keydown', (event) => {
        if (thumbs.length > 1 && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
            event.preventDefault();
            show(current + (event.key === 'ArrowLeft' ? -1 : 1));
        }
    });
    zoom.addEventListener('click', (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        updateZoom();
        dialog.showModal();
    });
    updatePosition();
    gallery.querySelectorAll('[data-gallery-action], [data-gallery-position]').forEach((element) => { element.hidden = false; });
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

async function commerceRequest(endpoint, payload, token) {
    const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token, Accept: 'application/json' },
        body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Impossible d’enregistrer la demande.');
    return data;
}

function basketRequest(payload, token) {
    return commerceRequest('/api/panier/', payload, token);
}

function updateCounter(count) {
    const label = `${count} ${count === 1 ? 'article' : 'articles'}`;
    document.querySelectorAll('[data-basket-count]').forEach((item) => { item.textContent = label; });
    document.querySelectorAll('[data-basket-link]').forEach((link) => {
        link.setAttribute('aria-label', 'Mon panier, ' + label);
    });
    document.querySelectorAll('[data-basket-badge]').forEach((badge) => {
        badge.hidden = count === 0;
        badge.textContent = count > 99 ? '99+' : String(count);
    });
}

function withBusy(form, action) {
    if (form.getAttribute('aria-busy') === 'true') return;
    form.setAttribute('aria-busy', 'true');
    action().finally(() => { form.removeAttribute('aria-busy'); });
}

function mountRegistration(wizard) {
    const entry = wizard.querySelector('[data-ice-entry]');
    const summary = wizard.querySelector('[data-company-summary]');
    const form = wizard.querySelector('[data-register]');
    const ice = entry.elements.ice;
    const search = entry.querySelector('button[type="submit"]');
    const iceError = entry.querySelector('[data-ice-error]');
    const progress = entry.querySelector('[data-ice-progress]');
    const progressTitle = progress.querySelector('[data-ice-progress-title]');
    const progressDetail = progress.querySelector('[data-ice-progress-detail]');
    const errorMessage = form.querySelector('[data-register-error]');
    const submit = form.querySelector('button[type="submit"]');
    const minimumLookupStageMs = 5000;

    function showPanel(panel) {
        for (const item of [entry, summary, form]) item.hidden = item !== panel;
        wizard.querySelectorAll('[data-registration-step]').forEach((step) => {
            if (step.dataset.registrationStep === (panel === form ? 'contact' : 'company')) {
                step.setAttribute('aria-current', 'step');
            } else {
                step.removeAttribute('aria-current');
            }
        });
        (panel.querySelector('h2[tabindex]') ?? ice).focus();
    }

    function showProgress(state, title, detail) {
        progress.dataset.state = state;
        progressTitle.textContent = title;
        progressDetail.textContent = detail;
        progress.hidden = false;
    }

    function reportIceError(message) {
        iceError.textContent = message;
        iceError.hidden = false;
    }

    async function requestCompany(number, action) {
        const [response] = await Promise.all([
            fetch(wizard.dataset.iceUrl, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': form.elements.token.value, Accept: 'application/json' },
                body: JSON.stringify({ ice: number, action }),
            }).catch(() => null),
            new Promise((resolve) => setTimeout(resolve, minimumLookupStageMs)),
        ]);
        const result = response ? await response.json().catch(() => ({})) : {};
        if (!response?.ok) throw new Error(result.error || 'La recherche a échoué. Réessayez dans un instant.');
        return result;
    }

    search.disabled = false;
    ice.addEventListener('input', () => { iceError.hidden = true; });
    entry.addEventListener('submit', (event) => {
        event.preventDefault();
        withBusy(entry, async () => {
            const number = ice.value.replace(/\s/g, '');
            if (!/^[0-9]{15}$/.test(number)) {
                reportIceError('Saisissez un ICE de 15 chiffres.');
                ice.focus();
                return;
            }
            iceError.hidden = true;
            search.disabled = true;
            ice.readOnly = true;
            showProgress('searching', 'Recherche en cours', 'Nous recherchons votre ICE dans Annuaire Sociétés.');
            try {
                const match = await requestCompany(number, 'search');
                if (match.found !== true) throw new Error('La recherche n’a renvoyé aucune fiche.');
                showProgress('found', 'Compte professionnel trouvé', 'Récupération des informations en cours…');
                const { company: profile } = await requestCompany(number, 'details');
                if (!profile?.company) throw new Error('La fiche est indisponible. Relancez la recherche.');
                const fields = { ...profile, ice: number };
                for (const field of summary.querySelectorAll('[data-company-field]')) {
                    const value = fields[field.dataset.companyField] || '';
                    field.querySelector('[readonly]').value = value;
                    field.hidden = !value;
                }
                form.elements.ice.value = number;
                form.querySelector('[data-selected-company]').textContent = profile.company;
                showPanel(summary);
            } catch (error) {
                reportIceError(error.message);
            } finally {
                progress.hidden = true;
                search.disabled = false;
                ice.readOnly = false;
            }
        });
    });

    wizard.querySelector('[data-ice-change]').addEventListener('click', () => showPanel(entry));
    wizard.querySelector('[data-registration-next]').addEventListener('click', () => showPanel(form));
    wizard.querySelector('[data-registration-back]').addEventListener('click', () => showPanel(summary));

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
                    showPanel(entry);
                    reportIceError(result.error);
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
                if (['order', 'quote'].includes(event.submitter?.value)) {
                    const selected = result.lines.find(({ path }) => path === form.dataset.product);
                    location.assign(selected?.unit == null ? '/panier/#demander-un-devis' : '/panier/#commander');
                    return;
                }
                status.textContent = 'Équipement ajouté au panier.';
            } catch (error) {
                status.textContent = error.message;
            }
        });
    });
}

function mountBasket(page, token) {
    const checkout = page.querySelector('[data-quote-form]');
    const status = page.querySelector('[data-shop-status]');
    const order = checkout.querySelector('[data-basket-order]');
    const quote = checkout.querySelector('[data-basket-quote]');
    let orderRevision = checkout.dataset.orderRevision;

    const refresh = (data) => {
        const formatter = new Intl.NumberFormat('fr', { style: 'currency', currency: data.currency });
        const percentFormatter = new Intl.NumberFormat('fr', { style: 'percent', maximumFractionDigits: 2 });
        const money = (amount) => formatter.format(amount / 100);
        const percentage = (rate) => percentFormatter.format(rate / 10000);
        page.querySelectorAll('[data-basket-line]').forEach((form) => {
            const line = data.lines.find((entry) => entry.path === form.dataset.path);
            if (!line) {
                form.remove();
                return;
            }
            form.elements.quantity.defaultValue = form.elements.quantity.value = String(line.quantity);
            form.querySelector('[data-basket-step="-1"]').disabled = line.quantity <= 1;
            form.querySelector('[data-basket-step="1"]').disabled = line.quantity >= 999;
            const onQuote = line.unit === null;
            const kind = form.querySelector('[data-basket-line-kind]');
            kind.textContent = onQuote ? 'Sur devis' : 'À commander';
            kind.classList.toggle('basket-line-kind--quote', onQuote);
            form.querySelector('[data-basket-line-price]').hidden = onQuote;
            const pricing = data.item_pricing[line.path];
            const clientDiscount = form.querySelector('[data-basket-client-discount]');
            clientDiscount.hidden = !pricing?.client_discount;
            clientDiscount.textContent = clientDiscount.hidden ? '' : 'Geste commercial −' + percentage(pricing.client_discount);
            const discount = form.querySelector('[data-basket-line-discount]');
            discount.hidden = !pricing?.discount;
            discount.textContent = discount.hidden ? '' : 'Remise produit −' + percentage(pricing.discount);
            const reference = form.querySelector('[data-basket-line-reference]');
            reference.hidden = pricing?.reference_ttc == null;
            form.querySelector('[data-basket-reference-ttc]').textContent = reference.hidden ? '' : money(pricing.reference_ttc) + ' TTC';
            form.querySelector('[data-basket-unit-ttc]').textContent = pricing ? money(pricing.current_ttc) + ' TTC' : '';
            form.querySelector('[data-basket-unit-ht]').textContent = onQuote ? '' : money(line.unit) + ' HT / unité';
            const subtotal = form.querySelector('[data-basket-subtotal]');
            subtotal.hidden = onQuote || line.quantity === 1;
            subtotal.textContent = subtotal.hidden ? '' : money(line.unit * line.quantity) + ' HT pour ' + line.quantity;
        });
        const empty = data.lines.length === 0;
        page.querySelector('[data-basket-empty]').hidden = !empty;
        page.querySelector('[data-basket-list-heading]').hidden = empty;
        checkout.hidden = empty;
        page.querySelector('[data-basket-order-summary]').hidden = !data.has_order;
        page.querySelector('[data-basket-quote-summary]').hidden = !data.pending;
        page.querySelector('[data-basket-total]').textContent = money(data.total);
        page.querySelector('[data-basket-tax]').textContent = money(data.tax);
        page.querySelector('[data-basket-tax-rate]').textContent = 'TVA ' + percentage(data.tax_rate);
        page.querySelector('[data-basket-total-reference]').hidden = data.reference_ttc == null;
        page.querySelector('[data-basket-total-reference-ttc]').textContent = data.reference_ttc == null ? '' : money(data.reference_ttc) + ' TTC';
        page.querySelector('[data-basket-total-discount]').hidden = !data.discount_ttc;
        page.querySelector('[data-basket-discount-ttc]').textContent = data.discount_ttc ? '−' + money(data.discount_ttc) : '';
        page.querySelector('[data-basket-total-ttc]').textContent = money(data.total + data.tax);
        if (order) order.disabled = !data.has_order;
        if (quote) quote.disabled = !data.pending;
        orderRevision = data.order_revision;
        updateCounter(data.count);
    };

    const update = (form, quantity) => withBusy(page, async () => {
        const input = form.elements.quantity;
        if (quantity === Number(input.defaultValue)) return;
        try {
            refresh(await basketRequest({ action: 'set', path: form.dataset.path, quantity }, token));
            status.dataset.state = 'success';
            status.textContent = 'Panier mis à jour.';
        } catch (error) {
            input.value = input.defaultValue;
            status.dataset.state = 'error';
            status.textContent = error.message;
        }
    });

    page.querySelectorAll('[data-basket-line]').forEach((form) => {
        const quantity = form.elements.quantity;
        const apply = () => {
            if (quantity.reportValidity()) update(form, quantity.valueAsNumber);
        };
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            apply();
        });
        quantity.addEventListener('change', apply);
        form.querySelectorAll('[data-basket-step]').forEach((button) => {
            button.addEventListener('click', () => {
                const current = Number(quantity.defaultValue);
                update(form, Math.max(1, Math.min(999, current + Number(button.dataset.basketStep))));
            });
        });
        form.querySelector('[data-basket-remove]').addEventListener('click', () => update(form, 0));
    });
    checkout.addEventListener('submit', (event) => {
        event.preventDefault();
        const action = event.submitter?.value;
        if (!['order', 'quote'].includes(action)) return;
        withBusy(page, async () => {
            status.dataset.state = 'pending';
            status.textContent = 'Enregistrement en cours…';
            try {
                const payload = action === 'order'
                    ? { action, order_revision: orderRevision }
                    : { action, message: checkout.elements.message.value };
                const result = await basketRequest(payload, token);
                refresh(result);
                const link = document.createElement('a');
                link.href = result.url;
                link.textContent = result.order ? `Consulter la commande n°${result.order}` : `Consulter la demande n°${result.quote}`;
                status.dataset.state = 'success';
                status.replaceChildren(result.order ? 'Votre commande a été enregistrée. ' : 'Votre demande a été enregistrée. ', link);
                status.focus();
            } catch (error) {
                status.dataset.state = 'error';
                status.textContent = error.message;
                status.focus();
            }
        });
    });
}

function mountQuoteAcceptance(form, token) {
    const status = form.querySelector('[role=status]');
    const button = form.querySelector('button[type=submit]');
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        withBusy(form, async () => {
            status.textContent = 'Création de la commande…';
            button.disabled = true;
            try {
                const result = await commerceRequest(form.action, { offer_version: Number(form.dataset.offerVersion) }, token);
                location.assign(result.url);
            } catch (error) {
                status.textContent = error.message;
                button.disabled = false;
            }
        });
    });
}

function mountProfile(form, token) {
    const status = form.querySelector('[data-profile-status]');
    const skip = form.querySelector('[data-profile-skip]');
    const welcome = form.closest('section').querySelector('[data-profile-welcome]');
    const panel = form.closest('[data-profile-panel]');
    const profileLink = document.querySelector('[data-profile-link]');
    const shipping = form.querySelector('[data-shipping-address]');
    const same = form.elements.same_address;
    if (location.hash === profileLink.hash) panel.open = true;
    profileLink.addEventListener('click', () => {
        panel.open = true;
        panel.querySelector('summary').focus({ preventScroll: true });
    });
    same.addEventListener('change', () => { shipping.disabled = same.checked; });

    const save = (payload) => withBusy(form, async () => {
        status.textContent = 'Enregistrement en cours…';
        const submit = form.querySelector('button[type="submit"]');
        submit.disabled = skip.disabled = true;
        try {
            const { profile } = await commerceRequest(form.action, payload, token);
            welcome.hidden = skip.hidden = true;
            if (payload.action !== 'skip') {
                document.querySelector('[data-profile-name]').textContent = profile.name;
                Object.entries(profile.contact).forEach(([name, value]) => {
                    if (form.elements[name]) form.elements[name].value = value;
                });
                same.checked = false;
                shipping.disabled = false;
            }
            status.textContent = payload.action === 'skip' ? 'Vous pouvez modifier vos coordonnées à tout moment.' : 'Vos coordonnées ont été enregistrées.';
        } catch (error) {
            status.textContent = error.message;
        } finally {
            submit.disabled = skip.disabled = false;
        }
    });
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        const payload = Object.fromEntries(new FormData(form));
        payload.same_address = same.checked;
        save(payload);
    });
    skip.addEventListener('click', () => save({ action: 'skip' }));
}

export function mountCommerce() {
    document.querySelectorAll('[data-registration]').forEach(mountRegistration);
    document.querySelectorAll('[data-product-gallery]').forEach(mountGallery);
    document.querySelectorAll('[data-product-details]').forEach(mountDetails);
    const token = document.body.dataset.commerceToken;
    document.querySelectorAll('[data-profile-form]').forEach((form) => mountProfile(form, token));
    document.querySelectorAll('[data-accept-quote]').forEach((form) => mountQuoteAcceptance(form, token));
    document.querySelectorAll('[data-basket-add]').forEach((form) => mountProductPurchase(form, token));
    const basket = document.querySelector('[data-basket-page]');
    if (basket) mountBasket(basket, token);
}
