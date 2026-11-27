const chapterStarts = [0, 0.15, 0.35, 0.55, 0.75, 0.98];
const stageWidth = 1448;
function drawPiece(piece, ratio) {
    const [a, b, x, d, e, y, g, h] = piece.projection;
    const t = piece.travel;
    // Linear interpolation in image coordinates keeps the source texture
    // attached to the moving part, including when the footboard turns.
    const transform = [
        1 + (a - 1) * t, d * t, 0, g * t / ratio,
        b * t, 1 + (e - 1) * t, 0, h * t / ratio,
        0, 0, 1, 0,
        x * t * ratio, (y * t + piece.drift) * ratio, 0, 1,
    ];
    piece.element.style.transform = 'matrix3d(' + transform.join(',') + ')';
}

function prepareScene(root, pin, images, gsap, ScrollTrigger) {
    const header = document.querySelector('[data-header]');
    const stage = root.querySelector('[data-stage]');
    const chapters = [...root.querySelectorAll('[data-chapter]')];
    const buttons = [...root.querySelectorAll('[data-jump]')];
    const progressBar = root.querySelector('[data-progress]');
    const progressFill = root.querySelector('[data-progress-fill]');
    let current = 0;

    const update = (progress) => {
        progressFill.style.transform = `scaleX(${progress})`;
        progressBar.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
        const active = chapterStarts.findLastIndex((start) => progress >= start);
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

    const timeline = gsap.timeline({
        defaults: { ease: 'sine.inOut' },
        paused: true,
        onUpdate: () => update(timeline.progress()),
    });

    const poses = images.map((element) => ({
        element,
        projection: JSON.parse(element.dataset.projection),
        travel: 0,
        drift: 0,
    }));
    let ratio = 1;
    poses.forEach((piece) => {
        const [start, end] = JSON.parse(piece.element.dataset.motion);
        const draw = () => drawPiece(piece, ratio);
        timeline
            .to(piece, { drift: -3.5, duration: 0.075, onUpdate: draw }, 0)
            .to(piece, { drift: 0, duration: 0.075, onUpdate: draw }, 0.075)
            .to(piece, { travel: 1, duration: end - start, onUpdate: draw }, start);
    });
    timeline.to({}, { duration: 1 }, 0);

    root.classList.add('has-motion');
    const fitStage = () => {
        const width = stage.getBoundingClientRect().width;
        if (width > 0) {
            ratio = width / stageWidth;
            poses.forEach((piece) => drawPiece(piece, ratio));
        }
    };
    const resize = new ResizeObserver(fitStage);
    resize.observe(stage);
    fitStage();

    const trigger = ScrollTrigger.create({
        trigger: pin,
        animation: timeline,
        start: () => `top top+=${Math.round(header.getBoundingClientRect().height)}`,
        end: () => `+=${Math.round(pin.getBoundingClientRect().height * 3)}`,
        pin: true,
        scrub: true,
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
        resize.disconnect();
        images.forEach((image) => image.style.removeProperty('transform'));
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
    const images = [...root.querySelectorAll('[data-stage] img[data-src]')];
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
                ...images.map((image) => {
                    image.src = image.dataset.src;
                    return image.decode();
                }),
            ]);
            if (motion.matches) {
                gsap.registerPlugin(ScrollTrigger);
                scene = gsap.context(() => prepareScene(root, pin, images, gsap, ScrollTrigger), pin);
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
