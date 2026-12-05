export function mountAssembly(root) {
    const panels = [...root.querySelectorAll('[data-bed-chapter]')];
    const buttons = [...root.querySelectorAll('[data-bed-step]')];
    const visual = root.querySelector('[data-bed-visual]');
    const nav = root.querySelector('[data-bed-nav]');
    const focus = ['overview', 'back', 'wheel', 'mattress', 'trapeze', 'rail'];
    const motion = window.matchMedia('(min-width: 861px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)');
    let active = 0;
    let initialized = false;
    let ticking = false;

    function select(index) {
        if (index < 0 || index >= panels.length) return;
        if (initialized && index === active) return;
        initialized = true;
        active = index;
        panels.forEach((panel, i) => { panel.hidden = i !== index; });
        buttons.forEach((button, i) => {
            if (i === index) button.setAttribute('aria-current', 'step');
            else button.removeAttribute('aria-current');
        });
        visual.dataset.focus = focus[index];
    }

    function updateFromScroll() {
        ticking = false;
        if (!motion.matches) return;
        const bounds = root.getBoundingClientRect();
        if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) return;
        const start = window.innerHeight * 0.65;
        const distance = start + Math.min(bounds.height * 0.5, window.innerHeight * 0.5);
        const progress = Math.max(0, Math.min(1, (start - bounds.top) / distance));
        select(Math.min(panels.length - 1, Math.floor(progress * panels.length)));
    }

    buttons.forEach((button, index) => button.addEventListener('click', () => select(index)));
    window.addEventListener('scroll', () => {
        if (!ticking && motion.matches) {
            ticking = true;
            requestAnimationFrame(updateFromScroll);
        }
    }, { passive: true });
    motion.addEventListener('change', () => { if (motion.matches) updateFromScroll(); else select(active); });
    root.classList.add('bed-showcase-ready');
    nav.hidden = false;
    select(0);
    updateFromScroll();
}
