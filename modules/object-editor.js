export class ObjectEditor {
    #area;
    #getObject;
    #onSelect;
    #onCommit;
    #selectedId = null;

    constructor({ area, getObject, onSelect, onCommit }) {
        this.#area = area;
        this.#getObject = getObject;
        this.#onSelect = onSelect;
        this.#onCommit = onCommit;
    }

    mount() {
        this.#bindHandleDragging();
        this.#area.querySelectorAll('.dd-page-object').forEach(element => this.#bindObjectDragging(element));
    }

    show(object, markup) {
        if (!object) return;
        this.#selectedId = object.id;
        this.clear(false);
        this.#area.insertAdjacentHTML('beforeend', markup);
        this.position();
    }

    clear(resetSelection = true) {
        this.#area.querySelector('.dd-object-controls')?.remove();
        this.#area.querySelector('.dd-object-transform-box')?.remove();
        if (resetSelection) this.#selectedId = null;
    }

    position() {
        const element = this.#selectedElement();
        const box = this.#area.querySelector('.dd-object-transform-box');
        const controls = this.#area.querySelector('.dd-object-controls');
        if (!element || !box || !controls) return;
        const areaRect = this.#area.getBoundingClientRect();
        const elementRect = element.getBoundingClientRect();
        const scaleX = this.#area.offsetWidth ? areaRect.width / this.#area.offsetWidth : 1;
        const scaleY = this.#area.offsetHeight ? areaRect.height / this.#area.offsetHeight : 1;
        const left = (elementRect.left - areaRect.left) / scaleX;
        const top = (elementRect.top - areaRect.top) / scaleY;
        const width = elementRect.width / scaleX;
        const height = elementRect.height / scaleY;
        Object.assign(box.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
        Object.assign(controls.style, { left: `${left}px`, top: `${top}px` });
    }

    #selectedElement() {
        if (!this.#selectedId) return null;
        return this.#area.querySelector(`.dd-page-object[data-object-id="${CSS.escape(this.#selectedId)}"]`);
    }

    #bindHandleDragging() {
        this.#area.addEventListener('pointerdown', event => {
            const handle = event.target.closest('[data-object-handle]');
            if (!handle) return;
            event.preventDefault();
            event.stopPropagation();
            const object = this.#getObject(this.#selectedId);
            const element = this.#selectedElement();
            if (!object || !element) return;
            const rect = element.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            const startRotation = Number(object.rotation || 0);
            const startScale = Number(object.scale || 1);
            const startAngle = Math.atan2(event.clientY - centerY, event.clientX - centerX);
            const startDistance = Math.max(12, Math.hypot(event.clientX - centerX, event.clientY - centerY));
            handle.setPointerCapture(event.pointerId);

            const move = moveEvent => {
                if (handle.dataset.objectHandle === 'rotate') {
                    const angle = Math.atan2(moveEvent.clientY - centerY, moveEvent.clientX - centerX);
                    object.rotation = Math.round((startRotation + ((angle - startAngle) * 180 / Math.PI)) * 10) / 10;
                    element.style.setProperty('--rotation', `${object.rotation}deg`);
                } else {
                    const distance = Math.hypot(moveEvent.clientX - centerX, moveEvent.clientY - centerY);
                    object.scale = Math.max(.35, Math.min(3.5, Math.round((startScale * distance / startDistance) * 100) / 100));
                    element.style.setProperty('--scale', String(object.scale));
                }
                this.position();
            };
            const finish = () => {
                handle.removeEventListener('pointermove', move);
                handle.removeEventListener('pointerup', finish);
                handle.removeEventListener('pointercancel', finish);
                this.#onCommit();
            };
            handle.addEventListener('pointermove', move);
            handle.addEventListener('pointerup', finish);
            handle.addEventListener('pointercancel', finish);
        });
    }

    #bindObjectDragging(element) {
        element.addEventListener('pointerdown', event => {
            if (event.target.matches('[contenteditable]')) return;
            event.preventDefault();
            const areaRect = this.#area.getBoundingClientRect();
            const object = this.#getObject(element.dataset.objectId);
            if (!object) return;
            const startPointerX = event.clientX;
            const startPointerY = event.clientY;
            const startObjectX = Number(object.x || 0);
            const startObjectY = Number(object.y || 0);
            this.#selectedId = object.id;
            this.#onSelect(object, element);
            element.classList.add('is-dragging');
            element.setPointerCapture(event.pointerId);

            const move = moveEvent => {
                object.x = Math.max(-15, Math.min(105, startObjectX + ((moveEvent.clientX - startPointerX) / areaRect.width) * 100));
                object.y = Math.max(-15, Math.min(105, startObjectY + ((moveEvent.clientY - startPointerY) / areaRect.height) * 100));
                element.style.left = `${object.x}%`;
                element.style.top = `${object.y}%`;
                this.position();
            };
            const finish = () => {
                element.classList.remove('is-dragging');
                element.removeEventListener('pointermove', move);
                element.removeEventListener('pointerup', finish);
                element.removeEventListener('pointercancel', finish);
                this.#onCommit();
            };
            element.addEventListener('pointermove', move);
            element.addEventListener('pointerup', finish);
            element.addEventListener('pointercancel', finish);
        });
    }
}
