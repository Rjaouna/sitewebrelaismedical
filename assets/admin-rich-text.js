import { Editor, StarterKit, TableKit } from './lib/tiptap/editor.js';

const marks = [
    ['bold', 'Gras', '<strong>G</strong>', (chain) => chain.toggleBold()],
    ['italic', 'Italique', '<em>I</em>', (chain) => chain.toggleItalic()],
    ['underline', 'Souligné', '<u>S</u>', (chain) => chain.toggleUnderline()],
];
const blocks = [
    ['heading', 'Sous-titre', 'Titre', (chain) => chain.toggleHeading({ level: 2 })],
    ['bulletList', 'Liste à puces', 'Liste à puces', (chain) => chain.toggleBulletList()],
    ['orderedList', 'Liste numérotée', 'Liste numérotée', (chain) => chain.toggleOrderedList()],
];

export function mountRichText(field) {
    const textarea = field.querySelector('textarea');
    const host = field.querySelector('[data-rich-host]');
    const label = field.querySelector('label');
    const help = field.querySelector('small');
    const block = field.dataset.richFormat === 'block';
    const blockOptions = block ? {} : false;
    const tools = block ? [...marks, ...blocks] : marks;
    host.innerHTML = `<div class="admin-rich-toolbar" role="group" aria-label="Mise en forme">
        ${tools.map(([name, title, text]) => `<button type="button" data-rich-command="${name}" aria-label="${title}" title="${title}" aria-pressed="false">${text}</button>`).join('')}
        <button type="button" data-rich-link aria-expanded="false">Lien</button>
    </div>
    <div class="admin-rich-link" data-rich-link-panel hidden>
        <label for="${textarea.id}-url">Adresse du lien</label>
        <div><input id="${textarea.id}-url" type="text" placeholder="https://… ou /contact/">
            <button type="button" data-rich-apply>Appliquer</button><button type="button" data-rich-unlink>Retirer</button></div>
        <span role="status"></span>
    </div><div class="admin-rich-content" data-rich-content></div>`;

    const initial = document.createElement('div');
    initial.textContent = textarea.value;
    const editor = new Editor({
        element: host.querySelector('[data-rich-content]'),
        injectCSS: false,
        content: (textarea.value === textarea.defaultValue && field.dataset.richHtml) || '<p>' + initial.innerHTML.replace(/\r?\n/g, '<br>') + '</p>',
        extensions: [StarterKit.configure({
            link: { openOnClick: false, defaultProtocol: 'https', HTMLAttributes: { target: null, rel: null } },
            code: false, codeBlock: false, horizontalRule: false, trailingNode: false,
            heading: blockOptions, blockquote: blockOptions, bulletList: blockOptions, orderedList: blockOptions, listItem: blockOptions, listKeymap: blockOptions,
        }), ...(block ? [TableKit] : [])],
        editorProps: { attributes: {
            role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': label.id,
            ...(help ? { 'aria-describedby': help.id } : {}),
        } },
        onUpdate: ({ editor: updated }) => {
            const html = updated.getHTML();
            textarea.dataset.richValue = block ? html : html.replace(/<\/p><p>/g, '<br>').replace(/<\/?p>/g, '');
            textarea.value = updated.getText({ blockSeparator: '\n' });
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
        },
    });

    const toggleLink = host.querySelector('[data-rich-link]');
    const linkPanel = host.querySelector('[data-rich-link-panel]');
    const address = linkPanel.querySelector('input');
    const unlink = linkPanel.querySelector('[data-rich-unlink]');
    const status = linkPanel.querySelector('[role=status]');
    const showLink = (visible) => {
        toggleLink.setAttribute('aria-expanded', String(visible));
        linkPanel.hidden = !visible;
        if (visible) {
            address.value = editor.getAttributes('link').href || '';
            unlink.disabled = !editor.isActive('link');
            status.textContent = '';
            address.focus();
        }
    };
    const applyLink = () => {
        const href = address.value.trim();
        if (!/^(?:https?:\/\/[^\s]+|mailto:[^\s]+|tel:[^\s]+|\/(?!\/)[^\s]*|#[^\s]+)$/i.test(href) || href.includes('\\')) {
            status.textContent = 'Saisissez une adresse de lien valide.';
            return;
        }
        const command = editor.chain();
        if (editor.state.selection.empty && !editor.isActive('link')) {
            command.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run();
        } else {
            command.extendMarkRange('link').setLink({ href }).run();
        }
        showLink(false);
        editor.view.focus();
    };
    toggleLink.addEventListener('click', () => showLink(linkPanel.hidden));
    linkPanel.querySelector('[data-rich-apply]').addEventListener('click', applyLink);
    unlink.addEventListener('click', () => {
        editor.chain().extendMarkRange('link').unsetLink().run();
        showLink(false);
        editor.view.focus();
    });
    address.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        applyLink();
    });

    for (const [name, , , apply] of tools) {
        const button = host.querySelector(`[data-rich-command="${name}"]`);
        button.addEventListener('click', () => {
            apply(editor.chain()).run();
            editor.view.focus();
        });
        editor.on('transaction', () => button.setAttribute('aria-pressed', String(editor.isActive(name, name === 'heading' ? { level: 2 } : undefined))));
    }
    label.addEventListener('click', (event) => {
        event.preventDefault();
        editor.view.focus();
    });
    textarea.hidden = true;
    host.hidden = false;

    return editor;
}
