import { normalizeText } from './utils.js';

const POPUP_ID = 'diary-deco-selection-popup';
const MAX_SELECTION_LENGTH = 1000;

export class ChatSelectionCapture {
    #onSave;
    #popup;
    #selectionData = null;
    #selectionTimer;

    constructor({ onSave }) {
        this.#onSave = onSave;
    }

    start() {
        document.addEventListener('mouseup', this.#handleSelectionEnd);
        document.addEventListener('touchend', this.#handleSelectionEnd);
        document.addEventListener('mousedown', this.#handleOutsidePointerDown, true);
        document.addEventListener('touchstart', this.#handleOutsidePointerDown, true);
        document.addEventListener('selectionchange', this.#handleSelectionChange);
        window.addEventListener('resize', this.hide);
        document.addEventListener('scroll', this.hide, true);
    }

    stop() {
        document.removeEventListener('mouseup', this.#handleSelectionEnd);
        document.removeEventListener('touchend', this.#handleSelectionEnd);
        document.removeEventListener('mousedown', this.#handleOutsidePointerDown, true);
        document.removeEventListener('touchstart', this.#handleOutsidePointerDown, true);
        document.removeEventListener('selectionchange', this.#handleSelectionChange);
        window.removeEventListener('resize', this.hide);
        document.removeEventListener('scroll', this.hide, true);
        clearTimeout(this.#selectionTimer);
        this.#popup?.remove();
        this.#popup = null;
    }

    hide = () => {
        clearTimeout(this.#selectionTimer);
        this.#popup?.classList.remove('is-visible');
        this.#selectionData = null;
    };

    #handleSelectionEnd = event => {
        if (event.target.closest(`#${POPUP_ID}`)) return;
        requestAnimationFrame(() => this.#showForCurrentSelection());
    };

    #handleOutsidePointerDown = event => {
        if (!event.target.closest(`#${POPUP_ID}`)) this.hide();
    };

    #handleSelectionChange = () => {
        const selection = window.getSelection();
        clearTimeout(this.#selectionTimer);
        if (!selection || selection.isCollapsed) {
            this.hide();
            return;
        }
        this.#selectionTimer = setTimeout(() => this.#showForCurrentSelection(), 140);
    };

    #showForCurrentSelection() {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;

        const range = selection.getRangeAt(0);
        const messageText = this.#closestMessageText(range.commonAncestorContainer);
        if (!messageText || !messageText.contains(range.startContainer) || !messageText.contains(range.endContainer)) {
            this.hide();
            return;
        }

        const text = normalizeText(selection.toString()).slice(0, MAX_SELECTION_LENGTH);
        const messageElement = messageText.closest('.mes');
        const rect = range.getBoundingClientRect();
        if (!text || !messageElement || (!rect.width && !rect.height)) {
            this.hide();
            return;
        }

        this.#selectionData = { messageElement, text };
        const popup = this.#ensurePopup();
        popup.querySelector('.dd-selection-preview').textContent = text;
        popup.classList.add('is-visible');
        this.#positionPopup(popup, rect);
    }

    #closestMessageText(node) {
        const element = node instanceof Element ? node : node.parentElement;
        return element?.closest('#chat .mes_text') || null;
    }

    #ensurePopup() {
        if (this.#popup) return this.#popup;

        const popup = document.createElement('div');
        popup.id = POPUP_ID;
        popup.setAttribute('role', 'dialog');
        popup.setAttribute('aria-label', '선택한 문장 저장');
        popup.innerHTML = `
            <span class="dd-selection-preview"></span>
            <button type="button"><i class="fa-solid fa-bookmark"></i> 문장 저장</button>`;
        popup.querySelector('button').addEventListener('click', () => {
            if (!this.#selectionData) return;
            this.#onSave(this.#selectionData);
            window.getSelection()?.removeAllRanges();
            this.hide();
        });
        document.body.appendChild(popup);
        this.#popup = popup;
        return popup;
    }

    #positionPopup(popup, selectionRect) {
        const margin = 10;
        const popupRect = popup.getBoundingClientRect();
        const selectionCenter = selectionRect.left + (selectionRect.width / 2);
        const maxLeft = window.innerWidth - popupRect.width - margin;
        const left = Math.max(margin, Math.min(maxLeft, selectionCenter - (popupRect.width / 2)));
        const preferredTop = selectionRect.top - popupRect.height - margin;
        const top = preferredTop >= margin ? preferredTop : selectionRect.bottom + margin;
        popup.style.left = `${left}px`;
        popup.style.top = `${Math.min(top, window.innerHeight - popupRect.height - margin)}px`;
    }
}
