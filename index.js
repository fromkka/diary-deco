import { BOOK_THEMES, DECORATIONS, MESSAGE_STYLES, NOTE_STYLES, OVERLAY_ID } from './modules/constants.js';
import { ChatMessageService } from './modules/chat-messages.js';
import { ChatSelectionCapture } from './modules/chat-selection.js';
import { ImageImporter } from './modules/image-importer.js';
import { ObjectEditor } from './modules/object-editor.js';
import { organizeSavedMessages } from './modules/message-library.js';
import { createEmptyPage, DiaryStore } from './modules/store.js';
import { escapeHtml, formatDate, toClientUrl, uid } from './modules/utils.js';

let settings;
let store;
let currentView = 'library';
let currentBookId = null;
let selectedObjectId = null;
let selectedMessageStyle = 'taped';
let selectedPalette = 'messages';
let isPageTurning = false;
let bookViewMode = 'edit';
let chatMessages;
let imageImporter;
let objectEditor;

function getContext() {
    return SillyTavern.getContext();
}

function persist() {
    store.save();
}

function activeBook() {
    return settings.books.find(book => book.id === currentBookId) || null;
}

function activePage(book = activeBook()) {
    if (!book) return null;
    book.pages ||= [createEmptyPage()];
    book.activePage ||= 0;
    for (const page of book.pages) {
        page.objects ||= [];
        page.leftText ??= page.title || '';
        page.rightText ??= '';
        if (page.canvasVersion !== 2) {
            for (const object of page.objects) {
                object.x = 51 + (Number(object.x || 0) * .45);
                object.y = 4 + (Number(object.y || 0) * .92);
                object.scale ??= 1;
            }
            page.canvasVersion = 2;
            store?.save();
        }
    }
    return book.pages[book.activePage] || book.pages[0];
}

function getOverlay() {
    return document.getElementById(OVERLAY_ID);
}

function openDiary() {
    currentBookId = settings.activeBookId && settings.books.some(book => book.id === settings.activeBookId)
        ? settings.activeBookId
        : null;
    currentView = currentBookId ? 'book' : 'library';
    renderShell();
    getOverlay()?.classList.add('is-open');
    document.body.classList.add('diary-deco-open');
}

function closeDiary() {
    getOverlay()?.classList.remove('is-open');
    document.body.classList.remove('diary-deco-open');
    selectedObjectId = null;
}

function renderShell() {
    let overlay = getOverlay();
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = OVERLAY_ID;
        overlay.innerHTML = `
            <div class="dd-backdrop" data-action="close"></div>
            <section class="dd-app" role="dialog" aria-modal="true" aria-label="나만의 서재">
                <header class="dd-topbar">
                    <button class="dd-brand" data-action="library" type="button" aria-label="서재로 이동">
                        <span class="dd-brand-mark">✦</span>
                        <span><b>나만의 서재</b><small>오늘의 마음을 모으는 곳</small></span>
                    </button>
                    <div class="dd-top-actions">
                        <button class="dd-soft-button" data-action="saved" type="button"><i class="fa-regular fa-bookmark"></i><span>문장 보관함</span><em class="dd-saved-count"></em></button>
                        <button class="dd-icon-button" data-action="close" type="button" title="닫기"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                </header>
                <main class="dd-main"></main>
                <div class="dd-dialog-host"></div>
                <div class="dd-toast" role="status"></div>
            </section>`;
        document.body.appendChild(overlay);
        bindShellEvents(overlay);
    }

    renderCurrentView();
}

function renderCurrentView() {
    const main = getOverlay()?.querySelector('.dd-main');
    if (!main) return;

    const count = getOverlay().querySelector('.dd-saved-count');
    count.textContent = settings.savedMessages.length ? String(settings.savedMessages.length) : '';
    const isBookMode = currentView === 'book' && Boolean(activeBook());
    getOverlay().querySelector('.dd-app')?.classList.toggle('is-book-mode', isBookMode);

    if (isBookMode) {
        renderBook(main);
    } else if (currentView === 'saved') {
        renderSavedMessages(main);
    } else {
        currentView = 'library';
        renderLibrary(main);
    }

    main.scrollTop = 0;
}

