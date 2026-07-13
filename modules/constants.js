export const EXTENSION_KEY = 'diaryDeco';
export const OVERLAY_ID = 'diary-deco-overlay';

export const DEFAULT_SETTINGS = Object.freeze({
    books: [],
    savedMessages: [],
    imageLibrary: [],
    activeBookId: null,
});

export const BOOK_THEMES = Object.freeze({
    blush: { label: '딸기 우유', color: '#eaa3a7', accent: '#fff0e8' },
    sage: { label: '세이지', color: '#8fa48b', accent: '#e8ead9' },
    sky: { label: '구름빛', color: '#7f9db7', accent: '#e8eff3' },
    butter: { label: '버터', color: '#d6b66e', accent: '#fff2cc' },
    cocoa: { label: '코코아', color: '#8b7365', accent: '#eee1d5' },
});

export const DECORATIONS = Object.freeze([
    { value: '🌷', label: '튤립' },
    { value: '🌼', label: '데이지' },
    { value: '🌿', label: '잎사귀' },
    { value: '🧸', label: '곰돌이' },
    { value: '☕', label: '차 한 잔' },
    { value: '📷', label: '카메라' },
    { value: '⭐', label: '별' },
    { value: '☁️', label: '구름' },
    { value: '💗', label: '마음' },
    { value: '🎀', label: '리본' },
    { value: '🍀', label: '네잎클로버' },
    { value: '🫧', label: '비눗방울' },
]);

export const NOTE_STYLES = Object.freeze([
    { value: 'grid', label: '모눈 메모' },
    { value: 'speech', label: '말풍선' },
    { value: 'paper', label: '트레이싱지' },
    { value: 'tape', label: '테이프 노트' },
    { value: 'ledger', label: '기록 카드' },
    { value: 'kraft', label: '크라프트지' },
    { value: 'floral', label: '꽃 편지지' },
    { value: 'ticket', label: '티켓 메모' },
]);

export const MESSAGE_STYLES = Object.freeze([
    { value: 'taped', label: '마스킹 테이프' },
    { value: 'speech', label: '말풍선' },
    { value: 'grid', label: '뜯은 모눈종이' },
    { value: 'polaroid', label: '폴라로이드' },
    { value: 'kraft', label: '크라프트 메모' },
    { value: 'label', label: '블루 라벨' },
]);
