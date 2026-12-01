import { mountAssembly } from './assembly.js';

const menu = document.querySelector('[data-menu]');
const navigation = document.querySelector('[data-nav]');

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
document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        menu.focus();
    }
});
window.matchMedia('(min-width: 861px)').addEventListener('change', () => setMenu(false));

mountAssembly(document.querySelector('[data-assembly]'));