function renderLibrary(main) {
    const books = settings.books.map((book, index) => {
        const theme = BOOK_THEMES[book.theme] || BOOK_THEMES.blush;
        return `
            <article class="dd-book-card" style="--book-color:${theme.color};--book-accent:${theme.accent};--book-delay:${index * 45}ms">
                <button class="dd-book" data-action="open-book" data-book-id="${book.id}" type="button">
                    <span class="dd-book-spine"></span>
                    <span class="dd-book-label"><small>MY LITTLE BOOK</small><b>${escapeHtml(book.title)}</b><i>${escapeHtml(book.subtitle || '소중한 기록')}</i></span>
                    <span class="dd-book-flower">✿</span>
                </button>
                <div class="dd-book-meta">
                    <span><b>${escapeHtml(book.title)}</b><small>${formatDate(book.updatedAt)} · ${book.pages?.length || 1}쪽</small></span>
                    <button class="dd-card-menu" data-action="book-menu" data-book-id="${book.id}" type="button" title="책 메뉴"><i class="fa-solid fa-ellipsis"></i></button>
                </div>
            </article>`;
    }).join('');

    main.innerHTML = `
        <section class="dd-library-view">
            <div class="dd-view-heading">
                <div><span class="dd-kicker">MY COZY ARCHIVE</span><h1>내 서재</h1><p>기억하고 싶은 대화를 책장에 예쁘게 꽂아 두세요.</p></div>
                <button class="dd-primary-button" data-action="new-book" type="button"><i class="fa-solid fa-plus"></i> 새 책 만들기</button>
            </div>
            <div class="dd-shelf-scene ${books ? '' : 'is-empty'}">
                <div class="dd-hanging-plant">❧<span>🌿</span></div>
                <div class="dd-books-grid">
                    ${books || `
                        <button class="dd-empty-book" data-action="new-book" type="button">
                            <i class="fa-solid fa-plus"></i><b>첫 책 만들기</b><span>오늘의 작은 마음부터 담아 볼까요?</span>
                        </button>`}
                </div>
                <div class="dd-shelf-plank"></div>
            </div>
            <aside class="dd-library-tip"><span>🧸</span><div><b>문장을 먼저 모아도 괜찮아요</b><p>채팅 메시지의 <i class="fa-solid fa-bookmark"></i> 버튼을 눌러 보관하면, 나중에 어느 책에든 붙일 수 있어요.</p></div></aside>
        </section>`;
}

function renderSavedMessages(main) {
    const library = organizeSavedMessages(settings.savedMessages, getContext());
    const renderCard = item => `
        <article class="dd-saved-card ${item.favorite ? 'is-favorite' : ''}">
            <button class="dd-favorite" data-action="favorite-message" data-message-id="${item.id}" type="button" title="즐겨찾기"><i class="${item.favorite ? 'fa-solid' : 'fa-regular'} fa-star"></i></button>
            <button class="dd-saved-copy" data-action="jump-message" data-message-id="${item.id}" type="button">
                <q>${escapeHtml(item.text)}</q>
                <span>${escapeHtml(item.speaker || '대화')} · ${formatDate(item.savedAt)}</span>
            </button>
            <div class="dd-saved-actions">
                <button data-action="place-message" data-message-id="${item.id}" type="button"><i class="fa-solid fa-note-sticky"></i> 책에 붙이기</button>
                <button data-action="delete-message" data-message-id="${item.id}" type="button" title="삭제"><i class="fa-regular fa-trash-can"></i></button>
            </div>
        </article>`;
    const recentCards = library.recent.slice(0, 6).map(renderCard).join('');
    const folders = library.folders.map(folder => `
        <details class="dd-character-folder">
            <summary><span><i class="fa-solid ${folder.icon}"></i>${escapeHtml(folder.label)}</span><small>${folder.messages.length}문장</small></summary>
            <div class="dd-folder-message-grid">${folder.messages.map(renderCard).join('')}</div>
        </details>`).join('');

    main.innerHTML = `
        <section class="dd-saved-view">
            <div class="dd-view-heading">
                <div><button class="dd-back-link" data-action="library" type="button"><i class="fa-solid fa-arrow-left"></i> 서재</button><h1>문장 보관함</h1><p>채팅 중 마음에 걸린 문장을 모아 둔 작은 서랍이에요.</p></div>
            </div>
            ${recentCards ? `<section class="dd-recent-section"><div class="dd-section-label"><span>RECENT</span><h2>최근 저장한 문장</h2><small>바로 찾아 쓸 수 있도록 최신순으로 모았어요.</small></div><div class="dd-saved-grid">${recentCards}</div></section>` : ''}
            ${folders ? `<section class="dd-folder-section"><div class="dd-section-label"><span>CHARACTER FOLDERS</span><h2>캐릭터별 문장 폴더</h2></div><div class="dd-character-folders">${folders}</div></section>` : `<div class="dd-empty-state"><span>✉️</span><h2>아직 모아 둔 문장이 없어요</h2><p>채팅 메시지 위의 북마크 버튼을 눌러 첫 문장을 담아 보세요.</p></div>`}
        </section>`;
}

