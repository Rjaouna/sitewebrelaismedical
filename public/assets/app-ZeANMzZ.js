import { mountAssembly } from './assembly.js';
import { mountCommerce } from './commerce.js';

const menu = document.querySelector('[data-menu]');
const navigation = document.querySelector('[data-nav]');

if (menu && navigation) {
    function setMenu(open) {
        navigation.classList.toggle('is-open', open);
        menu.setAttribute('aria-expanded', String(open));
        menu.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    }

    menu.classList.add('is-ready');
    navigation.classList.add('has-toggle');
    menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
    navigation.addEventListener('click', (event) => {
        if (event.target.closest('a')) {
            setMenu(false);
        }
    });
    document.addEventListener('click', (event) => {
        document.querySelectorAll('[data-nav-disclosure][open]').forEach((disclosure) => {
            if (!disclosure.contains(event.target)) {
                disclosure.open = false;
            }
        });
    });
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') {
            return;
        }
        const disclosure = event.target.closest('[data-nav-disclosure][open]');
        if (disclosure) {
            disclosure.open = false;
            disclosure.querySelector('summary').focus();
        } else if (menu.getAttribute('aria-expanded') === 'true') {
            setMenu(false);
            menu.focus();
        }
    });
    window.matchMedia('(min-width: 981px)').addEventListener('change', () => setMenu(false));
}

const assembly = document.querySelector('[data-assembly]');
if (assembly) {
    mountAssembly(assembly);
}

const heroVideo = document.querySelector('.hero-video');
const heroVideoControl = document.querySelector('[data-hero-video-control]');

if (heroVideo && heroVideoControl) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    function updateVideoControl() {
        const playing = !heroVideo.paused;
        heroVideoControl.toggleAttribute('data-playing', playing);
        heroVideoControl.setAttribute('aria-label', playing ? 'Mettre en pause la vidéo de fond' : 'Lire la vidéo de fond');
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
    heroVideo.addEventListener('pause', updateVideoControl);
    heroVideoControl.addEventListener('click', () => {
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
    if (!reducedMotion.matches) {
        playHeroVideo();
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
