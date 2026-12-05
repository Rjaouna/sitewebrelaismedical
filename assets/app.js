import { mountCommerce } from './commerce.js';

const header = document.querySelector('[data-header]');

if (header) {
    const disclosures = Array.from(header.querySelectorAll('[data-nav-disclosure]'));
    const links = header.querySelector('.shop-nav-links');
    const menuToggle = document.querySelector('[data-mobile-menu-toggle]');
    const mobileMenu = window.matchMedia('(max-width: 820px)');
    if (menuToggle) {
        const setMobileMenu = (open, restoreFocus = false) => {
            header.toggleAttribute('data-mobile-open', open);
            menuToggle.setAttribute('aria-expanded', String(open));
            menuToggle.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
            if (!open) disclosures.forEach((disclosure) => { disclosure.open = false; });
            if (restoreFocus) menuToggle.focus();
        };
        header.setAttribute('data-mobile-ready', '');
        menuToggle.hidden = false;
        menuToggle.addEventListener('click', () => setMobileMenu(!header.hasAttribute('data-mobile-open')));
        document.addEventListener('click', (event) => {
            if (mobileMenu.matches && header.hasAttribute('data-mobile-open') && !header.contains(event.target) && !menuToggle.contains(event.target)) setMobileMenu(false);
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && mobileMenu.matches && header.hasAttribute('data-mobile-open') && !disclosures.some((disclosure) => disclosure.open)) {
                event.preventDefault();
                setMobileMenu(false, true);
            }
        });
        mobileMenu.addEventListener('change', () => setMobileMenu(false));
    }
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

const animatedHero = document.querySelector('.hero--video');
if (animatedHero && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const reveal = () => animatedHero.classList.add('is-revealing');
    if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) {
                reveal();
                observer.disconnect();
            }
        }, { threshold: 0.1 });
        observer.observe(animatedHero);
    } else {
        reveal();
    }
}

if (heroVideo && heroVideoControl) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    function updateVideoControl() {
        const playing = !heroVideo.paused;
        heroVideoControl.toggleAttribute('data-playing', playing);
        heroVideoControl.setAttribute('aria-label', playing ? 'Mettre en pause la vidéo de présentation' : 'Lire la vidéo de présentation');
    }

    function playHeroVideo() {
        if (!heroVideo.hasAttribute('src')) {
            heroVideo.src = heroVideo.dataset.src;
        }
        heroVideo.play().catch(updateVideoControl);
    }

    heroVideo.muted = true;
    heroVideoControl.hidden = false;
    heroVideo.addEventListener('play', updateVideoControl);
    heroVideo.addEventListener('playing', () => { heroVideo.hidden = false; });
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