function renderBook(main) {
    const book = activeBook();
    const isEditing = bookViewMode === 'edit';
    book.zoom = Math.max(.6, Math.min(1.7, Number(book.zoom || 1)));
    const page = activePage(book);
    const pageNumber = book.activePage + 1;
    const objects = page.objects.map(object => renderPageObject(object, isEditing)).join('');
    const messageLibrary = organizeSavedMessages(settings.savedMessages, getContext());
    const renderQuoteButton = item => `<button class="dd-palette-quote" data-action="add-message-object" data-message-id="${item.id}" type="button"><q>${escapeHtml(item.text)}</q><small>${escapeHtml(item.speaker || '대화')}</small></button>`;
    const recentSavedItems = messageLibrary.recent.slice(0, 6).map(renderQuoteButton).join('');
    const messageFolders = messageLibrary.folders.map(folder => `<details class="dd-palette-folder"><summary><span><i class="fa-solid ${folder.icon}"></i>${escapeHtml(folder.label)}</span><small>${folder.messages.length}</small></summary><div>${folder.messages.map(renderQuoteButton).join('')}</div></details>`).join('');
    const savedItems = recentSavedItems || messageFolders ? `<div class="dd-palette-recent"><b>최근 저장</b>${recentSavedItems}</div><div class="dd-palette-folder-list">${messageFolders}</div>` : '';
    const messageStyles = MESSAGE_STYLES.map(style => `<button class="dd-message-style is-${style.value} ${selectedMessageStyle === style.value ? 'is-active' : ''}" data-action="message-style" data-message-style="${style.value}" type="button"><span>“Aa”</span><small>${style.label}</small></button>`).join('');
    const decorations = DECORATIONS.map(item => `<button class="dd-deco-choice" data-action="add-decoration" data-decoration="${item.value}" type="button" title="${item.label}">${item.value}</button>`).join('');
    const notes = NOTE_STYLES.map(item => `<button class="dd-note-choice is-${item.value}" data-action="add-note" data-note-style="${item.value}" type="button"><span>“ 오늘의 작은 순간 ”</span><small>${item.label}</small></button>`).join('');
    const images = settings.imageLibrary.map(image => `
        <div class="dd-image-card">
            <button class="dd-image-choice" data-action="add-image" data-image-path="${escapeHtml(image.path)}" type="button"><img src="${escapeHtml(toClientUrl(image.path))}" alt="${escapeHtml(image.name || '사용자 스티커')}"><small>${escapeHtml(image.name || '내 이미지')}</small></button>
            <button class="dd-image-delete" data-action="delete-image" data-image-path="${escapeHtml(image.path)}" type="button" title="PNG 삭제" aria-label="${escapeHtml(image.name || 'PNG')} 삭제"><i class="fa-solid fa-xmark"></i></button>
        </div>`).join('');

    main.innerHTML = `
        <section class="dd-book-view ${isEditing ? 'is-editing' : 'is-reading'}">
            <div class="dd-book-toolbar">
                <button class="dd-back-link" data-action="library" type="button"><i class="fa-solid fa-chevron-left"></i> 서재</button>
                <div class="dd-book-title"><span>${escapeHtml(book.subtitle || '소중한 기록')}</span><b>${escapeHtml(book.title)}</b></div>
                <div class="dd-book-tools">
                    <div class="dd-mode-switch" role="group" aria-label="책 모드">
                        <button class="${isEditing ? 'is-active' : ''}" data-action="mode-edit" type="button"><i class="fa-solid fa-pen"></i><span>편집</span></button>
                        <button class="${isEditing ? '' : 'is-active'}" data-action="mode-read" type="button"><i class="fa-solid fa-book-open"></i><span>읽기</span></button>
                    </div>
                    <label class="dd-book-zoom" title="책 확대·축소">
                        <i class="fa-solid fa-magnifying-glass"></i>
                        <input data-book-zoom type="range" min="60" max="170" step="5" value="${Math.round(book.zoom * 100)}">
                        <output>${Math.round(book.zoom * 100)}%</output>
                        <button data-action="reset-book-zoom" type="button">기본값</button>
                    </label>
                    ${isEditing ? '<button data-action="add-page" type="button" title="새 페이지"><i class="fa-regular fa-file"></i><span>새 페이지</span></button>' : ''}
                </div>
            </div>
            <div class="dd-workspace">
                <div class="dd-canvas-column">
                    <div class="dd-page-tabs">${book.pages.map((_, index) => `<button class="${index === book.activePage ? 'is-active' : ''}" data-action="page" data-page-index="${index}" type="button">${index + 1}</button>`).join('')}</div>
                    <div class="dd-open-book" style="--book-color:${(BOOK_THEMES[book.theme] || BOOK_THEMES.blush).color};--book-zoom:${book.zoom}">
                        <div class="dd-bookmark-ribbon"></div>
                        <div class="dd-page dd-page-left" data-page-side="left">
                            <div class="dd-page-date">${formatDate(book.updatedAt)} MON</div>
                            <div class="dd-page-writing" data-action="deselect" data-page-field="leftText" contenteditable="${isEditing}" spellcheck="false" data-placeholder="여기를 눌러 오늘의 이야기를 써 보세요…">${escapeHtml(page.leftText)}</div>
                        </div>
                        <div class="dd-binding">${Array.from({ length: 8 }, () => '<i></i>').join('')}</div>
                        <div class="dd-page dd-page-right" data-page-side="right">
                            <div class="dd-page-writing dd-page-writing-right" data-action="deselect" data-page-field="rightText" contenteditable="${isEditing}" spellcheck="false" data-placeholder="종이 위에 바로 쓸 수 있어요…">${escapeHtml(page.rightText)}</div>
                            <span class="dd-page-number">${pageNumber} / ${book.pages.length}</span>
                        </div>
                        <div class="dd-spread-layer">${objects}</div>
                        <button class="dd-page-turn-button is-prev" data-action="page-prev" type="button" title="이전 페이지" ${book.activePage === 0 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i></button>
                        <button class="dd-page-turn-button is-next" data-action="page-next" type="button" title="다음 페이지" ${book.activePage >= book.pages.length - 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-right"></i></button>
                        <div class="dd-page-turn-sheet" aria-hidden="true"></div>
                    </div>
                    <p class="dd-drag-tip"><i class="fa-solid ${isEditing ? 'fa-hand-pointer' : 'fa-book-open'}"></i> ${isEditing ? '요소를 누른 뒤 둥근 손잡이를 드래그해 회전·크기를 바꾸고, 앞뒤 레이어도 정할 수 있어요.' : '읽기모드예요. 페이지를 넘기며 꾸민 내용을 편하게 감상하세요.'}</p>
                </div>
                <aside class="dd-palette">
                    <div class="dd-palette-tabs">
                        <button class="${selectedPalette === 'messages' ? 'is-active' : ''}" data-palette="messages" type="button">문장</button>
                        <button class="${selectedPalette === 'stickers' ? 'is-active' : ''}" data-palette="stickers" type="button">스티커</button>
                        <button class="${selectedPalette === 'notes' ? 'is-active' : ''}" data-palette="notes" type="button">메모</button>
                        <button class="${selectedPalette === 'images' ? 'is-active' : ''}" data-palette="images" type="button">PNG</button>
                    </div>
                    <div class="dd-palette-panel ${selectedPalette === 'messages' ? 'is-active' : ''}" data-panel="messages">
                        <div class="dd-palette-heading"><b>문장 스티커</b><button data-action="saved" type="button">보관함 보기</button></div>
                        <div class="dd-message-style-grid">${messageStyles}</div>
                        <div class="dd-palette-quotes">${savedItems || `<div class="dd-palette-empty"><span>✉</span><p>저장한 문장이 여기에 나타나요.</p></div>`}</div>
                    </div>
                    <div class="dd-palette-panel ${selectedPalette === 'stickers' ? 'is-active' : ''}" data-panel="stickers">
                        <div class="dd-palette-heading"><b>기분 좋은 조각들</b><span>톡 눌러 붙이기</span></div>
                        <div class="dd-deco-grid">${decorations}</div>
                    </div>
                    <div class="dd-palette-panel ${selectedPalette === 'notes' ? 'is-active' : ''}" data-panel="notes">
                        <div class="dd-palette-heading"><b>종이 메모</b><span>붙인 뒤 글을 바꿔요</span></div>
                        <div class="dd-note-grid">${notes}</div>
                    </div>
                    <div class="dd-palette-panel ${selectedPalette === 'images' ? 'is-active' : ''}" data-panel="images">
                        <div class="dd-palette-heading"><b>내 PNG 스티커</b><span>서버 폴더에 보관</span></div>
                        <input id="dd-image-upload" type="file" accept="image/png,image/jpeg,image/webp" hidden>
                        <button class="dd-image-upload" data-action="upload-image" type="button"><i class="fa-solid fa-draw-polygon"></i><b>이미지 불러와 올가미로 오리기</b><small>PNG · JPG · WEBP · 투명도 유지</small></button>
                        <div class="dd-image-grid">${images || `<div class="dd-palette-empty"><span>🖼️</span><p>불러온 이미지는 SillyTavern의<br>user/images/diary-deco 폴더에 저장돼요.</p></div>`}</div>
                    </div>
                    <div class="dd-mood-strip"><b>오늘의 기분 도장</b><div>${['최고!', '행복해', '설레', '몽글', '지쳤어'].map((label, i) => `<button data-action="add-stamp" data-stamp="${label}" type="button"><span>${['☺', '◡̈', '♡', '☁', '˘̩̩̩'][i]}</span>${label}</button>`).join('')}</div></div>
                </aside>
            </div>
        </section>`;
    objectEditor = null;
    if (isEditing) {
        objectEditor = new ObjectEditor({
            area: main.querySelector('.dd-spread-layer'),
            getObject: id => activePage()?.objects.find(item => item.id === id),
            onSelect: (object, element) => selectObject(element, false, object),
            onCommit: () => {
                activeBook().updatedAt = Date.now();
                persist();
            },
        });
        objectEditor.mount();
        const selectedObject = page.objects.find(object => object.id === selectedObjectId);
        if (selectedObject) showObjectControls(selectedObject);
    }
}

