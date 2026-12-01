const chapterStarts = [0, 0.15, 0.35, 0.55, 0.75, 0.98];
const stageWidth = 1448;
const stageHeight = 1086;

function projectPoint(piece, x, y, progress) {
    const [a, b, offsetX, d, e, offsetY, g, h] = piece.projection;
    const depth = 1 + (g * x + h * y) * progress;
    return [
        piece.bounds[0] + (x + ((a - 1) * x + b * y + offsetX) * progress) / depth,
        piece.bounds[1] + (y + (d * x + (e - 1) * y + offsetY) * progress) / depth,
    ];
}

function preparePiece(track) {
    const exploded = track.querySelector('[data-exploded]');
    const mounted = track.querySelector('[data-mounted]');
    const element = exploded.firstElementChild;
    const piece = {
        element,
        exploded,
        mounted,
        projection: JSON.parse(element.dataset.projection),
        bounds: JSON.parse(element.dataset.bounds),
        travel: 0,
        drift: 0,
    };
    const [left, top, width, height] = piece.bounds;
    piece.corners = [[0, 0], [width, 0], [0, height], [width, height]];
    piece.center = [width / 2, height / 2];
    const end = projectPoint(piece, ...piece.center, 1);
    const dx = end[0] - (left + width / 2);
    const dy = end[1] - (top + height / 2);
    piece.end = end;
    // Joining along a tall piece keeps intersecting edges, such as the controller cable,
    // from briefly showing both profiles side by side.
    piece.axis = height > width * 2 || Math.abs(dy) > Math.abs(dx) ? 1 : 0;
    piece.leadingHigh = (piece.axis === 0 ? dx : dy) >= 0;
    piece.mountedBounds = mounted ? JSON.parse(mounted.firstElementChild.dataset.bounds) : null;
    return piece;
}

function drawSurfaces(piece, ratio) {
    const { axis, exploded, leadingHigh, mounted, mountedBounds, travel } = piece;
    const overlapStart = 0.7;
    exploded.hidden = travel >= 1;
    if (mounted) {
        mounted.hidden = travel <= overlapStart;
    }
    if (travel <= overlapStart || travel >= 1) {
        exploded.style.removeProperty('clip-path');
        mounted?.style.removeProperty('clip-path');
        mounted?.firstElementChild.style.removeProperty('transform');
        return;
    }

    const coordinates = piece.corners.map(([x, y]) => projectPoint(piece, x, y, travel)[axis]);
    if (mountedBounds) {
        const center = projectPoint(piece, ...piece.center, travel);
        const shift = center.map((coordinate, index) => coordinate - piece.end[index]);
        mounted.firstElementChild.style.transform = `translate(${shift[0] * ratio}px, ${shift[1] * ratio}px)`;
        const edge = mountedBounds[axis] + shift[axis];
        coordinates.push(edge, edge + mountedBounds[axis + 2]);
    }

    const fraction = (travel - overlapStart) / (1 - overlapStart);
    const low = Math.min(...coordinates) - 2;
    const high = Math.max(...coordinates) + 2;
    const split = leadingHigh ? high - (high - low) * fraction : low + (high - low) * fraction;
    const percentage = 100 * split / (axis === 0 ? stageWidth : stageHeight);
    const before = axis === 0 ? `inset(0 ${100 - percentage}% 0 0)` : `inset(0 0 ${100 - percentage}% 0)`;
    const after = axis === 0 ? `inset(0 0 0 ${percentage}%)` : `inset(${percentage}% 0 0 0)`;
    // The arriving face takes over along the direction of travel, with both faces fully opaque.
    exploded.style.clipPath = leadingHigh ? before : after;
    if (mounted) {
        mounted.style.clipPath = leadingHigh ? after : before;
    }
}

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
    drawSurfaces(piece, ratio);
}

function prepareScene(root, pin, gsap, ScrollTrigger) {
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

    const poses = [...stage.querySelectorAll('[data-track]')].map(preparePiece);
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
        poses.forEach((piece) => {
            piece.travel = 0;
            piece.drift = 0;
            drawPiece(piece, ratio);
        });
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
                scene = gsap.context(() => prepareScene(root, pin, gsap, ScrollTrigger), pin);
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
