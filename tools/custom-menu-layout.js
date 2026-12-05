export const menus = [
    { key: 'options', label: '选项', selector: '#options .options-content' },
    { key: 'extensions', label: '插件', selector: '#extensionsMenu' },
];

// Anonymous extension buttons may contain dynamic text. Store only a fingerprint.
function fingerprint(text) {
    let hash = 0;
    for (const char of text) hash = Math.imul(hash, 31) + char.codePointAt(0) | 0;
    return hash.toString(36);
}

export function readMenu(root) {
    const items = new Map();
    const order = [];
    const dividers = [];
    const counts = new Map();
    for (const child of root?.children ?? []) {
        const nodes = child.matches('.extension_container') ? child.children : [child];
        for (const node of nodes) {
            if (node.matches('.stmt-menu-divider, script, style, template')) continue;
            if (node.matches('hr')) {
                dividers.push(node);
                order.push(null);
                continue;
            }
            // ST also has a permanently hidden copy of the close-chat command.
            if (node.matches('#option_close_chat.displayNone') && root.querySelector('#option_close_chat:not(.displayNone)')) continue;
            const label = node.textContent.trim().replace(/\s+/g, ' ') || node.title || node.ariaLabel || node.id || child.id || '未命名菜单项';
            const icon = node.querySelector('i')?.className ?? '';
            const base = node.id || child.id || 'anon-' + fingerprint(node.querySelector('[data-i18n]')?.dataset.i18n || icon + label);
            const count = (counts.get(base) ?? 0) + 1;
            counts.set(base, count);
            const id = count === 1 ? base : base + ':' + count;
            items.set(id, { node, label, icon });
            order.push(id);
        }
    }
    return { items, order, dividers };
}

// Keep absent extensions in saved layouts so re-enabling them restores their positions.
export function layoutFor(menu, saved) {
    const order = saved ? [...saved.order] : [...menu.order];
    for (const id of menu.items.keys()) {
        if (!order.includes(id)) order.push(id);
    }
    return { order, hidden: [...(saved?.hidden ?? [])] };
}

export function watchMenus(getConfig) {
    const undo = [];
    const observer = new MutationObserver(refresh);
    function clear() {
        observer.disconnect();
        while (undo.length) undo.pop()();
    }
    function hide(node) {
        node.classList.add('stmt-menu-hidden');
        undo.push(() => node.classList.remove('stmt-menu-hidden'));
    }
    function refresh() {
        clear();
        for (const { key, selector } of menus) {
            const root = document.querySelector(selector);
            const saved = getConfig()[key];
            if (!saved) continue;
            if (!root) {
                // ST appends the wand menu to body during startup.
                observer.observe(document.body, { childList: true });
                continue;
            }
            const menu = readMenu(root);
            const { order, hidden } = layoutFor(menu, saved);
            root.classList.add('stmt-menu-ordered');
            undo.push(() => root.classList.remove('stmt-menu-ordered'));
            menu.dividers.forEach(hide);
            order.forEach((id, index) => {
                let node;
                if (id === null) {
                    node = document.createElement('hr');
                    node.className = 'stmt-menu-divider';
                    root.append(node);
                    undo.push(() => node.remove());
                } else {
                    node = menu.items.get(id)?.node;
                    if (!node) return;
                    if (hidden.includes(id)) hide(node);
                }
                node.style.setProperty('--stmt-menu-order', index);
                undo.push(() => node.style.removeProperty('--stmt-menu-order'));
            });
            observer.observe(root, { childList: true, subtree: true });
        }
    }
    refresh();
    return { refresh, clear };
}