function renderPageObject(object, isEditing = true) {
    const presetClass = object.style ? `style-${object.style}` : '';
    const interaction = isEditing ? 'data-action="select-object" role="button" tabindex="0"' : '';
    const common = `class="dd-page-object is-${object.type} ${presetClass} ${isEditing && object.id === selectedObjectId ? 'is-selected' : ''}" data-object-id="${object.id}" style="left:${object.x}%;top:${object.y}%;--rotation:${object.rotation || 0}deg;--scale:${object.scale || 1}"`;
    if (object.type === 'message') {
        const source = settings.savedMessages.find(item => item.id === object.messageId);
        const messageInteraction = isEditing ? interaction : `data-action="jump-object-message" data-message-id="${object.messageId}" role="button" tabindex="0"`;
        return `<div ${common} ${messageInteraction}><span class="dd-object-tape"></span><q>${escapeHtml(source?.text || object.text || '사라진 문장')}</q><small>${escapeHtml(source?.speaker || '')} · 원문으로 ↗</small></div>`;
    }
    if (object.type === 'image') return `<div ${common} ${interaction} aria-label="사용자 이미지 스티커"><img src="${escapeHtml(toClientUrl(object.src))}" alt=""></div>`;
    if (object.type === 'decoration') return `<div ${common} ${interaction} aria-label="장식 스티커">${escapeHtml(object.value)}</div>`;
    if (object.type === 'stamp') return `<div ${common} ${interaction}><span>${escapeHtml(object.face)}</span><small>${escapeHtml(object.value)}</small></div>`;
    return `<div ${common} ${interaction}><span class="dd-object-tape"></span><q contenteditable="${isEditing}" spellcheck="false">${escapeHtml(object.text)}</q></div>`;
}

