import { menus, readMenu, layoutFor, watchMenus } from './custom-menu-layout.js';

function button(label, icon, action, compact = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'menu_button menu_button_icon';
    button.title = label;
    button.setAttribute('aria-label', label);
    const glyph = document.createElement('i');
    glyph.className = 'fa-solid fa-' + icon;
    button.append(glyph);
    if (!compact) button.append(label);
    button.onclick = action;
    return button;
}

function renderSettings(canvas, draft) {
    canvas.className = 'stmt-menu-editor';
    const tabs = document.createElement('div');
    const hint = document.createElement('small');
    hint.textContent = '拖动左侧手柄排序，或聚焦手柄后按 ↑ ↓ 移动。菜单项仍受原有显示条件限制。';
    const list = document.createElement('div');
    list.className = 'stmt-menu-list';
    const actions = document.createElement('div');
    let active = menus[0];

    function render() {
        const { key, selector } = active;
        for (const [index, tab] of Array.from(tabs.children).entries()) {
            tab.setAttribute('aria-pressed', String(active === menus[index]));
        }
        const menu = readMenu(document.querySelector(selector));
        const layout = layoutFor(menu, draft[key]);
        const save = () => { draft[key] = layout; };
        list.replaceChildren();
        layout.order.forEach((id, index) => {
            const item = menu.items.get(id);
            if (!item && id !== null) return;
            const label = item?.label ?? '分隔线';
            const row = document.createElement('div');
            row.className = 'stmt-menu-row';
            row.dataset.index = index;
            const grip = document.createElement('span');
            grip.className = 'fa-solid fa-grip-vertical stmt-menu-grip';
            grip.tabIndex = 0;
            grip.title = '移动' + label;
            grip.setAttribute('aria-label', grip.title);
            grip.onkeydown = event => {
                if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
                event.preventDefault();
                const next = event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
                if (!next) return;
                if (event.key === 'ArrowUp') next.before(row);
                else next.after(row);
                reorder();
                grip.focus();
            };
            const name = document.createElement('span');
            name.textContent = label;
            row.append(grip);
            if (item) {
                const icon = document.createElement('i');
                icon.className = item.icon || 'fa-solid fa-circle';
                const toggle = button('', 'eye', () => {
                    if (layout.hidden.includes(id)) layout.hidden = layout.hidden.filter(value => value !== id);
                    else layout.hidden.push(id);
                    save();
                    update();
                }, true);
                function update() {
                    const hidden = layout.hidden.includes(id);
                    row.classList.toggle('stmt-menu-muted', hidden);
                    toggle.firstChild.className = hidden ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
                    toggle.title = (hidden ? '显示' : '隐藏') + label;
                    toggle.setAttribute('aria-label', toggle.title);
                }
                update();
                row.append(icon, name, toggle);
            } else {
                const line = document.createElement('hr');
                row.append(name, line, button('删除分隔线', 'trash-can', () => {
                    layout.order.splice(Number(row.dataset.index), 1);
                    save();
                    render();
                }, true));
            }
            list.append(row);
        });

        function reorder() {
            const rows = [...list.children];
            const slots = rows.map(row => Number(row.dataset.index)).sort((a, b) => a - b);
            const values = rows.map(row => layout.order[row.dataset.index]);
            rows.forEach((row, i) => {
                layout.order[slots[i]] = values[i];
                row.dataset.index = slots[i];
            });
            save();
        }
        $(list).sortable({ handle: '.stmt-menu-grip', axis: 'y', update: reorder });
        actions.replaceChildren(
            button('添加分隔线', 'plus', () => {
                layout.order.push(null);
                save();
                render();
                list.scrollTop = list.scrollHeight;
                list.lastElementChild.firstChild.focus();
            }),
            button('恢复默认', 'rotate-left', () => {
                delete draft[key];
                render();
                list.scrollTop = 0;
            }),
        );
        actions.lastChild.title = '恢复当前菜单的默认顺序、可见性和分隔线';
    }

    for (const menu of menus) {
        tabs.append(button(menu.label, menu.key === 'options' ? 'bars' : 'wand-magic-sparkles', () => {
            active = menu;
            render();
            list.scrollTop = 0;
        }));
    }
    canvas.append(tabs, hint, list, actions);
    render();
}

let watcher;
export const customMenu = {
    id: 'customMenu',
    label: '自定义菜单',
    renderSettings,
    start(context, getConfig) {
        watcher = watchMenus(getConfig);
        return () => {
            watcher.clear();
            watcher = undefined;
        };
    },
    onSettingsChanged() {
        watcher?.refresh();
    },
};
