import { DEFAULT_SETTINGS, EXTENSION_KEY } from './constants.js';
import { clone, uid } from './utils.js';

export function createEmptyPage() {
    return { id: uid('page'), title: '', leftText: '', rightText: '', canvasVersion: 2, objects: [] };
}

export class DiaryStore {
    #getContext;

    constructor(getContext) {
        this.#getContext = getContext;
        const context = this.#getContext();
        const stored = context.extensionSettings[EXTENSION_KEY];
        this.data = stored && typeof stored === 'object' ? stored : clone(DEFAULT_SETTINGS);

        for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
            if (this.data[key] === undefined) this.data[key] = clone(value);
        }

        this.save();
    }

    save() {
        const context = this.#getContext();
        context.extensionSettings[EXTENSION_KEY] = this.data;
        context.saveSettingsDebounced();
    }
}