function renderObjectControls(object) {
    return `
        <div class="dd-object-controls" data-controls-for="${object.id}" style="left:${object.x}%;top:${object.y}%" aria-label="선택 요소 조절">
            <button data-action="object-layer-down" type="button" title="한 칸 뒤로"><i class="fa-solid fa-arrow-down"></i><small>뒤로</small></button>
            <button data-action="object-layer-up" type="button" title="한 칸 앞으로"><i class="fa-solid fa-arrow-up"></i><small>앞으로</small></button>
            <button data-action="delete-object" type="button" title="삭제"><i class="fa-regular fa-trash-can"></i></button>
        </div>
        <div class="dd-object-transform-box" data-transform-for="${object.id}" aria-hidden="true">
            <span class="dd-object-handle is-rotate" data-object-handle="rotate" title="드래그해서 회전"><i class="fa-solid fa-rotate"></i></span>
            <span class="dd-object-handle is-resize" data-object-handle="resize" title="드래그해서 크기 조절"><i class="fa-solid fa-up-right-and-down-left-from-center"></i></span>
        </div>`;
}

function bindShellEvents(overlay) {
    overlay.addEventListener('click', async event => {
        const button = event.target.closest('[data-action]');
        if (!button) return;
        const action = button.dataset.action;

        if (action === 'close') closeDiary();
        if (action === 'library') {
            currentView = 'library';
            currentBookId = null;
            settings.activeBookId = null;
            selectedObjectId = null;
            persist();
            renderCurrentView();
        }
        if (action === 'saved') {
            currentView = 'saved';
            selectedObjectId = null;
            renderCurrentView();
        }
        if (action === 'new-book') showBookDialog();
        if (action === 'open-book') openBook(button.dataset.bookId);
        if (action === 'book-menu') showBookMenu(button.dataset.bookId, button);
        if (action === 'favorite-message') toggleFavorite(button.dataset.messageId);
        if (action === 'delete-message') deleteSavedMessage(button.dataset.messageId);
        if (action === 'jump-message') await chatMessages.jumpTo(button.dataset.messageId);
        if (action === 'jump-object-message') await chatMessages.jumpTo(button.dataset.messageId);
        if (action === 'place-message') chooseBookForMessage(button.dataset.messageId);
        if (action === 'message-style') selectMessageStyle(button.dataset.messageStyle);
        if (action === 'add-message-object') addObject({ type: 'message', messageId: button.dataset.messageId, style: selectedMessageStyle });
        if (action === 'add-decoration') addObject({ type: 'decoration', value: button.dataset.decoration });
        if (action === 'add-note') addObject({ type: 'note', style: button.dataset.noteStyle, text: '오늘의 작은 순간' });
        if (action === 'add-stamp') addObject({ type: 'stamp', value: button.dataset.stamp, face: button.querySelector('span')?.textContent || '☺' });
        if (action === 'upload-image') getOverlay().querySelector('#dd-image-upload')?.click();
        if (action === 'add-image') addObject({ type: 'image', src: button.dataset.imagePath, scale: 1 });
        if (action === 'delete-image') await deleteLibraryImage(button.dataset.imagePath);
        if (action === 'object-layer-down') reorderSelectedObject(-1);
        if (action === 'object-layer-up') reorderSelectedObject(1);
        if (action === 'mode-edit') setBookViewMode('edit');
        if (action === 'mode-read') setBookViewMode('read');
        if (action === 'reset-book-zoom') setBookZoom(1);
        if (action === 'delete-object') deleteSelectedObject();
        if (action === 'add-page') addPage();
        if (action === 'page') changePage(Number(button.dataset.pageIndex));
        if (action === 'page-prev') changePage(activeBook().activePage - 1);
        if (action === 'page-next') changePage(activeBook().activePage + 1);
        if (action === 'select-object') selectObject(button, event.detail >= 2);
        if (action === 'deselect' && event.target === button) {
            selectedObjectId = null;
            getOverlay().querySelectorAll('.dd-page-object.is-selected').forEach(item => item.classList.remove('is-selected'));
            objectEditor?.clear();
        }
    });

    overlay.addEventListener('change', event => {
        if (!event.target.matches('#dd-image-upload')) return;
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) imageImporter.open(file, getOverlay().querySelector('.dd-dialog-host'));
    });

    overlay.addEventListener('input', event => {
        if (event.target.matches('[data-book-zoom]')) {
            setBookZoom(Number(event.target.value) / 100, false);
            return;
        }
        if (event.target.matches('[data-page-field]')) {
            const book = activeBook();
            const page = activePage(book);
            const field = event.target.dataset.pageField;
            if (!['leftText', 'rightText'].includes(field)) return;
            page[field] = event.target.textContent;
            book.updatedAt = Date.now();
            persist();
        }
    });

    overlay.addEventListener('focusout', event => {
        const objectElement = event.target.closest('.dd-page-object.is-note');
        if (!objectElement || !event.target.matches('[contenteditable]')) return;
        const object = activePage()?.objects.find(item => item.id === objectElement.dataset.objectId);
        if (object) {
            object.text = event.target.textContent.trim() || '오늘의 작은 순간';
            persist();
        }
    });

    overlay.addEventListener('click', event => {
        const tab = event.target.closest('[data-palette]');
        if (!tab) return;
        selectedPalette = tab.dataset.palette;
        overlay.querySelectorAll('[data-palette]').forEach(item => item.classList.toggle('is-active', item === tab));
        overlay.querySelectorAll('[data-panel]').forEach(item => item.classList.toggle('is-active', item.dataset.panel === tab.dataset.palette));
    });
}

