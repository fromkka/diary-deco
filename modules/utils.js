export function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

export function escapeHtml(value = '') {
    const span = document.createElement('span');
    span.textContent = String(value);
    return span.innerHTML;
}

export function normalizeText(value = '') {
    const div = document.createElement('div');
    div.innerHTML = String(value);
    return (div.textContent || '').replace(/\s+/g, ' ').trim();
}

export function formatDate(timestamp) {
    return new Intl.DateTimeFormat('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date(timestamp));
}

export function toClientUrl(path = '') {
    const value = String(path);
    return value.startsWith('/') ? value : `/${value}`;
}
