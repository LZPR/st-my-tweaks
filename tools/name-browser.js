const collator = new Intl.Collator('zh-u-co-pinyin');
const initials = [...'ABCDEFGHJKLMNOPQRSTWXYZ'];
const surnameReadings = new Map(Object.entries({
    单: 'S', 解: 'X', 仇: 'Q', 区: 'O', 曾: 'Z', 查: 'Z', 朴: 'P', 尉迟: 'Y', 万俟: 'M', 长孙: 'Z',
}));

function surnameInitial(surname) {
    const [first] = surname.normalize('NFKC');
    if (surnameReadings.has(surname)) return surnameReadings.get(surname);
    if (/^[a-z]$/i.test(first)) return first.toUpperCase();
    if (!/\p{Script=Han}/u.test(first)) return '#';
    // ICU's pinyin collation uses U+FDD0 followed by the initial as an index boundary.
    return initials.findLast(letter => collator.compare('\uFDD0' + letter, first) <= 0) ?? '#';
}

export function nameIndex(library) {
    const bySurname = new Map(library.surnames.map(surname => [surname, new Set(library.unpaired)]));
    for (const { surname, name } of library.entries) bySurname.get(surname).add(name);
    const groups = new Map();
    for (const surname of [...bySurname.keys()].sort(collator.compare)) {
        const letter = surnameInitial(surname);
        if (!groups.has(letter)) groups.set(letter, new Set());
        const group = groups.get(letter);
        for (const name of [...bySurname.get(surname)].sort(collator.compare)) group.add(surname + name);
    }
    return [...groups].filter(([, names]) => names.size).sort(([a], [b]) => a.localeCompare(b, 'en'));
}

export function createNameBrowser(library, onPick, onBack) {
    const page = document.createElement('div');
    page.className = 'nf-browser';
    page.innerHTML = `<div class="nf-title-row"><h3 tabindex="-1">浏览全部姓名</h3><button type="button" class="nf-reset">返回筛选</button></div>
        <input class="text_pole" type="search" placeholder="搜索姓氏或名字" aria-label="搜索姓氏或名字">
        <div class="nf-directory"><div class="nf-results"></div><nav aria-label="姓氏首字母"></nav></div>
        <p class="nf-muted" role="status"></p>`;
    page.querySelector('.nf-reset').onclick = onBack;
    const search = page.querySelector('input');
    const list = page.querySelector('.nf-results');
    const rail = page.querySelector('nav');
    const status = page.querySelector('[role=status]');
    const index = nameIndex(library);
    function render() {
        const query = search.value.trim().toLowerCase();
        list.replaceChildren();
        rail.replaceChildren();
        let count = 0;
        for (const [letter, names] of index) {
            const matches = [...names].filter(name => name.toLowerCase().includes(query));
            if (!matches.length) continue;
            count += matches.length;
            const section = document.createElement('section');
            const heading = document.createElement('h4');
            heading.textContent = letter;
            const grid = document.createElement('div');
            grid.className = 'nf-options';
            for (const name of matches) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'nf-option';
                button.textContent = name;
                grid.append(button);
            }
            section.append(heading, grid);
            list.append(section);
            const jump = document.createElement('button');
            jump.type = 'button';
            jump.textContent = letter;
            jump.setAttribute('aria-label', `跳转到 ${letter} 组`);
            jump.onclick = () => {
                list.scrollTop += section.getBoundingClientRect().top - list.getBoundingClientRect().top;
                grid.firstElementChild.focus({ preventScroll: true });
            };
            rail.append(jump);
        }
        list.scrollTop = rail.scrollTop = 0;
        status.textContent = count ? `共 ${count} 个姓名` : '没有匹配的姓名';
    }
    list.onclick = event => {
        const button = event.target.closest('button');
        if (button) onPick(button.textContent);
    };
    search.oninput = render;
    render();
    return page;
}