function openBook(bookId) {
    const book = settings.books.find(item => item.id === bookId);
    if (!book) return;
    currentBookId = bookId;
    currentView = 'book';
    settings.activeBookId = bookId;
    selectedObjectId = null;
    persist();
    renderCurrentView();
}

function showBookDialog() {
    const host = getOverlay().querySelector('.dd-dialog-host');
    host.innerHTML = `
        <div class="dd-mini-backdrop" data-dialog-action="cancel"></div>
        <form class="dd-book-dialog">
            <button class="dd-dialog-close" data-dialog-action="cancel" type="button"><i class="fa-solid fa-xmark"></i></button>
            <span class="dd-dialog-kicker">A NEW LITTLE BOOK</span>
            <h2>새 책 만들기</h2>
            <p>정답은 없어요. 지금 마음에 드는 표지를 골라 주세요.</p>
            <label>책 이름<input name="title" maxlength="30" placeholder="예: 너와 나눈 작은 이야기" required autofocus></label>
            <label>한 줄 설명<input name="subtitle" maxlength="40" placeholder="예: 소중한 대화를 모으는 곳"></label>
            <fieldset><legend>표지 색상</legend><div class="dd-theme-choices">${Object.entries(BOOK_THEMES).map(([key, theme], index) => `<label style="--choice-color:${theme.color};--choice-accent:${theme.accent}"><input type="radio" name="theme" value="${key}" ${index === 0 ? 'checked' : ''}><span>✿</span><small>${theme.label}</small></label>`).join('')}</div></fieldset>
            <button class="dd-primary-button" type="submit"><i class="fa-solid fa-sparkles"></i> 책 만들기</button>
        </form>`;
    host.classList.add('is-open');
    host.querySelector('input[name="title"]').focus();

    const close = () => {
        host.classList.remove('is-open');
        host.innerHTML = '';
    };
    host.querySelectorAll('[data-dialog-action="cancel"]').forEach(button => button.addEventListener('click', close));
    host.querySelector('form').addEventListener('submit', event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const now = Date.now();
        const book = {
            id: uid('book'),
            title: String(data.get('title')).trim(),
            subtitle: String(data.get('subtitle')).trim(),
            theme: String(data.get('theme')),
            createdAt: now,
            updatedAt: now,
            activePage: 0,
            zoom: 1,
            pages: [createEmptyPage()],
        };
        settings.books.unshift(book);
        persist();
        close();
        openBook(book.id);
        showToast('새 책을 책장에 꽂았어요 ✨');
    });
}

function showBookMenu(bookId, anchor) {
    const book = settings.books.find(item => item.id === bookId);
    if (!book) return;
    const oldMenu = getOverlay().querySelector('.dd-context-menu');
    oldMenu?.remove();
    const menu = document.createElement('div');
    menu.className = 'dd-context-menu';
    menu.innerHTML = `<button data-menu-action="rename" type="button"><i class="fa-solid fa-pencil"></i> 이름 바꾸기</button><button data-menu-action="delete" type="button"><i class="fa-regular fa-trash-can"></i> 책 버리기</button>`;
    anchor.closest('.dd-book-card').appendChild(menu);
    menu.addEventListener('click', event => {
        const action = event.target.closest('[data-menu-action]')?.dataset.menuAction;
        if (action === 'rename') {
            const nextTitle = window.prompt('새 책 이름', book.title)?.trim();
            if (nextTitle) {
                book.title = nextTitle.slice(0, 30);
                book.updatedAt = Date.now();
                persist();
                renderCurrentView();
            }
        }
        if (action === 'delete' && window.confirm(`“${book.title}” 책을 버릴까요?\n문장 보관함의 원본 문장은 지워지지 않아요.`)) {
            settings.books = settings.books.filter(item => item.id !== bookId);
            if (settings.activeBookId === bookId) settings.activeBookId = null;
            persist();
            renderCurrentView();
        }
    });
    setTimeout(() => document.addEventListener('click', event => {
        if (!menu.contains(event.target) && event.target !== anchor) menu.remove();
    }, { once: true }), 0);
}

