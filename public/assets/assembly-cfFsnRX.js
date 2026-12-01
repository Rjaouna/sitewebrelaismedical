const chapterStarts = [0, 0.15, 0.35, 0.55, 0.75, 0.90];
const chapterFade = 0.018;

function prepareScene(root, pin, pieces, gsap, ScrollTrigger) {
    const header = document.querySelector('[data-header]');
    const chapters = [...root.querySelectorAll('[data-chapter]')];
    const buttons = [...root.querySelectorAll('[data-jump]')];
    const progressBar = root.querySelector('[data-progress]');
    const progressFill = root.querySelector('[data-progress-fill]');
    const shadow = root.querySelector('[data-shadow]');
    const components = root.querySelector('[data-components]');
    const finalPhoto = root.querySelector('[data-final-photo]');
    let current = 0;

    const update = (progress) => {
        progressFill.style.transform = `scaleX(${progress})`;
        progressBar.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
        const active = chapterStarts.findLastIndex((start) => progress >= start);
        const fadeIn = active === 0 ? 1 : (progress - chapterStarts[active]) / chapterFade;
        const nextStart = chapterStarts[active + 1];
        const fadeOut = nextStart === undefined ? 1 : (nextStart - progress) / chapterFade;
        chapters[active].style.setProperty('--chapter-opacity', Math.min(1, fadeIn, fadeOut));
        if (active === current) {
            return;
        }

        const focusWasInChapter = chapters[current].contains(document.activeElement);
        chapters[current].classList.remove('is-current');
        chapters[current].setAttribute('aria-hidden', 'true');
        chapters[current].inert = true;
        buttons[current].removeAttribute('aria-current');

        current = active;
        chapters[current].classList.add('is-current');
        chapters[current].removeAttribute('aria-hidden');
        chapters[current].inert = false;
        buttons[current].setAttribute('aria-current', 'step');

        if (focusWasInChapter) {
            buttons[current].focus({ preventScroll: true });
        }
    };

    root.classList.add('has-motion');
    const timeline = gsap.timeline({
        defaults: { ease: 'sine.inOut' },
        paused: true,
        onUpdate: () => update(timeline.progress()),
    });

    pieces.forEach((piece) => {
        const [x, y, scale, rotation, start, end, drift] = JSON.parse(piece.dataset.motion);
        if (piece.hasAttribute('data-rear')) {
            timeline.fromTo(piece, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.05 }, start);
        }
        timeline
            .to(piece, { yPercent: drift, duration: 0.09 }, 0)
            .to(piece, { yPercent: 0, duration: 0.06 }, 0.09)
            .to(piece, { xPercent: x, yPercent: y, scale, rotation, duration: end - start }, start);
    });
    timeline.fromTo(shadow, { opacity: 0 }, { opacity: 1, duration: 0.47 }, 0.35);
    timeline.to(components, { autoAlpha: 0, duration: 0.018 }, 0.913);
    timeline.fromTo(finalPhoto, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.039 }, 0.931);
    timeline.to({}, { duration: 1 }, 0);

    const trigger = ScrollTrigger.create({
        trigger: pin,
        animation: timeline,
        start: () => `top top+=${Math.round(header.getBoundingClientRect().height)}`,
        end: () => `+=${Math.round(pin.getBoundingClientRect().height * 3)}`,
        pin: true,
        scrub: true,
        invalidateOnRefresh: true,
    });

    const controls = new AbortController();
    buttons.forEach((button) => {
        button.addEventListener('click', () => {
            const offset = (trigger.end - trigger.start) * Number(button.dataset.jump);
            window.scrollTo({ top: trigger.start + offset + 1, behavior: 'smooth' });
        }, { signal: controls.signal });
    });

    ScrollTrigger.refresh();

    return () => {
        controls.abort();
        update(0);
        root.classList.remove('has-motion');
    };
}

export function mountAssembly(root) {
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 440px)');
    if (navigator.connection?.saveData || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2)) {
        return;
    }

    const pin = root.querySelector('[data-pin]');
    const pieces = [...root.querySelectorAll('[data-src]')];
    let scene;
    let loading;

    async function enable() {
        if (!motion.matches || scene || loading) {
            return;
        }

        loading = true;
        try {
            const [{ gsap }, { ScrollTrigger }] = await Promise.all([
                import('gsap'),
                import('gsap/ScrollTrigger'),
                ...pieces.map((piece) => {
                    piece.src = piece.dataset.src;
                    return piece.decode();
                }),
            ]);
            if (motion.matches) {
                gsap.registerPlugin(ScrollTrigger);
                scene = gsap.context(() => prepareScene(root, pin, pieces, gsap, ScrollTrigger), pin);
            }
        } catch (error) {
            console.warn('Le lit assemblé reste disponible en image fixe.', error);
        } finally {
            loading = false;
        }
    }

    motion.addEventListener('change', () => {
        if (motion.matches) {
            enable();
        } else {
            scene?.revert();
            scene = undefined;
        }
    });

    if (location.hash === `#${root.id}`) {
        enable();
    } else if ('IntersectionObserver' in window) {
        const preload = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) {
                preload.disconnect();
                enable();
            }
        }, { rootMargin: '900px 0px' });
        preload.observe(root);
    } else {
        enable();
    }
}
