const MAX_CANVAS_WIDTH = 720;
const MAX_CANVAS_HEIGHT = 480;
const MAX_OUTPUT_SIDE = 2048;

export class ImageImporter {
    #getContext;
    #onUploaded;

    constructor({ getContext, onUploaded }) {
        this.#getContext = getContext;
        this.#onUploaded = onUploaded;
    }

    async open(file, host) {
        if (!(file instanceof File) || !file.type.startsWith('image/')) {
            toastr.warning('PNG, JPG 또는 WEBP 이미지를 골라 주세요.');
            return;
        }

        const dataUrl = await this.#readFile(file);
        const image = await this.#loadImage(dataUrl);
        const view = this.#createDialog(host);
        const canvas = view.querySelector('canvas');
        const context = canvas.getContext('2d');
        const display = this.#fitImage(image);
        canvas.width = display.width;
        canvas.height = display.height;
        let selection = this.#fullImagePath(display.width, display.height);

        const render = () => {
            context.clearRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            context.fillStyle = 'rgba(45, 35, 30, .45)';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.save();
            context.beginPath();
            this.#tracePath(context, selection);
            context.clip();
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            context.restore();
            context.strokeStyle = '#ffffff';
            context.lineWidth = 2;
            context.setLineDash([7, 5]);
            context.beginPath();
            this.#tracePath(context, selection);
            context.stroke();
        };

        this.#bindSelection(canvas, nextSelection => {
            selection = nextSelection;
            render();
        });
        render();

        view.querySelector('[data-crop-action="all"]').addEventListener('click', () => {
            selection = this.#fullImagePath(canvas.width, canvas.height);
            render();
        });
        view.querySelector('[data-crop-action="cancel"]').addEventListener('click', () => this.#close(host));
        view.querySelector('[data-crop-action="save"]').addEventListener('click', async event => {
            const button = event.currentTarget;
            button.disabled = true;
            button.textContent = '저장 중…';
            try {
                const blob = await this.#lassoToBlob(image, display, selection);
                const path = await this.#upload(blob, file.name);
                this.#onUploaded({ path, name: file.name, createdAt: Date.now() });
                this.#close(host);
                toastr.success('이미지를 SillyTavern 폴더에 저장했어요.');
            } catch (error) {
                console.error('[diary-deco] Image import failed', error);
                toastr.error('이미지를 저장하지 못했어요.');
                button.disabled = false;
                button.textContent = '올가미 영역 사용';
            }
        });
    }

    #createDialog(host) {
        host.innerHTML = `
            <div class="dd-mini-backdrop" data-crop-action="cancel"></div>
            <section class="dd-crop-dialog" role="dialog" aria-modal="true" aria-label="이미지 오리기">
                <header><div><span>PNG STICKER</span><h2>이미지 오리기</h2></div><button data-crop-action="cancel" type="button"><i class="fa-solid fa-xmark"></i></button></header>
                <p>남길 부분의 둘레를 올가미처럼 드래그하세요. 선택 바깥은 투명해지고 원본 PNG의 투명도도 그대로 유지됩니다.</p>
                <div class="dd-crop-stage"><canvas></canvas></div>
                <footer><button data-crop-action="all" type="button">전체 이미지</button><button class="dd-primary-button" data-crop-action="save" type="button">올가미 영역 사용</button></footer>
            </section>`;
        host.classList.add('is-open');
        host.querySelector('.dd-mini-backdrop').addEventListener('click', () => this.#close(host));
        return host.querySelector('.dd-crop-dialog');
    }

    #bindSelection(canvas, onChange) {
        let points = null;
        canvas.addEventListener('pointerdown', event => {
            const point = this.#canvasPoint(canvas, event);
            points = [point];
            canvas.setPointerCapture(event.pointerId);
        });
        canvas.addEventListener('pointermove', event => {
            if (!points) return;
            const point = this.#canvasPoint(canvas, event);
            const previous = points.at(-1);
            if (Math.hypot(point.x - previous.x, point.y - previous.y) < 3) return;
            points.push(point);
            if (points.length >= 3) onChange(points);
        });
        const finish = () => {
            if (points?.length >= 3) onChange(points);
            points = null;
        };
        canvas.addEventListener('pointerup', finish);
        canvas.addEventListener('pointercancel', finish);
    }

    #canvasPoint(canvas, event) {
        const rect = canvas.getBoundingClientRect();
        return {
            x: Math.max(0, Math.min(canvas.width, ((event.clientX - rect.left) / rect.width) * canvas.width)),
            y: Math.max(0, Math.min(canvas.height, ((event.clientY - rect.top) / rect.height) * canvas.height)),
        };
    }

    #fitImage(image) {
        const scale = Math.min(MAX_CANVAS_WIDTH / image.naturalWidth, MAX_CANVAS_HEIGHT / image.naturalHeight, 1);
        return {
            width: Math.max(1, Math.round(image.naturalWidth * scale)),
            height: Math.max(1, Math.round(image.naturalHeight * scale)),
            scale,
        };
    }

    async #lassoToBlob(image, display, selection) {
        const bounds = this.#pathBounds(selection);
        const sourceX = Math.round(bounds.x / display.scale);
        const sourceY = Math.round(bounds.y / display.scale);
        const sourceWidth = Math.max(1, Math.round(bounds.width / display.scale));
        const sourceHeight = Math.max(1, Math.round(bounds.height / display.scale));
        const outputScale = Math.min(MAX_OUTPUT_SIDE / sourceWidth, MAX_OUTPUT_SIDE / sourceHeight, 1);
        const output = document.createElement('canvas');
        output.width = Math.max(1, Math.round(sourceWidth * outputScale));
        output.height = Math.max(1, Math.round(sourceHeight * outputScale));
        const context = output.getContext('2d');
        context.clearRect(0, 0, output.width, output.height);
        context.save();
        context.beginPath();
        selection.forEach((point, index) => {
            const x = ((point.x - bounds.x) / bounds.width) * output.width;
            const y = ((point.y - bounds.y) / bounds.height) * output.height;
            if (index === 0) context.moveTo(x, y);
            else context.lineTo(x, y);
        });
        context.closePath();
        context.clip();
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, output.width, output.height);
        context.restore();
        return await new Promise((resolve, reject) => output.toBlob(blob => blob ? resolve(blob) : reject(new Error('canvas-export-failed')), 'image/png'));
    }

    #tracePath(context, points) {
        points.forEach((point, index) => {
            if (index === 0) context.moveTo(point.x, point.y);
            else context.lineTo(point.x, point.y);
        });
        context.closePath();
    }

    #fullImagePath(width, height) {
        return [
            { x: 0, y: 0 },
            { x: width, y: 0 },
            { x: width, y: height },
            { x: 0, y: height },
        ];
    }

    #pathBounds(points) {
        const xValues = points.map(point => point.x);
        const yValues = points.map(point => point.y);
        const x = Math.min(...xValues);
        const y = Math.min(...yValues);
        return {
            x,
            y,
            width: Math.max(1, Math.max(...xValues) - x),
            height: Math.max(1, Math.max(...yValues) - y),
        };
    }

    async #upload(blob, originalName) {
        const dataUrl = await this.#readFile(blob);
        const base64 = dataUrl.split(',')[1];
        const safeBaseName = originalName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9가-힣_-]+/g, '-').slice(0, 40) || 'sticker';
        const response = await fetch('/api/images/upload', {
            method: 'POST',
            headers: this.#getContext().getRequestHeaders(),
            body: JSON.stringify({
                image: base64,
                format: 'png',
                filename: `${safeBaseName}-${Date.now()}`,
                ch_name: 'diary-deco',
            }),
        });
        if (!response.ok) throw new Error(`upload-failed-${response.status}`);
        const result = await response.json();
        return result.path;
    }

    #readFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    #loadImage(src) {
        return new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = reject;
            image.src = src;
        });
    }

    #close(host) {
        host.classList.remove('is-open');
        host.innerHTML = '';
    }
}