function toggleFavorite(messageId) {
    const message = settings.savedMessages.find(item => item.id === messageId);
    if (!message) return;
    message.favorite = !message.favorite;
    persist();
    renderCurrentView();
}

function deleteSavedMessage(messageId) {
    const message = settings.savedMessages.find(item => item.id === messageId);
    if (!message || !window.confirm('이 문장을 보관함에서 꺼낼까요?\n책에 붙인 스티커도 함께 사라져요.')) return;
    settings.savedMessages = settings.savedMessages.filter(item => item.id !== messageId);
    settings.books.forEach(book => book.pages?.forEach(page => {
        page.objects = page.objects.filter(object => object.messageId !== messageId);
    }));
    persist();
    renderCurrentView();
}

function chooseBookForMessage(messageId) {
    if (!settings.books.length) {
        currentView = 'library';
        renderCurrentView();
        showBookDialog();
        showToast('먼저 문장을 붙일 책을 만들어 주세요.');
        return;
    }
    const host = getOverlay().querySelector('.dd-dialog-host');
    host.innerHTML = `<div class="dd-mini-backdrop" data-dialog-action="cancel"></div><div class="dd-choose-book"><button class="dd-dialog-close" data-dialog-action="cancel" type="button"><i class="fa-solid fa-xmark"></i></button><span class="dd-dialog-kicker">CHOOSE A BOOK</span><h2>어느 책에 붙일까요?</h2><div>${settings.books.map(book => `<button data-choose-book="${book.id}" type="button"><span style="--mini-book:${(BOOK_THEMES[book.theme] || BOOK_THEMES.blush).color}">✿</span><b>${escapeHtml(book.title)}</b><small>${book.pages?.length || 1}쪽</small></button>`).join('')}</div></div>`;
    host.classList.add('is-open');
    const close = () => { host.classList.remove('is-open'); host.innerHTML = ''; };
    host.querySelectorAll('[data-dialog-action="cancel"]').forEach(button => button.addEventListener('click', close));
    host.querySelectorAll('[data-choose-book]').forEach(button => button.addEventListener('click', () => {
        close();
        openBook(button.dataset.chooseBook);
        addObject({ type: 'message', messageId, style: selectedMessageStyle });
    }));
}

function selectMessageStyle(style) {
    if (!MESSAGE_STYLES.some(item => item.value === style)) return;
    selectedMessageStyle = style;
    getOverlay().querySelectorAll('.dd-message-style').forEach(button => {
        button.classList.toggle('is-active', button.dataset.messageStyle === style);
    });
}

function addObject(data) {
    const book = activeBook();
    const page = activePage(book);
    if (!book || !page) return;
    const count = page.objects.length;
    const object = {
        id: uid('object'),
        x: 14 + ((count * 23) % 68),
        y: 12 + ((count * 19) % 66),
        rotation: [-3, 2, -1, 4][count % 4],
        scale: 1,
        ...data,
    };
    page.objects.push(object);
    book.updatedAt = Date.now();
    selectedObjectId = object.id;
    persist();
    renderCurrentView();
}

function reorderSelectedObject(direction) {
    const page = activePage();
    const index = page?.objects.findIndex(item => item.id === selectedObjectId) ?? -1;
    if (index < 0) return;
    const nextIndex = Math.max(0, Math.min(page.objects.length - 1, index + direction));
    if (nextIndex === index) {
        showToast(direction > 0 ? '이미 가장 앞에 있어요.' : '이미 가장 뒤에 있어요.');
        return;
    }
    const [object] = page.objects.splice(index, 1);
    page.objects.splice(nextIndex, 0, object);
    activeBook().updatedAt = Date.now();
    persist();
    renderCurrentView();
    showToast(direction > 0 ? '한 레이어 앞으로 옮겼어요.' : '한 레이어 뒤로 옮겼어요.');
}

function setBookZoom(zoom, persistChange = true) {
    const book = activeBook();
    if (!book) return;
    book.zoom = Math.max(.6, Math.min(1.7, Math.round(Number(zoom) * 20) / 20));
    const openBook = getOverlay().querySelector('.dd-open-book');
    openBook?.style.setProperty('--book-zoom', String(book.zoom));
    const input = getOverlay().querySelector('[data-book-zoom]');
    if (input) input.value = String(Math.round(book.zoom * 100));
    const output = input?.closest('.dd-book-zoom')?.querySelector('output');
    if (output) output.textContent = `${Math.round(book.zoom * 100)}%`;
    objectEditor?.position();
    if (persistChange) {
        book.updatedAt = Date.now();
        persist();
    } else {
        persist();
    }
}

function setBookViewMode(mode) {
    if (!['edit', 'read'].includes(mode) || bookViewMode === mode) return;
    bookViewMode = mode;
    selectedObjectId = null;
    renderCurrentView();
}

function deleteSelectedObject() {
    const book = activeBook();
    const page = activePage(book);
    if (!page || !selectedObjectId) return;
    page.objects = page.objects.filter(item => item.id !== selectedObjectId);
    selectedObjectId = null;
    persist();
    renderCurrentView();
}

