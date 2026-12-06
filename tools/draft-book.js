import { saveSettings } from '../../../../../script.js';
import { uuidv4 } from '../../../../utils.js';

function bookDialog(context, config, updateConfig) {
    const notes = structuredClone(config.notes ?? []);
    const panel = document.createElement('div');
    panel.className = 'stmt-book';
    panel.innerHTML = `
        <div class="stmt-book-bar">
            <button type="button" class="menu_button stmt-book-toggle" aria-label="笔记列表" title="笔记列表">
                <i class="fa-solid fa-bars" aria-hidden="true"></i>
            </button>
            <h3>草稿簿</h3>
            <button type="button" class="menu_button stmt-book-new"><i class="fa-solid fa-plus" aria-hidden="true"></i>新建</button>
            <button type="button" class="menu_button stmt-book-delete"><i class="fa-solid fa-trash-can" aria-hidden="true"></i>删除</button>
        </div>
        <div class="stmt-book-layout">
            <nav aria-label="笔记列表"></nav>
            <div class="stmt-book-page">
                <input type="text" class="text_pole" placeholder="标题" aria-label="笔记标题">
                <textarea class="text_pole" placeholder="写下想记住的内容…" aria-label="笔记正文"></textarea>
            </div>
        </div>`;
    const toggle = panel.querySelector('.stmt-book-toggle');
    const add = panel.querySelector('.stmt-book-new');
    const remove = panel.querySelector('.stmt-book-delete');
    const list = panel.querySelector('nav');
    const title = panel.querySelector('input');
    const body = panel.querySelector('textarea');
    const narrow = matchMedia('(max-width: 640px)');
    let current;
    let changed = false;

    function persist() {
        changed = true;
        updateConfig({ notes, selectedNote: current?.id ?? null });
    }

    function expand(open) {
        list.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
    }

    function label(button, note) {
        button.firstElementChild.textContent = note.title.trim() || '无标题';
        button.lastElementChild.textContent = note.body.slice(0, 160).trim() || '暂无正文';
    }

    function select(note) {
        current = note;
        title.value = note?.title ?? '';
        body.value = note?.body ?? '';
        body.scrollTop = 0;
        renderList();
    }

    function renderList() {
        remove.disabled = !current;
        list.replaceChildren();
        if (!notes.length) list.textContent = '还没有笔记';
        for (const item of notes) {
            const button = document.createElement('button');
            button.type = 'button';
            button.append(document.createElement('strong'), document.createElement('small'));
            label(button, item);
            if (item === current) button.setAttribute('aria-current', 'true');
            button.onclick = () => {
                select(item);
                persist();
                if (narrow.matches) expand(false);
                title.focus();
            };
            list.append(button);
        }
    }

    function edit() {
        if (!current) {
            // Materialize a blank page only on first input. Keep focus and IME composition intact.
            current = { id: uuidv4(), title: '', body: '' };
            notes.unshift(current);
            renderList();
        }
        current.title = title.value;
        current.body = body.value;
        label(list.querySelector('[aria-current]'), current);
        persist();
    }

    title.oninput = body.oninput = edit;
    toggle.onclick = () => expand(list.hidden);
    add.onclick = () => {
        select(null);
        if (narrow.matches) expand(false);
        title.focus();
    };
    remove.onclick = async () => {
        const note = current;
        if (!note) return;
        const prompt = document.createElement('div');
        const name = note.title.trim() || '无标题';
        prompt.textContent = '删除「' + (name.length > 60 ? name.slice(0, 60) + '…' : name) + '」？';
        const result = await context.callGenericPopup(prompt, context.POPUP_TYPE.CONFIRM, '', {
            okButton: '删除', cancelButton: '取消', defaultResult: context.POPUP_RESULT.NEGATIVE,
        });
        if (result !== context.POPUP_RESULT.AFFIRMATIVE || current !== note) return;
        const index = notes.indexOf(note);
        notes.splice(index, 1);
        select(notes[index] ?? notes[index - 1]);
        persist();
    };
    select(notes.find(note => note.id === config.selectedNote) ?? notes[0]);
    expand(!narrow.matches);
    const popup = new context.Popup(panel, context.POPUP_TYPE.TEXT, '', {
        okButton: '关闭', leftAlign: true,
        onClosing: async () => {
            if (changed) await saveSettings();
            return true;
        },
    });
    const hint = document.createElement('small');
    hint.className = 'stmt-book-storage';
    hint.textContent = '笔记随当前账号自动保存';
    popup.buttonControls.prepend(hint);
    return popup;
}

export function createDraftBook(context, getConfig, updateConfig) {
    const entry = document.createElement('button');
    entry.type = 'button';
    entry.className = 'list-group-item stmt-route-entry stmt-book-entry';
    entry.innerHTML = '<i class="fa-solid fa-book-open fa-fw extensionsMenuExtensionButton" aria-hidden="true"></i><span>草稿簿</span>';
    entry.setAttribute('aria-haspopup', 'dialog');
    let popup;
    entry.onclick = async () => {
        if (popup) return;
        popup = bookDialog(context, getConfig(), updateConfig);
        try {
            await popup.show();
        } finally {
            popup = undefined;
        }
    };
    return {
        setVisible(visible) {
            if (!visible) entry.remove();
            else if (!entry.isConnected) document.querySelector('#extensionsMenu').append(entry);
        },
        dispose() {
            entry.remove();
            void popup?.completeNegative();
        },
    };
}
