import { isGenerating } from '../../../../../script.js';

export async function searchChats(avatar, query, signal) {
    const context = SillyTavern.getContext();
    const response = await fetch('/api/chats/search', {
        method: 'POST',
        headers: context.getRequestHeaders(),
        body: JSON.stringify({ avatar_url: avatar, group_id: null, query }),
        signal,
    });
    if (!response.ok) throw new Error('读取聊天失败，请重试。');
    const chats = await response.json();
    return chats.map(chat => ({ ...chat, date: context.timestampToMoment(chat.last_mes) }))
        .sort((a, b) => b.date - a.date);
}

function activeAvatar(context) {
    return context.groupId ? null : context.characters[context.characterId]?.avatar;
}

export async function switchChat(avatar, filename) {
    const live = () => SillyTavern.getContext();
    const context = live();
    if (isGenerating()) throw new Error('请等待生成结束后再切换聊天。');

    // Character indices can change while the browser is open.
    const index = context.characters.findIndex(character => character?.avatar === avatar);
    if (index < 0) throw new Error('找不到该角色，请重新选择。');
    if (activeAvatar(context) !== avatar) {
        await context.selectCharacterById(index, { switchMenu: false });
    }

    // ST can decline a switch while saving without throwing.
    const selected = live();
    if (activeAvatar(selected) !== avatar || isGenerating()) {
        throw new Error('暂时无法切换聊天，请稍后重试。');
    }
    if (selected.chatId !== filename) await selected.openCharacterChat(filename);
    const opened = live();
    if (activeAvatar(opened) !== avatar || opened.chatId !== filename) {
        throw new Error('未能打开所选聊天，请重新选择。');
    }
}