async function deleteLibraryImage(path) {
    const image = settings.imageLibrary.find(item => item.path === path);
    if (!image) return;
    if (!window.confirm(`“${image.name || '이 PNG'}”를 완전히 삭제할까요?\n책에 붙여 둔 같은 이미지도 함께 사라져요.`)) return;
    try {
        const response = await fetch('/api/images/delete', {
            method: 'POST',
            headers: getContext().getRequestHeaders(),
            body: JSON.stringify({ path }),
        });
        if (!response.ok && response.status !== 404) throw new Error(`delete-image-${response.status}`);
        settings.imageLibrary = settings.imageLibrary.filter(item => item.path !== path);
        settings.books.forEach(book => book.pages?.forEach(page => {
            page.objects = page.objects.filter(object => object.type !== 'image' || object.src !== path);
        }));
        selectedObjectId = null;
        persist();
        renderCurrentView();
        showToast('PNG와 붙여 둔 이미지를 삭제했어요.');
    } catch (error) {
        console.error('[diary-deco] Image delete failed', error);
        toastr.error('PNG 파일을 삭제하지 못했어요.');
    }
}

function addPage() {
    const book = activeBook();
    if (!book) return;
    book.pages.push(createEmptyPage());
    book.updatedAt = Date.now();
    persist();
    changePage(book.pages.length - 1);
    showToast('사각, 새 종이를 펼쳤어요.');
}

function changePage(index) {
    const book = activeBook();
    if (!book?.pages[index] || index === book.activePage || isPageTurning) return;
    const direction = index > book.activePage ? 'forward' : 'backward';
    const openBook = getOverlay()?.querySelector('.dd-open-book');
    const finish = () => {
        book.activePage = index;
        book.updatedAt = Date.now();
        selectedObjectId = null;
        isPageTurning = false;
        persist();
        if (currentView === 'book' && currentBookId === book.id) renderCurrentView();
    };
    if (!openBook || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        finish();
        return;
    }
    isPageTurning = true;
    objectEditor?.clear();
    preparePageTurnSheet(openBook, direction);
    openBook.classList.add(direction === 'forward' ? 'is-turning-forward' : 'is-turning-backward');
    window.setTimeout(finish, 520);
}

function preparePageTurnSheet(openBook, direction) {
    const sheet = openBook.querySelector('.dd-page-turn-sheet');
    const sourcePage = openBook.querySelector(direction === 'forward' ? '.dd-page-right' : '.dd-page-left');
    const spreadLayer = openBook.querySelector('.dd-spread-layer');
    if (!sheet || !sourcePage || !spreadLayer) return;
    sheet.replaceChildren(...[...sourcePage.children].map(child => child.cloneNode(true)));
    const objectLayer = document.createElement('div');
    objectLayer.className = 'dd-turn-object-layer';
    spreadLayer.querySelectorAll('.dd-page-object').forEach(element => {
        const x = Number.parseFloat(element.style.left);
        const belongsToTurningPage = direction === 'forward' ? x >= 50 : x < 50;
        if (!belongsToTurningPage) return;
        const clone = element.cloneNode(true);
        clone.style.left = `${direction === 'forward' ? (x - 50) * 2 : x * 2}%`;
        objectLayer.appendChild(clone);
    });
    sheet.appendChild(objectLayer);
}

async function selectObject(element, isDoubleClick, knownObject = null) {
    selectedObjectId = element.dataset.objectId;
    getOverlay().querySelectorAll('.dd-page-object').forEach(item => item.classList.toggle('is-selected', item === element));
    const object = knownObject || activePage()?.objects.find(item => item.id === selectedObjectId);
    if (object) showObjectControls(object);
    if (isDoubleClick) {
        if (object?.type === 'message') await chatMessages.jumpTo(object.messageId);
    }
}

function showObjectControls(object) {
    objectEditor?.show(object, renderObjectControls(object));
}

function showToast(message) {
    const toast = getOverlay()?.querySelector('.dd-toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove('is-visible'), 2200);
}

function addLauncherButton() {
    const container = document.getElementById('extensionsMenu');
    if (!container || document.getElementById('diary-deco-launcher')) return;
    const button = document.createElement('div');
    button.id = 'diary-deco-launcher';
    button.className = 'list-group-item flex-container flexGap5';
    button.innerHTML = '<div class="fa-solid fa-book-open extensionsMenuExtensionButton"></div><span>나만의 서재</span><span class="dd-menu-sparkle">✦</span>';
    button.addEventListener('click', openDiary);
    container.appendChild(button);
}

export async function init() {
    store = new DiaryStore(getContext);
    settings = store.data;
    chatMessages = new ChatMessageService({ store, getContext, onBeforeJump: closeDiary });
    imageImporter = new ImageImporter({
        getContext,
        onUploaded: image => {
            settings.imageLibrary.unshift(image);
            persist();
            addObject({ type: 'image', src: image.path, scale: 1 });
        },
    });
    chatMessages.start();
    addLauncherButton();
    new ChatSelectionCapture({
        onSave: selection => chatMessages.saveSelection(selection),
    }).start();
}
