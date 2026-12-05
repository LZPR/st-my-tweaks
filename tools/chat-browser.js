import { searchChats, switchChat } from './chat-browser-data.js';

function element(tag, className, text = '') {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
}

function row(character, title, detail) {
    const button = element('button', 'stmt-browser-row');
    button.type = 'button';
    const avatar = element('span', 'avatar');
    const img = new Image();
    img.alt = '';
    img.loading = 'lazy';
    img.src = SillyTavern.getContext().getThumbnailUrl('avatar', character.avatar);
    avatar.append(img);
    const body = element('span', 'stmt-browser-body');
    body.append(element('strong', '', title), element('small', '', detail));
    button.append(avatar, body);
    return button;
}

function start() {
    const popup = document.querySelector('#select_chat_popup');
    const shadow = popup.parentElement;
    const close = popup.querySelector('#select_chat_cross');
    const sidebar = element('aside', 'stmt-browser-roles');
    sidebar.innerHTML = `
        <button type="button" class="menu_button menu_button_icon"><i class="fa-solid fa-comments"></i>当前聊天</button>
        <input type="search" class="text_pole" placeholder="搜索角色" aria-label="搜索角色名或头像文件名" autocomplete="off">
        <div class="stmt-browser-list"></div>`;
    const home = sidebar.querySelector('button');
    const filter = sidebar.querySelector('input');
    const roles = sidebar.querySelector('.stmt-browser-list');

    const panel = element('section', 'stmt-chat-browser');
    panel.innerHTML = `
        <div class="flex-container alignitemscenter">
            <strong></strong>
            <button type="button" class="stmt-browser-close opacity50p hoverglow fa-solid fa-circle-xmark fontsize120p" aria-label="关闭"></button>
        </div>
        <input type="search" class="text_pole" placeholder="搜索聊天名称或内容" aria-label="搜索聊天名称或内容" autocomplete="off">
        <div class="stmt-browser-list" aria-live="polite"></div>`;
    panel.querySelector('button').onclick = () => close.click();
    const input = panel.querySelector('input');
    const list = panel.querySelector('.stmt-browser-list');
    let selected, timer, request, busy = false;
    popup.prepend(sidebar);

    function cancelSearch() {
        clearTimeout(timer);
        request?.abort();
    }

    function reset() {
        cancelSearch();
        panel.remove();
        list.replaceChildren();
        selected = null;
    }

    async function open(character, filename) {
        if (busy) return;
        busy = sidebar.inert = panel.inert = true;
        const previous = SillyTavern.getContext();
        try {
            await switchChat(character.avatar, filename);
            close.click();
        } catch (error) {
            toastr.error(error.message || '无法打开聊天。');
            // The native list still belongs to the original character.
            const current = SillyTavern.getContext();
            if (current.characterId !== previous.characterId || current.groupId !== previous.groupId) close.click();
        } finally {
            busy = sidebar.inert = panel.inert = false;
        }
    }

    async function showChats(character, query, signal) {
        try {
            const chats = await searchChats(character.avatar, query, signal);
            if (signal.aborted) return;
            list.replaceChildren(...chats.map(chat => {
                const detail = [chat.date.format('lll'), chat.file_size, chat.message_count + ' 条消息'].filter(Boolean);
                const button = row(character, chat.file_name, detail.join(' · '));
                button.lastChild.append(element('span', 'stmt-browser-preview', chat.preview_message));
                button.onclick = () => open(character, chat.file_name);
                return button;
            }));
            if (!chats.length) list.textContent = query ? '没有匹配的聊天' : '该角色暂无聊天';
        } catch (error) {
            if (!signal.aborted) list.textContent = '读取聊天失败，请重新选择角色。';
        }
    }

    function loadChats(delay = 0) {
        cancelSearch();
        list.scrollTop = 0;
        list.textContent = '正在读取聊天…';
        request = new AbortController();
        const { signal } = request;
        const character = selected;
        timer = setTimeout(() => showChats(character, input.value.trim(), signal), delay);
    }

    function highlight() {
        const context = SillyTavern.getContext();
        const avatar = selected?.avatar ?? (!context.groupId && context.characters[context.characterId]?.avatar);
        home.setAttribute('aria-pressed', String(!selected));
        for (const button of roles.children) {
            button.setAttribute('aria-pressed', String(button.dataset.avatar === avatar));
        }
    }

    function select(character) {
        reset();
        const context = SillyTavern.getContext();
        if (character && (context.groupId || context.characters[context.characterId]?.avatar !== character.avatar)) {
            selected = character;
            panel.querySelector('strong').textContent = character.name + ' 的聊天';
            input.value = '';
            popup.append(panel);
            loadChats();
        }
        highlight();
    }

    function renderRoles() {
        const query = filter.value.trim().toLowerCase();
        const context = SillyTavern.getContext();
        const current = !context.groupId && context.characters[context.characterId]?.avatar;
        const characters = context.characters.filter(c => c?.avatar &&
            (c.name + ' ' + c.avatar).toLowerCase().includes(query));
        characters.sort((a, b) => Number(b.avatar === current) - Number(a.avatar === current)
            || a.name.localeCompare(b.name, 'zh-CN'));
        roles.replaceChildren(...characters.map(character => {
            const button = row(character, character.name, character.avatar);
            button.dataset.avatar = character.avatar;
            button.title = character.name + ' · ' + character.avatar;
            button.onclick = () => select(character);
            return button;
        }));
        if (!characters.length) roles.textContent = '没有匹配的角色';
        highlight();
    }

    home.onclick = () => select(null);
    filter.oninput = renderRoles;
    input.oninput = () => loadChats(200);

    function preventImport(event) {
        if (!selected) return;
        event.preventDefault();
        event.stopImmediatePropagation();
    }
    popup.addEventListener('drop', preventImport, true);
    popup.addEventListener('dragover', preventImport, true);

    let visible = false;
    function sync() {
        const shown = getComputedStyle(shadow).display !== 'none';
        if (shown === visible) return;
        visible = shown;
        reset();
        filter.value = '';
        roles.replaceChildren();
        if (shown) renderRoles();
    }
    const observer = new MutationObserver(sync);
    observer.observe(shadow, { attributes: true, attributeFilter: ['style', 'class'] });
    sync();
    return () => {
        observer.disconnect();
        popup.removeEventListener('drop', preventImport, true);
        popup.removeEventListener('dragover', preventImport, true);
        reset();
        sidebar.remove();
    };
}
export const chatBrowser = { id: 'chatBrowser', label: '跨角色管理聊天文件', start };
