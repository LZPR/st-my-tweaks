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
    const entry = element('button', 'menu_button menu_button_icon', '浏览角色');
    entry.type = 'button';
    entry.prepend(element('i', 'fa-solid fa-users'));
    popup.querySelector('#newChatFromManageScreenButton').before(entry);

    const panel = element('section', 'stmt-chat-browser');
    panel.innerHTML = `
        <div class="flex-container alignitemscenter">
            <button type="button" class="menu_button menu_button_icon"><i class="fa-solid fa-arrow-left"></i><span></span></button>
            <strong></strong>
            <button type="button" class="stmt-browser-close opacity50p hoverglow fa-solid fa-circle-xmark fontsize120p" aria-label="关闭"></button>
        </div>
        <input type="search" class="text_pole" autocomplete="off">
        <div class="stmt-browser-list" aria-live="polite"></div>`;
    const [back, dismiss] = panel.querySelectorAll('button');
    const input = panel.querySelector('input');
    const list = panel.querySelector('.stmt-browser-list');
    let selected, filter = '', timer, request, busy = false;

    function cancelSearch() {
        clearTimeout(timer);
        request?.abort();
    }

    function reset() {
        cancelSearch();
        panel.remove();
        list.replaceChildren();
        selected = null;
        filter = '';
    }

    async function open(character, filename) {
        if (busy) return;
        busy = panel.inert = true;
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
            busy = panel.inert = false;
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
            if (!signal.aborted) list.textContent = '读取聊天失败，请返回重试。';
        }
    }

    function render(delay = 0) {
        cancelSearch();
        list.scrollTop = 0;
        if (selected) {
            list.textContent = '正在读取聊天…';
            request = new AbortController();
            timer = setTimeout(() => showChats(selected, input.value.trim(), request.signal), delay);
            return;
        }
        filter = input.value;
        const query = filter.trim().toLowerCase();
        const context = SillyTavern.getContext();
        const current = !context.groupId && context.characters[context.characterId]?.avatar;
        const characters = context.characters.filter(c => c?.avatar &&
            (c.name + ' ' + c.avatar).toLowerCase().includes(query));
        characters.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
        list.replaceChildren(...characters.map(character => {
            const active = character.avatar === current;
            const button = row(character, character.name, (active ? '当前角色 · ' : '') + character.avatar);
            button.onclick = () => active ? returnToManager() : show(character);
            return button;
        }));
        if (!characters.length) list.textContent = '没有匹配的角色';
    }

    function show(character) {
        selected = character;
        back.querySelector('span').textContent = character ? '角色列表' : '管理聊天文件';
        panel.querySelector('strong').textContent = character ? character.name + ' 的聊天' : '选择角色';
        input.placeholder = character ? '搜索聊天名称或内容' : '搜索角色名或头像文件名';
        input.setAttribute('aria-label', input.placeholder);
        input.value = character ? '' : filter;
        render();
        input.focus();
    }

    function returnToManager() {
        reset();
        entry.focus();
    }

    entry.onclick = () => {
        popup.append(panel);
        show(null);
    };
    back.onclick = () => selected ? show(null) : returnToManager();
    dismiss.onclick = () => close.click();
    input.oninput = () => render(200);

    // Prevent ST's drop-to-import handler from targeting the original chat.
    panel.ondrop = panel.ondragover = event => {
        event.preventDefault();
        event.stopPropagation();
    };
    const observer = new MutationObserver(() => {
        if (shadow.style.display === 'none') reset();
    });
    observer.observe(shadow, { attributes: true, attributeFilter: ['style'] });
    return () => {
        observer.disconnect();
        reset();
        entry.remove();
    };
}

export const chatBrowser = { id: 'chatBrowser', label: '跨角色管理聊天文件', start };
