function folderFor(message, context) {
    const source = message.source || {};
    if (source.type === 'group') {
        const group = context.groups?.find(item => String(item.id) === String(source.groupId));
        return {
            key: `group:${source.groupId || 'unknown'}`,
            label: source.groupName || group?.name || '그룹 채팅',
            icon: 'fa-user-group',
        };
    }
    const character = context.characters?.find(item => item.avatar === source.characterAvatar);
    return {
        key: `character:${source.characterAvatar || source.characterName || 'unknown'}`,
        label: source.characterName || character?.name || '알 수 없는 캐릭터',
        icon: 'fa-user',
    };
}

export function organizeSavedMessages(messages, context) {
    const recent = [...messages].sort((a, b) => Number(b.savedAt || 0) - Number(a.savedAt || 0));
    const map = new Map();
    for (const message of recent) {
        const folder = folderFor(message, context);
        if (!map.has(folder.key)) map.set(folder.key, { ...folder, messages: [] });
        map.get(folder.key).messages.push(message);
    }
    return {
        recent,
        folders: [...map.values()].sort((a, b) => Number(b.messages[0]?.savedAt || 0) - Number(a.messages[0]?.savedAt || 0)),
    };
}
