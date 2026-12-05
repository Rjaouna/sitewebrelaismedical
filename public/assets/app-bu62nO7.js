import { mountCommerce } from './commerce.js';

const header = document.querySelector('[data-header]');

if (header) {
    const disclosures = Array.from(header.querySelectorAll('[data-nav-disclosure]'));
    const links = header.querySelector('.shop-nav-links');
    const active = links?.querySelector('[aria-current]');
    if (active && links.scrollWidth > links.clientWidth) {
        links.scrollLeft = Math.max(0, active.getBoundingClientRect().right - links.getBoundingClientRect().right);
    }
    function closeDisclosure(disclosure, restoreFocus = false) {
        disclosure.open = false;
        if (restoreFocus) {
            disclosure.querySelector('summary').focus();
        }
    }

    disclosures.forEach((disclosure) => {
        const close = disclosure.querySelector('[data-nav-close]');
        close.hidden = false;
        close.addEventListener('click', () => closeDisclosure(disclosure, true));
        disclosure.addEventListener('focusout', (event) => {
            if (disclosure.open && event.relatedTarget && !disclosure.contains(event.relatedTarget)) {
                closeDisclosure(disclosure);
            }
        });
    });
    document.addEventListener('click', (event) => {
        disclosures.forEach((disclosure) => {
            if (disclosure.open && !disclosure.contains(event.target)) {
                closeDisclosure(disclosure);
            }
        });
    });
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) {
            return;
        }
        const disclosure = disclosures.find((item) => item.open);
        if (disclosure) {
            event.preventDefault();
            closeDisclosure(disclosure, true);
        }
    });
    window.matchMedia('(max-width: 980px)').addEventListener('change', () => {
        disclosures.forEach((disclosure) => closeDisclosure(disclosure));
    });
}

const assembly = document.querySelector('[data-assembly]');
if (assembly) {
    import('./assembly.js').then(({ mountAssembly }) => mountAssembly(assembly));
}

const heroVideo = document.querySelector('.hero-video');
const heroVideoControl = document.querySelector('[data-hero-video-control]');

if (heroVideo && heroVideoControl) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let autoplayTimer;

    function updateVideoControl() {
        const playing = !heroVideo.paused;
        heroVideoControl.toggleAttribute('data-playing', playing);
        heroVideoControl.setAttribute('aria-label', playing ? 'Mettre en pause la vidéo de présentation' : 'Lire la vidéo de présentation');
    }

    function playHeroVideo() {
        if (!heroVideo.hasAttribute('src')) {
            heroVideo.src = heroVideo.dataset.src;
        }
        // Keep the manual control available when the browser blocks autoplay.
        heroVideo.play().catch(updateVideoControl);
    }

    heroVideo.muted = true;
    heroVideoControl.hidden = false;
    heroVideo.addEventListener('play', updateVideoControl);
    heroVideo.addEventListener('playing', () => { heroVideo.hidden = false; });
    heroVideo.addEventListener('pause', updateVideoControl);
    heroVideoControl.addEventListener('click', () => {
        clearTimeout(autoplayTimer);
        if (heroVideo.paused) {
            playHeroVideo();
        } else {
            heroVideo.pause();
        }
    });
    reducedMotion.addEventListener('change', () => {
        if (reducedMotion.matches) {
            heroVideo.pause();
        }
    });
    const scheduleAutoplay = () => {
        autoplayTimer = setTimeout(() => {
            const viewport = heroVideo.parentElement.getBoundingClientRect();
            if (!reducedMotion.matches && !navigator.connection?.saveData && !document.hidden && viewport.bottom > 0 && viewport.top < innerHeight) {
                playHeroVideo();
            }
        }, 1200);
    };
    if (document.readyState === 'complete') {
        scheduleAutoplay();
    } else {
        window.addEventListener('load', scheduleAutoplay, { once: true });
    }
}

document.querySelectorAll('[data-gallery]').forEach((gallery) => {
    const main = gallery.querySelector('[data-gallery-image]');
    gallery.addEventListener('click', (event) => {
        const choice = event.target.closest('[data-gallery-choice]');
        if (!choice || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
            return;
        }
        event.preventDefault();
        gallery.querySelector('[aria-current="true"]').removeAttribute('aria-current');
        choice.setAttribute('aria-current', 'true');
        main.src = choice.href;
    });
});

document.querySelectorAll('[data-contact-form]').forEach((form) => {
    const status = form.querySelector('[data-contact-status]');
    form.hidden = false;
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        const values = new FormData(form);
        const body = [
            'Nom : ' + values.get('name'),
            'E-mail : ' + values.get('email'),
            'Établissement : ' + values.get('organization'),
            '',
            values.get('message'),
        ].join('\r\n');
        const subject = values.get('subject').replace(/[\r\n]+/g, ' ').trim();
        const url = 'mailto:' + form.dataset.recipient + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
        status.textContent = 'Votre demande est prête à être envoyée depuis votre messagerie.';
        window.location.href = url;
    });
});

mountCommerce();

const admin = document.querySelector('[data-admin]');
if (admin) {
    import('./admin.js').then(({ mountAdmin }) => mountAdmin(admin));
}
