import { normalizeText, uid } from './utils.js';

export class ChatMessageService {
    #store;
    #getContext;
    #onBeforeJump;
    #observer;

    constructor({ store, getContext, onBeforeJump }) {
        this.#store = store;
        this.#getContext = getContext;
        this.#onBeforeJump = onBeforeJump;
    }

    start() {
        document.addEventListener('click', this.#handleDocumentClick);
        this.#observeRenderedMessages();
        this.addButtons();

        const context = this.#getContext();
        context.eventSource.on(context.eventTypes.CHAT_CHANGED, () => this.addButtons());
        context.eventSource.on(context.eventTypes.USER_MESSAGE_RENDERED, () => this.addButtons());
        context.eventSource.on(context.eventTypes.CHARACTER_MESSAGE_RENDERED, () => this.addButtons());
    }

    addButtons(root = document) {
        root.querySelectorAll('.mes .extraMesButtons').forEach(container => {
            if (container.querySelector('.dd-save-message')) return;
            const button = document.createElement('div');
            button.className = 'mes_button dd-save-message fa-solid fa-bookmark';
            button.title = '다꾸 문장 보관함에 저장';
            button.setAttribute('role', 'button');
            button.setAttribute('tabindex', '0');
            container.prepend(button);
        });
    }

    saveSelection({ messageElement, text }) {
        this.save(messageElement, text);
    }

    save(messageElement, selectedText = '') {
        if (!messageElement) return;
        const context = this.#getContext();
        const messageId = Number(messageElement.getAttribute('mesid'));
        const message = context.chat[messageId];
        const text = normalizeText(selectedText || message?.mes || messageElement.querySelector('.mes_text')?.innerHTML || '');
        if (!text) {
            toastr.warning('저장할 문장을 찾지 못했어요.');
            return;
        }

        const character = context.characters[context.characterId];
        const group = context.groups?.find(item => String(item.id) === String(context.groupId));
        const source = context.groupId
            ? { type: 'group', groupId: String(context.groupId), groupName: group?.name || '그룹 채팅', chatId: context.chatId, messageId }
            : { type: 'character', characterAvatar: character?.avatar, characterName: character?.name || '알 수 없는 캐릭터', chatId: context.chatId, messageId };
        const duplicate = this.#store.data.savedMessages.find(item => item.source.chatId === source.chatId
            && item.source.messageId === messageId
            && item.source.type === source.type
            && item.text === text);
        if (duplicate) {
            toastr.info('이미 문장 보관함에 담겨 있어요.');
            return;
        }

        this.#store.data.savedMessages.unshift({
            id: uid('message'),
            text: text.slice(0, 1000),
            speaker: message?.name || messageElement.querySelector('.name_text')?.textContent?.trim() || '',
            savedAt: Date.now(),
            favorite: false,
            source,
        });
        this.#store.save();
        this.#pulse(messageElement.querySelector('.dd-save-message'));
        toastr.success('문장을 다꾸 보관함에 담았어요 ✨');
    }

    async jumpTo(messageId) {
        const item = this.#store.data.savedMessages.find(message => message.id === messageId);
        if (!item) return;
        const context = this.#getContext();
        this.#onBeforeJump?.();

        try {
            if (item.source.type === 'group') {
                await context.openGroupChat(item.source.groupId, item.source.chatId);
            } else {
                const characterIndex = context.characters.findIndex(character => character.avatar === item.source.characterAvatar);
                if (characterIndex < 0) throw new Error('character-not-found');
                if (String(context.characterId) !== String(characterIndex)) {
                    await context.selectCharacterById(characterIndex, { switchMenu: false });
                }
                if (context.getCurrentChatId() !== item.source.chatId) await context.openCharacterChat(item.source.chatId);
            }

            const target = await this.#waitForMessage(item.source.messageId);
            if (!target) throw new Error('message-not-found');
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target.classList.add('dd-origin-highlight');
            setTimeout(() => target.classList.remove('dd-origin-highlight'), 2400);
        } catch (error) {
            console.error('[diary-deco] Failed to jump to saved message', error);
            toastr.error('원래 채팅을 찾지 못했어요. 채팅이나 캐릭터가 삭제되었을 수 있어요.');
        }
    }

    #handleDocumentClick = event => {
        const button = event.target.closest('.dd-save-message');
        if (!button) return;
        event.stopPropagation();
        this.save(button.closest('.mes'));
    };

    #observeRenderedMessages() {
        this.#observer = new MutationObserver(mutations => {
            for (const mutation of mutations) {
                for (const node of mutation.addedNodes) {
                    if (!(node instanceof HTMLElement)) continue;
                    if (node.matches('.mes')) this.addButtons(node.parentElement || document);
                    else this.addButtons(node);
                }
            }
        });
        const chat = document.getElementById('chat');
        if (chat) this.#observer.observe(chat, { childList: true, subtree: true });
    }

    #pulse(button) {
        if (!button) return;
        button.classList.add('dd-saved-pulse');
        setTimeout(() => button.classList.remove('dd-saved-pulse'), 700);
    }

    async #waitForMessage(messageId) {
        for (let attempt = 0; attempt < 30; attempt++) {
            const target = document.querySelector(`#chat .mes[mesid="${messageId}"]`);
            if (target) return target;
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        return null;
    }
}
