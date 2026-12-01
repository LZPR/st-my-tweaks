import { attributeName, splitTraits } from './plist-format.js';
import { markDuplicate, repeated } from './plist-duplicates.js';

const hoverDelay = 180;

function parts(row) {
    return (splitTraits(row.value) ?? [row.value]).map(value => value.trim()).filter(Boolean);
}

// Destination indices describe insertion slots before the source is removed.
export function moveItem(blocks, source, target) {
    const fromRows = blocks[source.block];
    const toRows = blocks[target.block];
    let from = fromRows;
    let to = toRows;
    let index = source.row;
    let slot = target.row;
    if (source.item !== undefined) {
        from = parts(fromRows[source.row]);
        to = fromRows === toRows && source.row === target.row ? from : parts(toRows[target.row]);
        index = source.item;
        slot = target.item ?? to.length;
    }
    if (from === to && slot > index) slot--;
    if (from === to && slot === index) return false;
    to.splice(slot, 0, from.splice(index, 1)[0]);
    if (source.item !== undefined) {
        fromRows[source.row].value = from.join(', ');
        toRows[target.row].value = to.join(', ');
    }
    return true;
}

export function sortView(blocks, display, move, unquote, sectionIndex) {
    const view = document.createElement('div');
    view.className = 'pl-sort';
    let selected, pointer, frame;
    const positions = new WeakMap();
    function control(label, position, kind, parent) {
        const el = document.createElement('button');
        el.type = 'button';
        el.textContent = label;
        el.className = 'pl-sort-' + kind;
        positions.set(el, position);
        parent.append(el);
        return el;
    }
    blocks.forEach((rows, block) => {
        const group = document.createElement('section');
        const title = document.createElement('h4');
        title.textContent = '片段 ' + (sectionIndex + 1);
        group.append(title);
        const names = rows.map(row => attributeName(row.appliedPrefix, row.name));
        const duplicates = repeated(names);
        rows.forEach((attribute, row) => {
            const line = document.createElement('div');
            line.className = 'pl-sort-row';
            const key = control(names[row] || '未命名属性', { block, row }, 'key', line);
            markDuplicate(key, duplicates.has(names[row]), '片段内属性重复');
            const values = document.createElement('div');
            values.className = 'pl-sort-values';
            positions.set(values, { block, row });
            const items = parts(attribute);
            const itemNames = items.map(unquote);
            const duplicateItems = repeated(itemNames);
            items.forEach((raw, item) => {
                const chip = control(display(raw) || '空参数', { block, row, item }, 'item', values);
                markDuplicate(chip, duplicateItems.has(itemNames[item]), '属性内参数重复');
            });
            const count = document.createElement('small');
            count.className = 'pl-sort-count';
            count.textContent = items.length + ' 个参数';
            values.append(count);
            line.append(values);
            group.append(line);
        });
        control('移至片段末尾', { block, row: rows.length }, 'end', group);
        view.append(group);
    });

    function select(el) {
        selected?.classList.remove('pl-picked');
        selected = el;
        el?.classList.add('pl-picked');
    }
    function destination(el, x, y) {
        if (!selected || !el || !view.contains(el)) return;
        const row = el.closest('.pl-sort-row');
        const source = positions.get(selected);
        let node = el.closest('button, .pl-sort-values');
        if (source.item === undefined && row) node = row.querySelector('.pl-sort-key');
        if (source.item !== undefined && row && !node) node = row.querySelector('.pl-sort-values');
        const position = positions.get(node);
        if (!position || (source.item !== undefined && node.classList.contains('pl-sort-end'))) return;
        const target = { ...position };
        const rect = (source.item === undefined && row ? row : node).getBoundingClientRect();
        let side = 'inside';
        if (source.item === undefined && row) {
            side = y > rect.top + rect.height / 2 ? 'after' : 'before';
            if (side === 'after') target.row++;
        } else if (target.item !== undefined) {
            const neighbors = Array.from(node.parentElement.children).filter(el =>
                el !== node && el !== selected && el.matches('.pl-sort-item, .pl-sort-slot') && el.offsetHeight);
            const horizontal = neighbors.some(el => Math.abs(el.offsetTop - node.offsetTop) < 2);
            const after = horizontal ? x > rect.left + rect.width / 2 : y > rect.top + rect.height / 2;
            side = after ? 'after' : 'before';
            if (side === 'after') target.item++;
        }
        return { node, target, side };
    }
    // Measure once before the preview reflows. Scroll changes the view origin, not the slots.
    function measureItemTargets() {
        const origin = view.getBoundingClientRect();
        function bounds(el) {
            const rect = el.getBoundingClientRect();
            return { left: rect.left - origin.left, top: rect.top - origin.top,
                right: rect.right - origin.left, bottom: rect.bottom - origin.top };
        }
        return Array.from(view.querySelectorAll('.pl-sort-row'), row => {
            const values = row.querySelector('.pl-sort-values');
            const lines = [];
            for (const node of values.querySelectorAll('.pl-sort-item')) {
                const card = { node, ...bounds(node) };
                let line = lines.at(-1);
                if (!line || Math.abs(line.top - card.top) > 1) {
                    line = { top: card.top, bottom: card.bottom, cards: [] };
                    lines.push(line);
                }
                line.bottom = Math.max(line.bottom, card.bottom);
                line.cards.push(card);
            }
            return { ...bounds(row), values, lines };
        });
    }
    function itemDestination(clientX, clientY) {
        const origin = view.getBoundingClientRect();
        const x = clientX - origin.left, y = clientY - origin.top;
        const row = pointer.targets.find(row => x >= row.left && x <= row.right && y >= row.top && y <= row.bottom);
        if (!row) return;
        const line = row.lines.find((line, i) => y < (line.bottom + (row.lines[i + 1]?.top ?? line.bottom)) / 2);
        if (!line) return { node: row.values, target: positions.get(row.values), side: 'inside' };
        const card = line.cards.find(card => x < (card.left + card.right) / 2) ?? line.cards.at(-1);
        const after = line.cards.length === 1 ? y > (line.top + line.bottom) / 2 : x >= (card.left + card.right) / 2;
        const target = { ...positions.get(card.node) };
        if (after) target.item++;
        return { node: card.node, target, side: after ? 'after' : 'before' };
    }
    function drop(hit) {
        const source = positions.get(selected);
        select(null);
        if (hit && moveItem(blocks, source, hit.target)) move(blocks, hit.target.block);
    }
    function hover(scrolled = false) {
        const { x, y } = pointer;
        if (!scrolled && x === pointer.lastX && y === pointer.lastY) return pointer.candidate && pointer.hit;
        pointer.lastX = x;
        pointer.lastY = y;
        const el = document.elementFromPoint(x, y);
        if (!pointer.targets && pointer.slot.contains(el)) {
            clearTimeout(pointer.timer);
            pointer.candidate = pointer.hit;
            return pointer.hit;
        }
        const hit = pointer.targets ? (view.contains(el) && itemDestination(x, y)) : destination(el, x, y);
        const target = hit?.target;
        const previous = pointer.candidate?.target;
        if (target?.block !== previous?.block || target?.row !== previous?.row || target?.item !== previous?.item) {
            clearTimeout(pointer.timer);
            pointer.candidate = hit;
            if (hit) pointer.timer = setTimeout(() => {
                if (view.isConnected) preview(hit);
            }, hoverDelay);
        }
        return hit && pointer.hit;
    }
    function preview(hit) {
        const isRow = positions.get(selected).item === undefined;
        const anchor = isRow ? hit.node.closest('.pl-sort-row') ?? hit.node : hit.node;
        let parent = anchor.parentElement;
        let before = hit.side === 'after' ? anchor.nextElementSibling : anchor;
        if (!isRow && hit.target.item === undefined) {
            parent = anchor.closest('.pl-sort-row').querySelector('.pl-sort-values');
            before = parent.querySelector('.pl-sort-count');
        }
        pointer.hit = hit;
        if (before === pointer.slot || (parent === pointer.slot.parentElement && before === pointer.slot.nextElementSibling)) return hit;
        const cards = Array.from(view.querySelectorAll(isRow ? '.pl-sort-row' : '.pl-sort-item'))
            .filter(card => card.offsetHeight && !card.classList.contains('pl-drag-preview'));
        const old = cards.map(card => card.getBoundingClientRect());
        parent.insertBefore(pointer.slot, before);
        cards.forEach((card, i) => {
            card.getAnimations().forEach(animation => animation.cancel());
            const rect = card.getBoundingClientRect();
            const dx = old[i].left - rect.left, dy = old[i].top - rect.top;
            if ((dx || dy) && !matchMedia('(prefers-reduced-motion: reduce)').matches)
                card.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }],
                    { duration: 150, easing: 'ease-out' });
        });
        return hit;
    }
    function scroll() {
        if (!view.isConnected || !pointer?.dragging) return;
        for (let el = view.parentElement; el; el = el.parentElement) {
            if (el.scrollHeight <= el.clientHeight || !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
            const rect = el.getBoundingClientRect();
            const previous = el.scrollTop;
            if (pointer.y < rect.top + 36) el.scrollTop -= 12;
            if (pointer.y > rect.bottom - 36) el.scrollTop += 12;
            if (el.scrollTop !== previous) hover(true);
            break;
        }
        frame = requestAnimationFrame(scroll);
    }
    view.addEventListener('pointerdown', event => {
        const el = event.target.closest('.pl-sort-key, .pl-sort-item');
        if (!el || !event.isPrimary || event.button !== 0) return;
        pointer = { el, x: event.clientX, y: event.clientY, id: event.pointerId };
        el.setPointerCapture(event.pointerId);
    });
    view.addEventListener('pointermove', event => {
        if (!pointer || pointer.id !== event.pointerId) return;
        if (!pointer.dragging) {
            if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 5) return;
            select(pointer.el);
            pointer.dragging = true;
            if (positions.get(pointer.el).item !== undefined) pointer.targets = measureItemTargets();
            const rect = pointer.el.getBoundingClientRect();
            pointer.ghost = pointer.el.cloneNode(true);
            pointer.ghost.classList.add('pl-drag-preview');
            pointer.ghost.inert = true;
            pointer.ghost.style.width = rect.width + 'px';
            pointer.offsetX = pointer.x - rect.left;
            pointer.offsetY = pointer.y - rect.top;
            view.append(pointer.ghost);
            if (positions.get(pointer.el).item === undefined)
                pointer.el.parentElement.classList.add('pl-drag-folded');
            pointer.source = positions.get(pointer.el).item === undefined ? pointer.el.parentElement : pointer.el;
            pointer.slot = document.createElement('div');
            pointer.slot.className = 'pl-sort-slot';
            const bounds = pointer.source.getBoundingClientRect();
            pointer.slot.style.height = bounds.height + 'px';
            if (pointer.source === pointer.el) pointer.slot.style.width = bounds.width + 'px';
            pointer.source.before(pointer.slot);
            pointer.source.classList.add('pl-sort-drag-source');
            frame = requestAnimationFrame(scroll);
        }
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.ghost.style.transform = 'translate3d(' + (pointer.x - pointer.offsetX) + 'px, ' + (pointer.y - pointer.offsetY) + 'px, 0)';
        hover();
    });
    let skipClick = false;
    view.addEventListener('pointerup', event => {
        if (!pointer || pointer.id !== event.pointerId) return;
        if (pointer.dragging) {
            skipClick = true;
            pointer.x = event.clientX;
            pointer.y = event.clientY;
            drop(hover());
            setTimeout(() => { skipClick = false; }, 0);
        }
        endDrag();
    });
    function endDrag() {
        clearTimeout(pointer?.timer);
        pointer?.source?.classList.remove('pl-sort-drag-source');
        pointer?.slot?.remove();
        pointer?.ghost?.remove();
        pointer?.el.parentElement?.classList.remove('pl-drag-folded');
        pointer = undefined;
        cancelAnimationFrame(frame);
    }
    view.addEventListener('lostpointercapture', () => {
        if (pointer?.dragging) select(null);
        endDrag();
    });
    view.addEventListener('click', event => {
        if (skipClick) return;
        const el = event.target.closest('button');
        if (!selected) {
            if (el && !el.classList.contains('pl-sort-end')) select(el);
        } else if (el === selected) select(null);
        else drop(destination(event.target));
    });
    view.addEventListener('keydown', event => {
        if (event.key === 'Escape' && selected) {
            event.preventDefault();
            event.stopPropagation();
            endDrag();
            select(null);
        }
    });
    return view;
}
