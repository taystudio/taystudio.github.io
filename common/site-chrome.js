// TayStudio common chrome — header & footer web components.
// Uses absolute paths under / so depth-agnostic across all pages.

// 테마 토글 — FOUC 방지용 즉시 적용. localStorage 'taystudio.theme' 명시값(light/dark) 있으면 attribute 부여, 없으면 OS prefers-color-scheme 따라감.
(function () {
  try {
    const t = localStorage.getItem('taystudio.theme');
    if (t === 'light' || t === 'dark') {
      document.documentElement.setAttribute('data-theme', t);
    }
  } catch (_) {}
})();

// dns-prefetch — 외부 도메인 사전 조회. 페이지 head 진입 직후 link 동적 주입.
(function () {
  const hosts = [
    'https://www.googletagmanager.com',
    'https://static.cloudflareinsights.com',
    'https://esm.sh',
  ];
  hosts.forEach(host => {
    const link = document.createElement('link');
    link.rel = 'dns-prefetch';
    link.href = host;
    document.head.appendChild(link);
  });
})();

// 파일 size 사전 체크 — 도구별 권장 한계 초과 시 alert + 거절.
// 사용: if (!window.TayStudio.checkFileSize(file, 100, 'PDF')) return;
//   - sizeMB: 권장 한계 (MB 단위)
//   - label: alert 메시지에 표시될 도구·파일 타입 이름 (예: 'PDF', '이미지', '동영상')
(function () {
  function isEnglish() {
    // html lang 또는 path가 /en/로 시작하면 영문 메시지
    const lang = (document.documentElement.lang || '').toLowerCase();
    if (lang.startsWith('en')) return true;
    if (location.pathname.startsWith('/en/')) return true;
    return false;
  }
  function checkFileSize(file, sizeMB, label) {
    if (!file) return false;
    if (file.size === 0) {
      if (isEnglish()) {
        alert(`${label || 'File'} is empty (0 bytes). Please select a valid file.`);
      } else {
        alert(`${label || '파일'}이(가) 비어 있습니다(0바이트). 정상 파일을 선택해주세요.`);
      }
      return false;
    }
    const maxBytes = sizeMB * 1024 * 1024;
    if (file.size > maxBytes) {
      const actualMB = (file.size / 1024 / 1024).toFixed(1);
      if (isEnglish()) {
        alert(`${label || 'File'} is ${actualMB}MB, which exceeds the ${sizeMB}MB recommended limit. Processing may fail due to browser memory limits. Please use a smaller file.`);
      } else {
        alert(`${label || '파일'} 크기가 ${actualMB}MB로 권장 한계(${sizeMB}MB)를 넘었습니다. 브라우저 메모리 부족으로 실패할 수 있어 더 작은 파일을 권장합니다.`);
      }
      return false;
    }
    return true;
  }
  window.TayStudio = window.TayStudio || {};
  window.TayStudio.checkFileSize = checkFileSize;
})();

// HTML escape — innerHTML 컨텍스트에 사용자 입력(파일명 등) 삽입 시 XSS 방어용.
// 사용: `<div>${TayStudio.escapeHtml(file.name)}</div>`
(function () {
  function escapeHtml(s) {
    if (s == null) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  window.TayStudio = window.TayStudio || {};
  window.TayStudio.escapeHtml = escapeHtml;
})();

// 파일명 sanitize — Windows·macOS·Linux 호환. 도구 다운로드 파일명 안전화.
// 사용: window.TayStudio.sanitizeFilename(rawName)
(function () {
  function sanitizeFilename(name) {
    if (!name || typeof name !== 'string') return 'download';
    let s = name
      .replace(/[\x00-\x1f\x7f]/g, '')   // 제어문자
      .replace(/[<>:"\/\\|?*]/g, '_')    // OS 예약 문자 (Windows critical)
      .replace(/^\.+/, '_')              // dotfile 방지
      .replace(/[\s.]+$/, '')            // 끝 공백·점 (Windows shell 호환)
      .trim();
    if (!s) s = 'download';
    if (s.length > 200) {
      const dot = s.lastIndexOf('.');
      if (dot > 0 && dot > s.length - 12) {
        const ext = s.slice(dot);
        s = s.slice(0, 200 - ext.length) + ext;
      } else {
        s = s.slice(0, 200);
      }
    }
    return s;
  }
  window.TayStudio = window.TayStudio || {};
  window.TayStudio.sanitizeFilename = sanitizeFilename;
})();

// toast — 화면 하단 중앙에 잠시 떴다 사라지는 비파괴적 안내. alert 대안.
// 사용: TayStudio.showToast('메시지', { duration: 3000 })
(function () {
  function showToast(message, opts) {
    opts = opts || {};
    const duration = typeof opts.duration === 'number' ? opts.duration : 3000;
    let toast = document.getElementById('taystudio-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'taystudio-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      toast.style.cssText = [
        'position:fixed', 'left:50%',
        'bottom:max(24px, env(safe-area-inset-bottom, 24px))',
        'transform:translateX(-50%)', 'z-index:99999',
        'background:rgba(20,20,20,0.94)', 'color:#fff',
        'padding:12px 20px', 'border-radius:8px',
        'font-size:14px', 'line-height:1.5', 'max-width:90vw',
        'box-shadow:0 4px 24px rgba(0,0,0,0.3)',
        'opacity:0', 'transition:opacity 0.2s ease',
        'pointer-events:none',
      ].join(';');
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    void toast.offsetWidth;
    toast.style.opacity = '1';
    clearTimeout(toast._tsTimer);
    toast._tsTimer = setTimeout(() => { toast.style.opacity = '0'; }, duration);
  }
  window.TayStudio = window.TayStudio || {};
  window.TayStudio.showToast = showToast;
})();

// drop 폴더 감지 — drag-drop으로 폴더가 들어왔는지 검사 + toast 안내.
// 사용: if (TayStudio.rejectFolderDrop(e)) return;
//   - true 반환 시 toast 자동 표시. caller는 즉시 return해서 폴더 처리 시도 차단.
//   - webkitGetAsEntry 우선, file.type=='' && size==0 fallback.
(function () {
  function dropIsFolder(event) {
    const dt = event && event.dataTransfer;
    if (!dt) return false;
    if (dt.items && dt.items.length) {
      for (let i = 0; i < dt.items.length; i++) {
        const item = dt.items[i];
        if (typeof item.webkitGetAsEntry === 'function') {
          try {
            const entry = item.webkitGetAsEntry();
            if (entry && entry.isDirectory) return true;
          } catch (_) {}
        }
      }
    }
    if (dt.files && dt.files.length) {
      for (let i = 0; i < dt.files.length; i++) {
        const f = dt.files[i];
        if (f && f.type === '' && f.size === 0) return true;
      }
    }
    return false;
  }
  function isEnglishPage() {
    const lang = (document.documentElement.lang || '').toLowerCase();
    if (lang.startsWith('en')) return true;
    if (location.pathname.startsWith('/en/')) return true;
    return false;
  }
  function rejectFolderDrop(event) {
    if (!dropIsFolder(event)) return false;
    const msg = isEnglishPage()
      ? '📁 Folder drop is not supported. Please drop individual files.'
      : '📁 폴더는 지원하지 않아요. 개별 파일을 떨어뜨려 주세요.';
    if (window.TayStudio && window.TayStudio.showToast) {
      window.TayStudio.showToast(msg, { duration: 3500 });
    }
    return true;
  }
  window.TayStudio = window.TayStudio || {};
  window.TayStudio.dropIsFolder = dropIsFolder;
  window.TayStudio.rejectFolderDrop = rejectFolderDrop;
})();

// clipboard paste 이미지 — Ctrl+V로 이미지 붙여넣기 지원. image 카테고리 도구용.
// 사용: TayStudio.bindPasteImage(files => handleFiles(files))
//   - 페이지 전역 paste 이벤트 1회 바인딩. clipboardData에서 image/* 만 추출해 콜백 호출.
//   - 텍스트 입력 중인 input/textarea/contenteditable 안에서의 paste는 무시 (caret 방해 방지).
(function () {
  function isEnglishPage() {
    const lang = (document.documentElement.lang || '').toLowerCase();
    if (lang.startsWith('en')) return true;
    if (location.pathname.startsWith('/en/')) return true;
    return false;
  }
  function inTextInput(el) {
    if (!el) return false;
    const tag = (el.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return true;
    if (el.isContentEditable) return true;
    return false;
  }
  function bindPasteImage(callback, opts) {
    opts = opts || {};
    const target = opts.target || document;
    const multi = !!opts.multi;
    function handler(e) {
      if (inTextInput(e.target)) return;
      if (!e.clipboardData) return;
      const items = e.clipboardData.items;
      if (!items || !items.length) return;
      const files = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file' && (item.type || '').indexOf('image/') === 0) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (!files.length) return;
      e.preventDefault();
      const en = isEnglishPage();
      // multi=false (기본): 첫 장만 사용. 토스트도 실제 처리 개수 + skip 안내.
      const usedFiles = multi ? files : files.slice(0, 1);
      const usedCount = usedFiles.length;
      const skipped = files.length - usedCount;
      let msg;
      if (en) {
        msg = `📋 Pasted ${usedCount} image${usedCount > 1 ? 's' : ''}`;
        if (skipped > 0) msg += ` (${skipped} skipped, single-file tool)`;
      } else {
        msg = `📋 ${usedCount}장 붙여넣음`;
        if (skipped > 0) msg += ` (${skipped}장은 단일 파일 도구라 무시)`;
      }
      if (window.TayStudio && window.TayStudio.showToast) {
        window.TayStudio.showToast(msg, { duration: 1800 });
      }
      try { callback(usedFiles); } catch (err) { console.error('paste handler:', err); }
    }
    target.addEventListener('paste', handler);
    return () => target.removeEventListener('paste', handler);
  }
  window.TayStudio = window.TayStudio || {};
  window.TayStudio.bindPasteImage = bindPasteImage;
})();

// i18n — /en/ path 또는 <html lang="en">이면 영어 모드.
const LANG = (() => {
  const path = window.location.pathname;
  const htmlLang = (document.documentElement.lang || '').toLowerCase();
  if (path.startsWith('/en/') || path === '/en' || htmlLang.startsWith('en')) return 'en';
  return 'ko';
})();

// 브라우저 우선 언어 — Accept-Language 분석. 페이지 언어와 mismatch 시 lang banner 노출 판단.
const BROWSER_LANG = (() => {
  const langs = navigator.languages || [navigator.language || ''];
  return (langs[0] || '').toLowerCase();
})();

const I18N = {
  ko: {
    mirrorWarn: '⚠️ 비공식 미러 사이트입니다. 정품: <a href="https://taystudios.com" style="color:#fff;font-weight:700;text-decoration:underline">taystudios.com</a>',
    installExternal: '외부 열기',
    installDone: '✓ 설치됨',
    installPrompt: '웹앱 설치',
    installInAppTitle: '인앱 브라우저에서는 앱 설치가 안 됩니다. Chrome이나 Safari로 열어주세요',
    installAlreadyTitle: '이미 앱으로 설치됨',
    installPromptTitle: '홈 화면이나 작업표시줄에 앱처럼 추가할 수 있습니다',
    videoInAppTitle: '⚠ in-app 브라우저는 동영상 처리에 부적합합니다',
    videoUnsupportedTitle: '⚠ 이 브라우저는 동영상 처리에 한계가 있을 수 있습니다',
    videoBannerBody: '메모리와 WASM 한계로 자주 실패할 수 있습니다. <b>Chrome / Safari</b> 또는 <b>데스크톱</b>에서 안정적으로 동작합니다.',
    videoBtnExternal: '외부 브라우저로 열기',
    videoBtnChrome: 'Chrome으로 열기',
    inAppModalTitle: '외부 브라우저에서 열기',
    inAppModalBody: '카카오톡, 라인, 페이스북 등 인앱 브라우저는 <b>앱 설치 기능을 지원하지 않습니다</b>. Chrome이나 Safari로 열면 홈 화면에 앱처럼 추가할 수 있어요.',
    inAppHowto: '방법',
    inAppStep1: '화면 <b>우측 상단 메뉴(⋮ 또는 ⋯)</b> 탭',
    inAppStep2: '<b>"외부 브라우저로 열기"</b> 또는 <b>"다른 브라우저에서 열기"</b> 선택',
    inAppStep3: '또는 아래 <b>"Chrome으로 열기"</b> 시도',
    inAppChromeTry: 'Chrome으로 열기 (시도)',
    closeBtn: '닫기',
    iosInstallTitle: '앱처럼 설치하기 (iOS Safari)',
    iosStep1: '화면 아래(또는 위) <b>공유 버튼</b> (네모+화살표) 탭',
    iosStep2: '목록에서 <b>"홈 화면에 추가"</b> 선택',
    iosStep3: '우측 상단 <b>"추가"</b> 탭',
    confirmBtn: '확인',
    navTools: '계산기',
    navText: '텍스트',
    navImage: '이미지',
    navPdf: 'PDF',
    navVideo: '동영상',
    navStudios: 'Studios',
    studioBlogDesc: '개발 및 운영 기록',
    studioToolsDesc: '계산기, 이미지, PDF, 동영상',
    studioCurrent: '현재',
    studiosMore: '+ 더 추가 예정',
    disclaimerHTML: '본 사이트의 모든 계산은 <b>참고용 추정치</b>입니다. 정확한 결과는 공식 기관이나 전문가 상담을 권장합니다.',
    disclaimerLink: '자세히',
    closeAriaLabel: '공지 닫기',
    closeTitle: '닫기',
    about: '운영자 소개',
    privacy: '개인정보처리방침',
    terms: '이용약관',
    footerNote: '입력값은 브라우저 안에서만 처리됩니다',
    langToggleLabel: 'English',
    langToggleTitle: 'View in English',
    // 영어 브라우저 사용자가 한국 페이지에 들어왔을 때 노출 (banner 카피는 영어 — 그 언어 사용자가 읽음)
    langBannerForEnUser: '<svg style="width:14px;height:14px;vertical-align:-2px;margin-right:4px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19"/><path d="M12 2.5a14 14 0 0 1 0 19a14 14 0 0 1 0-19z"/></svg>This site is also available in <b>English</b>',
    langBannerCTAForEnUser: 'View English version →',
    langBannerDismiss: 'Dismiss',
    themeLight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    themeDark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    themeTitleToLight: '라이트 모드로 전환',
    themeTitleToDark: '다크 모드로 전환',
    searchLabel: '검색',
    searchTitle: '전체 77개 도구 검색 (⌘K)',
    searchPlaceholder: '도구 검색 (예: 연봉, 이미지 압축, PDF 합치기, GIF...)',
    searchRecent: '최근 사용한 도구',
    searchPopular: '자주 찾는 도구',
    searchResults: '검색 결과',
    searchEmpty: '일치하는 도구가 없습니다. 다른 키워드로 검색해보세요.',
    searchFootNav: '이동',
    searchFootOpen: '열기',
    copyResult: '복사',
    copiedResult: '복사됨',
    copiedToast: '계산 결과를 복사했어요',
    skipToMain: '본문 바로가기',
  },
  en: {
    mirrorWarn: '⚠️ Unofficial mirror site. Official: <a href="https://taystudios.com" style="color:#fff;font-weight:700;text-decoration:underline">taystudios.com</a>',
    installExternal: 'Open Externally',
    installDone: '✓ Installed',
    installPrompt: 'Install Web App',
    installInAppTitle: 'In-app browsers do not support app install. Please open in Chrome or Safari',
    installAlreadyTitle: 'Already installed as app',
    installPromptTitle: 'Install from your browser to add to home screen or taskbar',
    videoInAppTitle: '⚠ In-app browsers are not suitable for video processing',
    videoUnsupportedTitle: '⚠ This browser may have limitations for video processing',
    videoBannerBody: 'Frequent failures due to memory/WASM limits. Works reliably in <b>Chrome / Safari</b> or on <b>desktop</b>.',
    videoBtnExternal: 'Open in External Browser',
    videoBtnChrome: 'Open in Chrome',
    inAppModalTitle: 'Open in External Browser',
    inAppModalBody: 'In-app browsers (KakaoTalk, Line, Facebook etc.) <b>do not support app install</b>. Open in Chrome/Safari to add this app to your home screen.',
    inAppHowto: 'How to',
    inAppStep1: 'Tap <b>menu (⋮ or ⋯)</b> on the top right',
    inAppStep2: 'Select <b>"Open in external browser"</b> or <b>"Open in other browser"</b>',
    inAppStep3: 'Or try the <b>"Open in Chrome"</b> button below',
    inAppChromeTry: 'Open in Chrome (try)',
    closeBtn: 'Close',
    iosInstallTitle: 'Install as App (iOS Safari)',
    iosStep1: 'Tap the <b>Share button</b> (square with arrow) at the bottom (or top) of the screen',
    iosStep2: 'Select <b>"Add to Home Screen"</b> from the list',
    iosStep3: 'Tap <b>"Add"</b> on the top right',
    confirmBtn: 'OK',
    navTools: 'Calculators',
    navText: 'Text',
    navImage: 'Image',
    navPdf: 'PDF',
    navVideo: 'Video',
    navStudios: 'Studios',
    studioBlogDesc: 'Tech notes and guides',
    studioToolsDesc: 'Calculators, Image, PDF, Video',
    studioCurrent: 'current',
    studiosMore: '+ more coming',
    disclaimerHTML: 'All calculations on this site are <b>estimates for reference</b>. Consult official authorities or professionals for accurate results.',
    disclaimerLink: 'Learn more',
    closeAriaLabel: 'Close notice',
    closeTitle: 'Close',
    about: 'About',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    footerNote: 'All inputs are processed only in your browser',
    langToggleLabel: '한국어',
    langToggleTitle: '한국어로 보기',
    // 한국어 브라우저 사용자가 영어 페이지에 들어왔을 때 노출 (banner 카피는 한국어 — 그 언어 사용자가 읽음)
    langBannerForKoUser: '<svg style="width:14px;height:14px;vertical-align:-2px;margin-right:4px" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19"/><path d="M12 2.5a14 14 0 0 1 0 19a14 14 0 0 1 0-19z"/></svg>이 사이트는 <b>한국어</b>로도 볼 수 있어요',
    langBannerCTAForKoUser: '한국어로 보기 →',
    langBannerDismiss: '닫기',
    themeLight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    themeDark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    themeTitleToLight: 'Switch to light mode',
    themeTitleToDark: 'Switch to dark mode',
    searchLabel: 'Search',
    searchTitle: 'Search all tools (⌘K)',
    searchPlaceholder: 'Search tools (e.g. BMI, compress, PDF merge, GIF...)',
    searchRecent: 'Recently Used',
    searchPopular: 'Popular Tools',
    searchResults: 'Results',
    searchEmpty: 'No matching tools found.',
    searchFootNav: 'Navigate',
    searchFootOpen: 'Open',
    copyResult: 'Copy',
    copiedResult: 'Copied',
    copiedToast: 'Result copied to clipboard',
    skipToMain: 'Skip to main content',
  }
};

const T = I18N[LANG];

// 영어판 존재하는 path whitelist — Phase A(2026-05-10) + Phase B-1~4(2026-05-10).
// 도구 추가 시 여기에 한국 path 추가. en/<path>는 단순 prefix 변환이라 자동 매핑.
const TRANSLATED_PATHS = new Set([
  '/',
  '/about/',
  // Calculators (8 universal — 한국 38선 중 universal subset만)
  '/tools/',
  '/tools/compound/', '/tools/bmi/', '/tools/calorie/', '/tools/body-fat/',
  '/tools/ideal-weight/', '/tools/savings/', '/tools/loan/', '/tools/dday/',
  // Image (14선 전부)
  '/image/',
  '/image/compress/', '/image/resize/', '/image/heic-to-jpg/', '/image/crop/',
  '/image/id-photo/', '/image/qr-gen/', '/image/qr-scan/', '/image/ocr/', '/image/bg-remove/',
  '/image/format-convert/', '/image/watermark/', '/image/merge/', '/image/mosaic/',
  '/image/exif-remove/', '/image/color-picker/', '/image/gif-compress/', '/image/favicon-gen/', '/image/photo-to-gif/',
  // PDF (8선 전부)
  '/pdf/',
  '/pdf/pdf-merge/', '/pdf/pdf-split/', '/pdf/pdf-edit/', '/pdf/pdf-to-image/', '/pdf/img-to-pdf/',
  '/pdf/pdf-stamp/', '/pdf/pdf-encrypt/', '/pdf/pdf-unlock/', '/pdf/pdf-esign/', '/pdf/pdf-annotate/',
  // Video (5선 전부)
  '/video/',
  '/video/compress/', '/video/trim/', '/video/rotate/', '/video/to-gif/', '/video/to-mp3/',
  // Text (counter·symbols·ascii-banner — en 미러 있음)
  '/text/',
  '/text/counter/',
  '/text/symbols/',
  '/text/ascii-banner/'
]);

// 브라우저 언어가 페이지 언어와 mismatch + 사용자가 명시 dismiss·선택 안 했으면 lang banner 노출.
// SEO 안전 — auto redirect 안 함, 사용자 액션이라 search bot은 한국·영어 페이지 각각 정상 인덱싱.
function shouldShowLangBanner() {
  const isEnBrowser = BROWSER_LANG.startsWith('en');
  const isKoBrowser = BROWSER_LANG.startsWith('ko');
  const mismatch = (LANG === 'ko' && isEnBrowser) || (LANG === 'en' && isKoBrowser);
  if (!mismatch) return false;
  try {
    // 사용자가 토글·CTA로 명시 선택한 언어가 현재 페이지면 banner 안 보임
    if (localStorage.getItem('taystudio.lang-pref') === LANG) return false;
    if (localStorage.getItem('taystudio.lang-banner-dismissed') === '1') return false;
  } catch (_) {}
  return true;
}

// 현재 path에 대응하는 반대 언어 URL 계산. 없으면 hub fallback.
function getAltLangUrl() {
  const path = window.location.pathname;
  if (LANG === 'en') {
    // 영어 → 한국어: /en/ 제거. 한국어는 source라 항상 존재.
    const koPath = path.replace(/^\/en/, '') || '/';
    return koPath;
  }
  // 한국어 → 영어: whitelist 확인 후 변환, 없으면 /en/ hub fallback.
  if (TRANSLATED_PATHS.has(path)) {
    return '/en' + (path === '/' ? '/' : path);
  }
  return '/en/';
}

// 도메인 가드 — 비공식 미러 사이트 경고
(function () {
  const ALLOWED = ['taystudios.com', 'www.taystudios.com', 'taystudio.github.io', 'localhost', '127.0.0.1', ''];
  const host = location.hostname;
  if (ALLOWED.includes(host) || host.endsWith('.local')) return;
  const show = () => {
    const banner = document.createElement('div');
    banner.style.cssText = 'background:#dc2626;color:#fff;padding:14px 20px;text-align:center;font-size:14px;line-height:1.5;font-weight:500';
    banner.innerHTML = T.mirrorWarn;
    document.body.insertBefore(banner, document.body.firstChild);
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', show);
  } else {
    show();
  }
})();

(function () {
  const GA_ID = 'G-79C40NJRYT';
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID);
})();

// GoatCounter — privacy-friendly daily unique visitors, no cookie
(function () {
  const s = document.createElement('script');
  s.async = true;
  s.src = '//gc.zgo.at/count.js';
  s.setAttribute('data-goatcounter', 'https://taystudios.goatcounter.com/count');
  document.head.appendChild(s);
})();

(function () {
  const s = document.createElement('script');
  s.defer = true;
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.setAttribute('data-cf-beacon', '{"token": "412699582bf74c0bbb767378e033c0ce"}');
  document.head.appendChild(s);
})();

const BASE = '';

// PWA install 버튼 — beforeinstallprompt 받아서 deferredPrompt 보관 후 클릭 시 native prompt.
// iOS Safari는 beforeinstallprompt 미지원 → 클릭 시 "공유 → 홈 화면에 추가" 안내 모달.
let deferredPrompt = null;
const installButtonRefs = [];

(function listenInstallEvents() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    // 한 번이라도 install 가능하면 다음 페이지 로드부터 flicker 없이 즉시 노출 (localStorage 캐시).
    try { localStorage.setItem('ts-pwa-eligible', '1'); } catch (_) {}
    syncInstallButtons();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    try { localStorage.setItem('ts-installed', '1'); } catch (_) {}
    syncInstallButtons();
  });
})();

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}
function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
}
function isAndroid() {
  return /Android/i.test(navigator.userAgent);
}
// 카카오톡·라인·페북·인스타 등 in-app 브라우저는 PWA install 미지원 → 외부 브라우저 안내
function isInAppBrowser() {
  const ua = navigator.userAgent;
  return /KAKAOTALK|Line\/|FBAN|FBAV|Instagram|NAVER\(inapp/i.test(ua);
}
// /video/ 도구는 Chrome 외 모바일 브라우저(삼성 인터넷·Whale·UC 등)에서 메모리·WASM 한계로 실패 빈번.
// in-app + 위 브라우저 자동 안내 대상.
function isVideoUnsupportedBrowser() {
  if (isInAppBrowser()) return true;
  return /SamsungBrowser|UCBrowser|Whale\//i.test(navigator.userAgent);
}
function isInstalled() {
  if (isStandalone()) return true;
  try { return localStorage.getItem('ts-installed') === '1'; } catch (_) { return false; }
}
// 이전 페이지에서 beforeinstallprompt 받은 적 있으면 true. 페이지 이동 시 flicker 방지.
function wasInstallEligible() {
  try { return localStorage.getItem('ts-pwa-eligible') === '1'; } catch (_) { return false; }
}

function syncInstallButtons() {
  // 카카오·라인·페북 등 in-app 브라우저 = "외부 열기" 모드 (PWA install 미지원)
  // 미지원 환경(prompt X·iOS X·미설치·이전 eligible 캐시 X) = 숨김 / 설치됨 = 비활성 "✓ 설치됨" / 미설치 = 활성 "웹앱 설치"
  // hero install card markup = <button class="install-cta"><span class="install-icon">⬇</span><span class="install-label">웹앱 설치</span></button>
  // → 라벨 변경은 .install-label만 (icon 보존). legacy 단일 버튼은 .install-label 없으면 btn 자체 textContent fallback.
  const installed = isInstalled();
  const inApp = isInAppBrowser();
  const supported = inApp || deferredPrompt !== null || isIOS() || installed || wasInstallEligible();
  for (const btn of installButtonRefs) {
    btn.hidden = !supported;
    const labelEl = btn.querySelector('.install-label') || btn;
    if (inApp && !installed) {
      btn.disabled = false;
      labelEl.textContent = T.installExternal;
      btn.title = T.installInAppTitle;
    } else {
      btn.disabled = installed;
      labelEl.textContent = installed ? T.installDone : T.installPrompt;
      btn.title = installed ? T.installAlreadyTitle : T.installPromptTitle;
    }
  }
  // hero install container — 안 button이 visible해야 container도 visible (margin·gap 공간 차지 방지)
  for (const container of document.querySelectorAll('.hero-install')) {
    container.hidden = !container.querySelector('.install-cta:not([hidden])');
  }
}

async function handleInstallClick() {
  if (isInstalled()) return;
  if (isInAppBrowser()) {
    showInAppRedirectModal();
    return;
  }
  if (deferredPrompt) {
    deferredPrompt.prompt();
    try {
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        deferredPrompt = null;
        try { localStorage.setItem('ts-installed', '1'); } catch (_) {}
        syncInstallButtons();
      }
    } catch (_) {}
    return;
  }
  if (isIOS()) showIosInstallModal();
}

// /video/ 도구는 Chrome·Safari 외 환경에서 메모리·WASM 한계로 실패 빈번.
// in-app + 삼성 인터넷·Whale 등 감지 시 자동 안내 배너(상단 sticky).
(function autoVideoBrowserWarning() {
  if (!location.pathname.startsWith('/video/')) return;
  if (!isVideoUnsupportedBrowser()) return;
  const inApp = isInAppBrowser();
  function show() {
    if (document.getElementById('ts-video-inapp-banner')) return;
    const banner = document.createElement('div');
    banner.id = 'ts-video-inapp-banner';
    banner.style.cssText = 'background:#fef3c7;border-bottom:1px solid #fbbf24;color:#78350f;padding:14px 20px 14px 20px;font-size:13.5px;line-height:1.55;text-align:center';
    const title = inApp ? T.videoInAppTitle : T.videoUnsupportedTitle;
    const btnLabel = inApp ? T.videoBtnExternal : T.videoBtnChrome;
    banner.innerHTML = `
      <b>${title}</b><br>
      ${T.videoBannerBody}
      <button type="button" id="ts-inapp-open-external" style="margin-left:10px;padding:5px 10px;background:#7c3aed;color:#fff;border:none;border-radius:6px;font-weight:600;cursor:pointer;font-size:12.5px">${btnLabel}</button>
    `;
    document.body.insertBefore(banner, document.body.firstChild);
    banner.querySelector('#ts-inapp-open-external').addEventListener('click', showInAppRedirectModal);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', show);
  } else {
    show();
  }
})();

function showInAppRedirectModal() {
  if (document.getElementById('ts-install-overlay')) return;
  const android = isAndroid();
  const ios = isIOS();
  const overlay = document.createElement('div');
  overlay.id = 'ts-install-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:1000;display:flex;align-items:center;justify-content:center;padding:20px';
  overlay.innerHTML = `
    <div style="background:var(--surface,#fff);border:1px solid var(--border,#e5e7eb);border-radius:14px;padding:22px;max-width:380px;font-size:14.5px;line-height:1.65;color:var(--text,#111)">
      <div style="font-weight:700;font-size:16px;margin-bottom:10px">${T.inAppModalTitle}</div>
      <p style="margin:0 0 14px 0;color:var(--muted,#666);font-size:13.5px">${T.inAppModalBody}</p>
      <div style="font-weight:600;margin-bottom:8px">${T.inAppHowto}</div>
      <ol style="padding-left:18px;margin:0 0 16px 0;font-size:13.5px">
        <li>${T.inAppStep1}</li>
        <li>${T.inAppStep2}</li>
        ${android ? `<li>${T.inAppStep3}</li>` : ''}
      </ol>
      ${android ? `
        <button type="button" id="ts-chrome-intent" style="width:100%;padding:10px;background:var(--primary,#2563eb);color:#fff;border:none;border-radius:8px;font-weight:600;cursor:pointer;font-size:14px;margin-bottom:8px">${T.inAppChromeTry}</button>
      ` : ''}
      <button type="button" id="ts-install-close" style="width:100%;padding:10px;background:${android || ios ? 'var(--bg,#f3f4f6)' : 'var(--primary,#2563eb)'};color:${android || ios ? 'var(--text,#111)' : '#fff'};border:1px solid var(--border,#e5e7eb);border-radius:8px;font-weight:600;cursor:pointer;font-size:14px">${T.closeBtn}</button>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector('#ts-install-close').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  const intentBtn = overlay.querySelector('#ts-chrome-intent');
  if (intentBtn) {
    intentBtn.addEventListener('click', () => {
      const path = location.href.replace(/^https?:\/\//, '');
      location.href = `intent://${path}#Intent;scheme=https;package=com.android.chrome;end`;
    });
  }
}

function showIosInstallModal() {
  if (document.getElementById('ts-install-overlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'ts-install-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:1000;display:flex;align-items:center;justify-content:center;padding:20px';
  overlay.innerHTML = `
    <div style="background:var(--surface,#fff);border:1px solid var(--border,#e5e7eb);border-radius:14px;padding:22px;max-width:360px;font-size:14.5px;line-height:1.65;color:var(--text,#111)">
      <div style="font-weight:700;font-size:16px;margin-bottom:12px">${T.iosInstallTitle}</div>
      <ol style="padding-left:18px;margin:0 0 16px 0">
        <li>${T.iosStep1}</li>
        <li>${T.iosStep2}</li>
        <li>${T.iosStep3}</li>
      </ol>
      <button type="button" id="ts-install-close" style="width:100%;padding:10px;background:var(--primary,#2563eb);color:#fff;border:none;border-radius:8px;font-weight:600;cursor:pointer;font-size:14px">${T.confirmBtn}</button>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector('#ts-install-close').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
}

function isToolsPage() {
  // 면책 banner = "모든 계산은 참고용 추정치". 계산기(/tools/)에서만 노출.
  // text/는 변환·카운트라 정확 — banner 부적절. image/test 등은 카테고리별로 별도 결정.
  // /tools/privacy·/tools/terms 는 root /privacy·/terms 로 이전된 stub 이므로 제외, /tools/404 도 도구 아님.
  const path = window.location.pathname;
  if (!path.includes('/tools/')) return false;
  if (/\/tools\/(privacy|terms|404)\b/.test(path)) return false;
  return true;
}

class SiteHeader extends HTMLElement {
  connectedCallback() {
    const path = window.location.pathname;
    const isCat = (slug) => path === '/' + slug + '/' || path.startsWith('/' + slug + '/');
    const cls = (slug) => 'nav-link' + (isCat(slug) ? ' active' : '');
    const altUrl = getAltLangUrl();
    const termsBase = LANG === 'en' ? `${BASE}/en/terms/` : `${BASE}/terms/`;
    // 테마 토글 초기 아이콘·타이틀 — 현재 화면이 다크/라이트 중 어느 쪽인지 판단해서 "반대"로 갈 아이콘 표시.
    // data-theme 명시값 우선, 없으면 OS prefers-color-scheme 따라감.
    const darkNow = document.documentElement.getAttribute('data-theme') === 'dark' ||
      (!document.documentElement.hasAttribute('data-theme') &&
       window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const themeIcon = darkNow ? T.themeLight : T.themeDark;
    const themeTitle = darkNow ? T.themeTitleToLight : T.themeTitleToDark;
    // Studios 드롭다운 아이콘 — 심플한 단색 라인 SVG(currentColor). 이모지 대신.
    const ICON_TOOLS = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="6.5" height="6.5" rx="1.3"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.3"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.3"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.3"/></svg>';
    const ICON_BLOG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12.5h6"/><path d="M9 16.5h4"/></svg>';
    const ICON_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
    const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
    const kbdHint = isMac ? '⌘K' : 'Ctrl K';
    const searchTitleText = T.searchTitle.replace('⌘K', kbdHint);
    const toolsHref = LANG === 'en' ? BASE + '/en/' : BASE + '/';
    const blogHref = LANG === 'en' ? BASE + '/blog/en/' : BASE + '/blog/ko/';
    const skipLinkHTML = `<a href="#main-content" class="skip-link">${T.skipToMain}</a>`;
    const headerHTML = `
      <header class="site-header">
        <a href="${LANG === 'en' ? BASE + '/en/' : BASE + '/'}" class="logo"><span class="r-logomark" aria-hidden="true">T</span>TayStudio</a>
        <nav class="site-nav">
          <a href="${LANG === 'en' ? BASE + '/en/tools/' : BASE + '/tools/'}" class="${cls('tools')}">${T.navTools}</a>
          <a href="${LANG === 'en' ? BASE + '/en/text/' : BASE + '/text/'}" class="${cls('text')}">${T.navText}</a>
          <a href="${LANG === 'en' ? BASE + '/en/image/' : BASE + '/image/'}" class="${cls('image')}">${T.navImage}</a>
          <a href="${LANG === 'en' ? BASE + '/en/pdf/' : BASE + '/pdf/'}" class="${cls('pdf')}">${T.navPdf}</a>
          <a href="${LANG === 'en' ? BASE + '/en/video/' : BASE + '/video/'}" class="${cls('video')}">${T.navVideo}</a>
          <span class="header-actions">
            <button type="button" class="nav-search-btn" data-open-search title="${searchTitleText}" aria-label="${searchTitleText}">
              ${ICON_SEARCH}<span class="nav-search-label">${T.searchLabel}</span><span class="nav-search-kbd">${kbdHint}</span>
            </button>
            <span class="nav-studios" data-studios>
              <button type="button" class="nav-studios-trigger" aria-haspopup="true" aria-expanded="false">${T.navStudios}<span class="nav-studios-caret" aria-hidden="true">▾</span></button>
              <span class="nav-studios-menu" role="menu">
                <a href="${toolsHref}" class="nav-studios-item is-current" role="menuitem" aria-current="page">
                  <span class="nsi-ic" aria-hidden="true">${ICON_TOOLS}</span>
                  <span class="nsi-tx"><b>Tools</b><small>${T.studioToolsDesc}</small></span>
                  <span class="nsi-cur">${T.studioCurrent}</span>
                </a>
                <a href="${blogHref}" class="nav-studios-item" role="menuitem">
                  <span class="nsi-ic" aria-hidden="true">${ICON_BLOG}</span>
                  <span class="nsi-tx"><b>Blog</b><small>${T.studioBlogDesc}</small></span>
                </a>
                <span class="nav-studios-more">${T.studiosMore}</span>
              </span>
            </span>
            <a href="${altUrl}" class="lang-toggle" title="${T.langToggleTitle}" rel="alternate" hreflang="${LANG === 'en' ? 'ko' : 'en'}">${LANG === 'en' ? 'KO' : 'EN'}</a>
            <button type="button" class="theme-toggle" title="${themeTitle}" aria-label="${themeTitle}">${themeIcon}</button>
          </span>
        </nav>
      </header>
    `;
    const showLangBanner = shouldShowLangBanner();
    const langBannerCopy = LANG === 'ko' ? T.langBannerForEnUser : T.langBannerForKoUser;
    const langBannerCTA = LANG === 'ko' ? T.langBannerCTAForEnUser : T.langBannerCTAForKoUser;
    const langBannerHTML = !showLangBanner ? '' : `
      <div id="ts-lang-banner" role="note" style="position:relative;background:rgba(37,99,235,0.08);border-bottom:1px solid rgba(37,99,235,0.25);padding:9px 44px 9px 20px;text-align:center;font-size:13px;line-height:1.5;color:var(--text)">
        ${langBannerCopy}
        <a href="${altUrl}" id="ts-lang-banner-cta" style="color:var(--primary);font-weight:600;text-decoration:none;margin-left:6px">${langBannerCTA}</a>
        <button id="ts-lang-banner-close" type="button" aria-label="${T.langBannerDismiss}" title="${T.langBannerDismiss}" style="position:absolute;top:50%;right:8px;transform:translateY(-50%);width:auto;padding:2px 8px;font-size:18px;font-weight:400;line-height:1;background:transparent;color:var(--muted);border:none;border-radius:4px;cursor:pointer">×</button>
      </div>
    `;
    const disclaimerHTML = !isToolsPage() ? '' : `
      <div id="ts-disclaimer" role="note" style="position:relative;background:rgba(245,158,11,0.08);border-bottom:1px solid rgba(245,158,11,0.25);padding:8px 44px 8px 20px;text-align:center;font-size:12.5px;line-height:1.5;color:var(--text)">
        ${T.disclaimerHTML}
        <a href="${termsBase}" style="color:var(--primary);text-decoration:none">${T.disclaimerLink}</a>
        <button id="ts-disclaimer-close" type="button" aria-label="${T.closeAriaLabel}" title="${T.closeTitle}" style="position:absolute;top:50%;right:8px;transform:translateY(-50%);width:auto;padding:2px 8px;font-size:18px;font-weight:400;line-height:1;background:transparent;color:var(--muted);border:none;border-radius:4px;cursor:pointer">×</button>
      </div>
    `;
    this.innerHTML = skipLinkHTML + headerHTML + langBannerHTML + disclaimerHTML;
    // lang banner: close (localStorage dismissed), CTA (lang-pref 저장), 헤더 토글 (lang-pref 저장)
    const langClose = this.querySelector('#ts-lang-banner-close');
    if (langClose) {
      langClose.addEventListener('click', () => {
        try { localStorage.setItem('taystudio.lang-banner-dismissed', '1'); } catch (_) {}
        this.querySelector('#ts-lang-banner')?.remove();
      });
    }
    const langCta = this.querySelector('#ts-lang-banner-cta');
    if (langCta) {
      langCta.addEventListener('click', () => {
        try { localStorage.setItem('taystudio.lang-pref', LANG === 'ko' ? 'en' : 'ko'); } catch (_) {}
      });
    }
    const langToggle = this.querySelector('.lang-toggle');
    if (langToggle) {
      langToggle.addEventListener('click', () => {
        try { localStorage.setItem('taystudio.lang-pref', LANG === 'ko' ? 'en' : 'ko'); } catch (_) {}
      });
    }
    // 테마 토글 — 현재 보이는 색 반대로 즉시 전환. 첫 클릭부터 항상 시각 변화 발생.
    // data-theme attribute 명시값 우선, 없으면 OS prefers-color-scheme 기준.
    const themeToggle = this.querySelector('.theme-toggle');
    if (themeToggle) {
      themeToggle.addEventListener('click', () => {
        const darkCur = document.documentElement.getAttribute('data-theme') === 'dark' ||
          (!document.documentElement.hasAttribute('data-theme') &&
           window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
        const next = darkCur ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        try { localStorage.setItem('taystudio.theme', next); } catch (_) {}
        // 아이콘·title 갱신 — 다음 클릭 시 도달할 모드 표시.
        const newDark = next === 'dark';
        themeToggle.innerHTML = newDark ? T.themeLight : T.themeDark;
        const newTitle = newDark ? T.themeTitleToLight : T.themeTitleToDark;
        themeToggle.title = newTitle;
        themeToggle.setAttribute('aria-label', newTitle);
      });
    }
    // Studios 드롭다운 — 데스크톱은 hover(CSS), 터치·키보드는 클릭 토글. 바깥 클릭/Esc 로 닫힘.
    const studios = this.querySelector('[data-studios]');
    if (studios) {
      const trigger = studios.querySelector('.nav-studios-trigger');
      const setOpen = (on) => { studios.classList.toggle('open', on); trigger.setAttribute('aria-expanded', on ? 'true' : 'false'); };
      trigger.addEventListener('click', (e) => { e.stopPropagation(); setOpen(!studios.classList.contains('open')); });
      document.addEventListener('click', (e) => { if (!studios.contains(e.target)) setOpen(false); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
    }
    const closeBtn = this.querySelector('#ts-disclaimer-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        const banner = this.querySelector('#ts-disclaimer');
        if (banner) banner.style.display = 'none';
      });
    }
  }
}

// Hero install card 자동 등록 — `[data-install-cta]` 마크업이 home (/, /en/) hero에 있음.
// site-chrome.js는 `<head>` blocking이라 body parsing 전 실행 → DOMContentLoaded 대기.
// 이전: 헤더에 install 버튼 박혀 layout shift (영/한 토글과 함께 자리 변동) → 5/10 hero로 이전.
(function registerHeroInstallButtons() {
  function init() {
    const buttons = document.querySelectorAll('[data-install-cta]');
    if (!buttons.length) return;
    for (const btn of buttons) {
      installButtonRefs.push(btn);
      btn.addEventListener('click', handleInstallClick);
    }
    syncInstallButtons();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

// 도구 검색 필터 — hub 페이지의 #toolSearch 발견 시 자동 활성.
// data-keywords + name + desc 매칭. 검색 중 빈 카테고리·추천·배너 자동 숨김.
(function toolSearchFilter() {
  function init() {
    const search = document.getElementById('toolSearch');
    if (!search) return;
    const cards = Array.from(document.querySelectorAll('.tool-grid .tool-card'));
    if (!cards.length) return;
    const sections = Array.from(document.querySelectorAll('.category-section'));
    const hideWhileSearching = Array.from(document.querySelectorAll('.featured-section, .season-banner, .category-pills'));
    const wrap = search.closest('.tool-search');
    const clearBtn = wrap && wrap.querySelector('.ts-clear');
    const noResultEl = document.getElementById('toolNoResult');

    function filter() {
      const q = search.value.trim().toLowerCase();
      let visible = 0;
      for (const c of cards) {
        const text = (c.textContent + ' ' + (c.dataset.keywords || '')).toLowerCase();
        const match = !q || text.includes(q);
        c.style.display = match ? '' : 'none';
        if (match) visible++;
      }
      for (const sec of sections) {
        const secCards = sec.querySelectorAll('.tool-grid .tool-card');
        if (!secCards.length) continue;
        const anyVisible = Array.from(secCards).some(c => c.style.display !== 'none');
        sec.style.display = anyVisible ? '' : 'none';
      }
      for (const el of hideWhileSearching) el.style.display = q ? 'none' : '';
      if (q) document.querySelectorAll('.category-pills .pill.active').forEach(p => p.classList.remove('active'));
      if (wrap) wrap.classList.toggle('has-value', q.length > 0);
      if (noResultEl) noResultEl.hidden = visible > 0 || q.length === 0;
    }

    search.addEventListener('input', filter);
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        search.value = '';
        filter();
        search.focus();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t === search) return;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      e.preventDefault();
      search.focus();
    });
    search.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && search.value) { search.value = ''; filter(); }
    });

    // 카테고리 필 인터랙티브 필터
    const pillsNav = document.querySelector('.category-pills');
    if (pillsNav && sections.length > 1) {
      if (!pillsNav.querySelector('[data-cat-all]')) {
        const allPill = document.createElement('button');
        allPill.type = 'button';
        allPill.className = 'pill active';
        allPill.setAttribute('data-cat-all', '1');
        allPill.innerHTML = (LANG === 'en' ? 'All' : '전체') + `<span class="count">${cards.length}</span>`;
        pillsNav.insertBefore(allPill, pillsNav.firstChild);
      }
      pillsNav.addEventListener('click', (e) => {
        const pill = e.target.closest('.pill');
        if (!pill) return;
        e.preventDefault();
        if (search.value) { search.value = ''; filter(); }
        pillsNav.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        const targetHref = pill.getAttribute('href') || '';
        if (pill.hasAttribute('data-cat-all') || !targetHref.startsWith('#')) {
          sections.forEach(s => { s.style.display = ''; });
          return;
        }
        const targetId = targetHref.slice(1);
        sections.forEach(s => { s.style.display = (s.id === targetId) ? '' : 'none'; });
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

// 최근 사용한 도구 기록 + 글로벌 ⌘K Command Palette + 결과 복사 버튼
(function globalQuickSearchAndRecent() {
  const RECENT_KEY = 'taystudio.recentTools';
  const MAX_RECENT = 6;
  const CAT_LABELS = LANG === 'en'
    ? { tools: 'Calculator', image: 'Image', pdf: 'PDF', video: 'Video', text: 'Text' }
    : { tools: '계산기', image: '이미지', pdf: 'PDF', video: '동영상', text: '텍스트' };

  const SEARCH_ALIASES = {
    '/tools/salary/': '월급 연봉 실수령 세후 급여',
    '/tools/brokerage/': '복비 부동산 수수료 중개보수',
    '/tools/acqtax/': '집살때 취득세 부동산세금',
    '/tools/capgain/': '양도세 비과세 1주택',
    '/tools/comprehensive/': '종소세 5월 세금 프리랜서',
    '/tools/year-end/': '13월 월급 환급 연말정산',
    '/tools/weekly-pay/': '알바 주휴 15시간',
    '/tools/hourly/': '최저시급 알바 월급환산',
    '/tools/severance/': '퇴사 퇴직금',
    '/tools/unemployment/': '실업급여 구직급여',
    '/tools/parental-leave/': '육아휴직 6+6 급여',
    '/tools/growth/': '아기 키 몸무게 백분위 영유아',
    '/tools/baby-clothes/': '아기옷 신생아 사이즈',
    '/tools/baby-formula/': '분유 신생아 수유',
    '/tools/pregnancy/': '임신 출산 예정일 주수',
    '/tools/age/': '만나이 나이계산',
    '/tools/loan/': '주담대 대출 원리금 이자',
    '/image/compress/': '사진 용량 줄이기 카톡 압축',
    '/image/bg-remove/': '누끼 배경지우기 투명',
    '/image/heic-to-jpg/': '아이폰 사진 변환 heic jpg',
    '/image/id-photo/': '여권사진 이력서 증명사진 민증',
    '/image/ocr/': '사진 글자 추출 텍스트 변환',
    '/image/mosaic/': '얼굴 모자이크 블러 가리기 번호판',
    '/image/exif-remove/': 'gps 위치정보 사진 메타데이터 삭제',
    '/image/photo-to-gif/': '움짤 만들기 사진 gif',
    '/pdf/pdf-merge/': 'pdf 합치기 병합',
    '/pdf/pdf-split/': 'pdf 자르기 나누기 분할',
    '/pdf/pdf-unlock/': 'pdf 비번 비밀번호 해제 풀기',
    '/pdf/pdf-encrypt/': 'pdf 잠금 암호 비밀번호 설정',
    '/pdf/pdf-esign/': '전자서명 사인 계약서',
    '/video/to-gif/': '움짤 영상 gif 변환 짤',
    '/video/to-mp3/': '음원 추출 오디오 mp3',
    '/video/compress/': '영상 용량 줄이기 카톡 동영상 압축',
    '/text/symbols/': '특수문자 이모지 카오모지 인스타',
    '/text/sns-format/': '인스타 줄바꿈 공백 해시태그',
    '/text/kbd-convert/': '한영타 오타 dkssudgktpdy',
    '/text/counter/': '글자수 자소서 공백 바이트',
  };

  const POPULAR_PATHS = LANG === 'en'
    ? ['/en/video/to-gif/', '/en/image/compress/', '/en/pdf/pdf-merge/', '/en/image/id-photo/', '/en/tools/bmi/', '/en/text/counter/']
    : ['/video/to-gif/', '/text/symbols/', '/tools/salary/', '/image/compress/', '/pdf/pdf-merge/', '/image/id-photo/'];

  function getCategory(p) {
    const clean = p.replace(/^\/en/, '');
    const m = clean.match(/^\/(tools|image|pdf|video|text)\//);
    return m ? m[1] : '';
  }
  function isToolDetailPath(p) {
    const clean = p.replace(/^\/en/, '');
    return /^\/(tools|image|pdf|video|text)\/[^/]+\/?$/.test(clean) && !/\/(privacy|terms|404)\/?$/.test(clean);
  }
  function getRecentTools() {
    try {
      const raw = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw.filter(x => x && x.path && x.title && (LANG === 'en' ? x.path.startsWith('/en/') : !x.path.startsWith('/en/')));
    } catch (_) { return []; }
  }
  function clearRecentTools() {
    try { localStorage.removeItem(RECENT_KEY); } catch (_) {}
  }
  function recordCurrentTool() {
    const path = location.pathname.endsWith('/') ? location.pathname : location.pathname + '/';
    if (!isToolDetailPath(path)) return;
    const h1 = document.querySelector('h1');
    let title = h1 ? h1.textContent.replace(/\s+/g, ' ').trim() : document.title.split('|')[0].trim();
    title = title.replace(/\s*202\d년\s*기준\s*$/, '').trim();
    if (!title) return;
    const cat = getCategory(path);
    try {
      const prev = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      const next = [{ path, title, cat }, ...(Array.isArray(prev) ? prev.filter(x => x && x.path !== path) : [])].slice(0, MAX_RECENT * 2);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch (_) {}
  }

  let catalogPromise = null;
  function loadCatalog() {
    if (catalogPromise) return catalogPromise;
    catalogPromise = fetch('/common/tool-titles.json')
      .then(r => r.json())
      .then(map => {
        const items = [];
        for (const [path, rawTitle] of Object.entries(map)) {
          const isEnPath = path.startsWith('/en/');
          if (LANG === 'en' ? !isEnPath : isEnPath) continue;
          if (!isToolDetailPath(path)) continue;
          const cat = getCategory(path);
          const title = String(rawTitle).replace(/&amp;/g, '&');
          const alias = SEARCH_ALIASES[path] || '';
          items.push({
            path, title, cat, catLabel: CAT_LABELS[cat] || cat,
            haystack: (title + ' ' + (CAT_LABELS[cat] || '') + ' ' + path + ' ' + alias).toLowerCase()
          });
        }
        return items;
      })
      .catch(() => []);
    return catalogPromise;
  }

  let backdrop = null, inputEl = null, listEl = null, activeIdx = 0, currentItems = [];

  function ensureModal() {
    if (backdrop) return;
    backdrop = document.createElement('div');
    backdrop.className = 'ts-cmdk-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', T.searchTitle);
    backdrop.innerHTML = `
      <div class="ts-cmdk">
        <div class="ts-cmdk-head">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input type="search" class="ts-cmdk-input" placeholder="${T.searchPlaceholder}" autocomplete="off" spellcheck="false">
          <button type="button" class="ts-cmdk-esc">ESC</button>
        </div>
        <div class="ts-cmdk-list" role="listbox"></div>
        <div class="ts-cmdk-foot">
          <span><kbd>↑</kbd> <kbd>↓</kbd> ${T.searchFootNav}  <kbd>Enter</kbd> ${T.searchFootOpen}</span>
          <span>TayStudio</span>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    inputEl = backdrop.querySelector('.ts-cmdk-input');
    listEl = backdrop.querySelector('.ts-cmdk-list');
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeSearch(); });
    backdrop.querySelector('.ts-cmdk-esc').addEventListener('click', closeSearch);
    inputEl.addEventListener('input', () => renderList(inputEl.value));
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); closeSearch(); return; }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (currentItems.length) { activeIdx = (activeIdx + 1) % currentItems.length; updateActive(); }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (currentItems.length) { activeIdx = (activeIdx - 1 + currentItems.length) % currentItems.length; updateActive(); }
      } else if (e.key === 'Enter') {
        const chosen = currentItems[activeIdx];
        if (chosen) { e.preventDefault(); location.href = chosen.path; }
      }
    });
  }

  function updateActive() {
    if (!listEl) return;
    listEl.querySelectorAll('.ts-cmdk-item').forEach((el, idx) => {
      const on = idx === activeIdx;
      el.classList.toggle('is-active', on);
      if (on) el.scrollIntoView({ block: 'nearest' });
    });
  }

  async function renderList(query) {
    const catalog = await loadCatalog();
    const q = (query || '').trim().toLowerCase();
    const esc = window.TayStudio.escapeHtml;
    let html = '';
    currentItems = [];
    if (!q) {
      const recent = getRecentTools().slice(0, 4);
      if (recent.length) {
        html += `<div class="ts-cmdk-group">${T.searchRecent}</div>`;
        for (const r of recent) {
          const item = { path: r.path, title: r.title, catLabel: CAT_LABELS[r.cat] || '' };
          currentItems.push(item);
          html += `<a class="ts-cmdk-item" href="${esc(item.path)}" role="option"><span class="ts-cmdk-item-title">${esc(item.title)}</span><span class="ts-cmdk-cat">${esc(item.catLabel)}</span></a>`;
        }
      }
      const recentSet = new Set(recent.map(r => r.path));
      const pop = POPULAR_PATHS.map(p => catalog.find(c => c.path === p)).filter(c => c && !recentSet.has(c.path));
      if (pop.length) {
        html += `<div class="ts-cmdk-group">${T.searchPopular}</div>`;
        for (const item of pop) {
          currentItems.push(item);
          html += `<a class="ts-cmdk-item" href="${esc(item.path)}" role="option"><span class="ts-cmdk-item-title">${esc(item.title)}</span><span class="ts-cmdk-cat">${esc(item.catLabel)}</span></a>`;
        }
      }
    } else {
      const terms = q.split(/\s+/).filter(Boolean);
      const matched = catalog.filter(c => terms.every(t => c.haystack.includes(t))).slice(0, 20);
      if (!matched.length) html = `<div class="ts-cmdk-empty">${T.searchEmpty}</div>`;
      else {
        html += `<div class="ts-cmdk-group">${T.searchResults} (${matched.length})</div>`;
        for (const item of matched) {
          currentItems.push(item);
          html += `<a class="ts-cmdk-item" href="${esc(item.path)}" role="option"><span class="ts-cmdk-item-title">${esc(item.title)}</span><span class="ts-cmdk-cat">${esc(item.catLabel)}</span></a>`;
        }
      }
    }
    listEl.innerHTML = html;
    activeIdx = 0;
    updateActive();
  }

  function openSearch(initialQuery) {
    ensureModal();
    backdrop.classList.add('open');
    document.body.style.overflow = 'hidden';
    if (typeof initialQuery === 'string') inputEl.value = initialQuery;
    renderList(inputEl.value);
    setTimeout(() => { inputEl.focus(); inputEl.select(); }, 20);
  }
  function closeSearch() {
    if (!backdrop) return;
    backdrop.classList.remove('open');
    document.body.style.overflow = '';
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-open-search]')) { e.preventDefault(); openSearch(''); }
  });
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      if (backdrop && backdrop.classList.contains('open')) closeSearch();
      else openSearch('');
    } else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (document.getElementById('toolSearch')) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      e.preventDefault();
      openSearch('');
    }
  });

  function attachResultCopyButtons() {
    document.querySelectorAll('.result').forEach((box) => {
      if (!box.querySelector('.result-value') || box.querySelector('.ts-result-copy, [data-copy-btn]')) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ts-result-copy';
      btn.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>${T.copyResult}</span>`;
      btn.addEventListener('click', () => {
        const lines = [];
        const h1 = document.querySelector('h1');
        if (h1) lines.push(h1.textContent.replace(/\s+/g, ' ').trim());
        const lbl = box.querySelector('.result-label'), val = box.querySelector('.result-value'), sub = box.querySelector('.result-sub');
        if (lbl && val) lines.push(`${lbl.textContent.trim()}: ${val.textContent.trim()}`);
        else if (val) lines.push(val.textContent.trim());
        if (sub && sub.textContent.trim()) lines.push(sub.textContent.trim());
        box.querySelectorAll('.breakdown-row').forEach((row) => {
          const rLbl = row.querySelector('.label')?.textContent?.trim(), rVal = row.querySelector('.value')?.textContent?.trim();
          if (rLbl && rVal) lines.push(`- ${rLbl}: ${rVal}`);
        });
        const text = lines.join('\n');
        if (!text) return;
        navigator.clipboard?.writeText(text).then(() => {
          btn.classList.add('copied');
          btn.querySelector('span').textContent = T.copiedResult;
          window.TayStudio?.showToast?.(T.copiedToast, { duration: 1800 });
          setTimeout(() => { btn.classList.remove('copied'); btn.querySelector('span').textContent = T.copyResult; }, 1800);
        }).catch(() => {});
      });
      box.appendChild(btn);
    });
  }

  // 깔끔한 Lucide 라인 SVG + 비비드 시맨틱 컬러 매핑 (도구 성격별 직관적 구분)
  const ICON_MAP = {
    // 부동산 (amber/orange)
    'tools/brokerage': ['handshake', 'amber'], 'tools/acqtax': ['house-plus', 'orange'],
    'tools/property-tax': ['building-2', 'amber'], 'tools/comp-property': ['landmark', 'orange'],
    'tools/capgain': ['house', 'amber'], 'tools/rent-convert': ['arrow-left-right', 'orange'],
    // 금융·세금 (blue/sky/teal/emerald)
    'tools/salary': ['won-bill', 'blue'], 'tools/year-end': ['refund-won', 'sky'],
    'tools/comprehensive': ['receipt', 'blue'], 'tools/vat': ['percent', 'indigo'],
    'tools/inheritance': ['scroll', 'violet'], 'tools/gifttax': ['gift', 'pink'],
    'tools/insurance': ['shield-check', 'teal'], 'tools/loan': ['landmark', 'blue'],
    'tools/savings': ['piggy-bank', 'emerald'], 'tools/compound': ['trending-up', 'emerald'],
    // 근로·고용 (indigo/sky)
    'tools/hourly': ['clock', 'indigo'], 'tools/weekly-pay': ['calendar-check', 'blue'],
    'tools/annual-leave': ['palmtree', 'teal'], 'tools/severance': ['briefcase', 'indigo'],
    'tools/unemployment': ['door-open', 'sky'], 'tools/parental-leave': ['baby', 'pink'],
    // 임신·육아 (pink/rose)
    'tools/pregnancy': ['calendar-heart', 'pink'], 'tools/ovulation': ['calendar-days', 'rose'],
    'tools/baby-formula': ['milk', 'sky'], 'tools/baby-clothes': ['shirt', 'pink'],
    'tools/growth': ['chart-line', 'violet'], 'tools/baby-names': ['sparkles', 'pink'],
    // 자동차 (sky/cyan)
    'tools/cartax': ['car-front', 'sky'], 'tools/cartax-yearly': ['car', 'cyan'],
    // 건강 (emerald/rose/orange)
    'tools/bmi': ['scale', 'emerald'], 'tools/calorie': ['flame', 'orange'],
    'tools/body-fat': ['ruler', 'teal'], 'tools/ideal-weight': ['weight', 'emerald'],
    'tools/heart-rate': ['heart-pulse', 'rose'],
    // 디지털·기기 (cyan/indigo)
    'tools/storage': ['hard-drive', 'cyan'], 'tools/monitor': ['monitor', 'indigo'],
    // 생활 (violet/amber)
    'tools/age': ['cake', 'pink'], 'tools/dday': ['calendar-clock', 'violet'],
    // 이미지 (기능이 바로 보이는 커스텀 픽토그램)
    'image/compress': ['img-compress', 'blue'], 'image/resize': ['scaling', 'indigo'],
    'image/format-convert': ['img-convert', 'sky'], 'image/heic-to-jpg': ['heic-jpg', 'cyan'],
    'image/crop': ['crop', 'violet'], 'image/merge': ['grid-3x3', 'indigo'],
    'image/watermark': ['stamp', 'amber'], 'image/mosaic': ['mosaic-grid', 'rose'],
    'image/id-photo': ['id-portrait', 'blue'], 'image/qr-gen': ['qr-code', 'emerald'],
    'image/qr-scan': ['scan-line', 'teal'], 'image/ocr': ['scan-text', 'sky'],
    'image/bg-remove': ['bg-cutout', 'pink'], 'image/exif-remove': ['map-pin-off', 'rose'],
    'image/gif-compress': ['gif-compress', 'orange'], 'image/photo-to-gif': ['gif-badge', 'amber'],
    'image/color-picker': ['pipette', 'violet'], 'image/favicon-gen': ['favicon-tab', 'pink'],
    // PDF (성격별 컬러 구분)
    'pdf/pdf-merge': ['files', 'rose'], 'pdf/pdf-split': ['split', 'orange'],
    'pdf/pdf-edit': ['file-pen', 'blue'], 'pdf/pdf-stamp': ['stamp', 'violet'],
    'pdf/img-to-pdf': ['file-image', 'sky'], 'pdf/pdf-to-image': ['file-output', 'cyan'],
    'pdf/pdf-encrypt': ['lock', 'amber'], 'pdf/pdf-unlock': ['lock-open', 'emerald'],
    'pdf/pdf-esign': ['signature', 'indigo'], 'pdf/pdf-annotate': ['highlighter', 'pink'],
    // 텍스트 (기능 대변 픽토그램)
    'text/counter': ['text-count', 'emerald'], 'text/kbd-convert': ['ko-en', 'blue'],
    'text/sns-format': ['hash', 'pink'], 'text/symbols': ['symbols-stars', 'amber'],
    'text/ascii-banner': ['case-upper', 'violet'],
    // 동영상
    'video/compress': ['shrink', 'amber'], 'video/trim': ['scissors', 'rose'],
    'video/rotate': ['rotate-cw', 'blue'], 'video/to-gif': ['gif-badge', 'violet'],
    'video/to-mp3': ['music', 'emerald'],
  };
  const CAT_DEFAULT_ICON = { tools: 'calculator', image: 'image', pdf: 'pdf-badge', text: 'text-count', video: 'video-play' };

  function makeUseSvg(id) {
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="/common/icons.svg?v=3#${id}"/></svg>`;
  }

  function upgradePageIcons() {
    document.querySelectorAll('.tool-card, .featured-card').forEach((card) => {
      const iconEl = card.querySelector('.icon');
      if (!iconEl || iconEl.querySelector('svg')) return;
      try {
        const u = new URL(card.getAttribute('href') || '', location.href);
        const clean = u.pathname.replace(/^\/en\//, '/').replace(/^\/|\/$/g, '');
        const cat = clean.split('/')[0];
        const entry = ICON_MAP[clean];
        const sym = entry ? entry[0] : CAT_DEFAULT_ICON[cat];
        // 허브 내부는 카테고리 단일 브랜드 톤(ic-tools / ic-image / ic-pdf / ic-text / ic-video)으로 통일
        const tone = CAT_DEFAULT_ICON[cat] ? cat : (entry ? entry[1] : 'tools');
        if (sym) {
          iconEl.innerHTML = makeUseSvg(sym);
          if (tone) iconEl.classList.add('ic-' + tone);
        }
      } catch (_) {}
    });
    // 2) 허브 검색 아이콘
    document.querySelectorAll('.tool-search .ts-icon').forEach((el) => {
      if (!el.querySelector('svg')) el.innerHTML = makeUseSvg('search');
    });
    const warnSvg = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#d97706" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;vertical-align:-3px;margin-right:5px" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
    const tipSvg = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#2563eb" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;vertical-align:-3px;margin-right:5px" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
    // 3) 프라이버시 안내 자물쇠 아이콘 (.icon 래퍼 유무 모두 처리)
    document.querySelectorAll('.privacy-box .icon').forEach((el) => {
      if (!el.querySelector('svg')) el.innerHTML = makeUseSvg('shield-check');
    });
    document.querySelectorAll('.privacy-box').forEach((box) => {
      if (box.querySelector('.icon')) return;
      if (/^\s*🔒\s*/.test(box.innerHTML)) {
        box.innerHTML = box.innerHTML.replace(/^\s*🔒\s*/, '<svg viewBox="0 0 24 24" width="18" height="18" style="vertical-align:-3px;margin-right:5px" aria-hidden="true"><use href="/common/icons.svg?v=3#shield-check"/></svg>');
      } else if (/^\s*📱\s*/.test(box.innerHTML)) {
        box.innerHTML = box.innerHTML.replace(/^\s*📱\s*/, tipSvg);
      }
    });
    // 4) 파일 드롭존 아이콘 + 모바일 줄바꿈 정리 (단어 1개/1글자 고아 줄바꿈 방지)
    document.querySelectorAll('.file-drop-zone .drop-icon').forEach((el) => {
      if (!el.querySelector('svg')) el.innerHTML = makeUseSvg('upload');
    });
    document.querySelectorAll('.file-drop-zone .drop-title').forEach((el) => {
      if (el.querySelector('.drop-nowrap')) return;
      const html = el.innerHTML;
      const next = html.replace(
        /(\s+)(or click to (?:select|choose)(?:\s+images)?|클릭해서 선택(?:\s*\([^)]+\))?)(\s*)$/,
        '$1<span class="drop-nowrap">$2</span>$3'
      );
      if (next !== html) el.innerHTML = next;
    });
    // 4-b) 주의(.note) / 팁 안내 이모지 → 통일된 벡터 SVG
    document.querySelectorAll('.note, .pa-note').forEach((el) => {
      if (/^\s*⚠️?\s*/.test(el.innerHTML)) el.innerHTML = el.innerHTML.replace(/^\s*⚠️?\s*/, warnSvg);
    });
    document.querySelectorAll('p.small, .help-tip, #helpTip').forEach((el) => {
      if (/^\s*💡\s*/.test(el.innerHTML)) el.innerHTML = el.innerHTML.replace(/^\s*💡\s*/, tipSvg);
    });
    // 5) 시즌 배너 아이콘
    document.querySelectorAll('.season-banner .icon').forEach((el) => {
      if (!el.querySelector('svg')) el.innerHTML = makeUseSvg('calendar-days');
    });
  }

  window.TayStudio = window.TayStudio || {};
  window.TayStudio.openSearch = openSearch;
  window.TayStudio.getRecentTools = getRecentTools;
  window.TayStudio.clearRecentTools = clearRecentTools;
  window.TayStudio.loadCatalog = loadCatalog;

  function onReady() { recordCurrentTool(); attachResultCopyButtons(); upgradePageIcons(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady);
  else onReady();
})();

class SiteFooter extends HTMLElement {
  connectedCallback() {
    const aboutHref = LANG === 'en' ? `${BASE}/en/about/` : `${BASE}/about/`;
    const privacyHref = LANG === 'en' ? `${BASE}/en/privacy/` : `${BASE}/privacy/`;
    const termsHref = LANG === 'en' ? `${BASE}/en/terms/` : `${BASE}/terms/`;
    const sitemapHref = LANG === 'en' ? `${BASE}/en/sitemap/` : `${BASE}/sitemap/`;
    const sitemapLabel = LANG === 'en' ? 'Site Map' : '사이트맵';
    const blogHref = LANG === 'en' ? `${BASE}/blog/en/` : `${BASE}/blog/ko/`;
    const blogLabel = LANG === 'en' ? 'Blog' : '블로그';
    this.innerHTML = `
      <footer class="site-footer">
        <div class="site-footer-inner">
          <div class="site-footer-links">
            <a href="${aboutHref}">${T.about}</a>
            <a href="${blogHref}">${blogLabel}</a>
            <a href="${privacyHref}">${T.privacy}</a>
            <a href="${termsHref}">${T.terms}</a>
            <a href="${sitemapHref}">${sitemapLabel}</a>
          </div>
          <div class="site-footer-meta">
            <span>${T.footerNote}</span>
            <span>|</span>
            <span>© 2026 TayStudio</span>
          </div>
        </div>
      </footer>
    `;
  }
}

customElements.define('site-header', SiteHeader);
customElements.define('site-footer', SiteFooter);

// a11y skip-link 타겟 — 모든 페이지의 첫 <main>에 id="main-content" 자동 부여.
// 60+ 페이지에 일일이 마크업 박을 필요 없이 site-chrome.js 한 곳에서 처리.
// 이미 id 있는 경우(다른 용도) 덮어쓰지 않음 — 빈 경우만 채움.
(function ensureMainId() {
  function apply() {
    const main = document.querySelector('main');
    if (main && !main.id) main.id = 'main-content';
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  } else {
    apply();
  }
})();

// 언어 환영 카드 — root·/en/ home hero에 박힌 <aside.lang-welcome-card data-target-lang="...">.
// shouldShowLangBanner()와 같은 조건(브라우저 mismatch + dismiss·lang-pref 미설정)에서 visible.
// banner와 localStorage 키 공유 → 카드 dismiss 또는 CTA 클릭 시 banner도 함께 사라짐 (UX 일관).
function setupLangWelcomeCard() {
  if (!shouldShowLangBanner()) return;
  const targetLang = LANG === 'ko' ? 'en' : 'ko';
  const card = document.querySelector(`.lang-welcome-card[data-target-lang="${targetLang}"]`);
  if (!card) return;
  card.removeAttribute('hidden');
  const cta = card.querySelector('[data-card-cta]');
  if (cta) {
    cta.addEventListener('click', () => {
      try { localStorage.setItem('taystudio.lang-pref', targetLang); } catch (_) {}
    });
  }
  const dismiss = card.querySelector('[data-card-dismiss]');
  if (dismiss) {
    dismiss.addEventListener('click', () => {
      try { localStorage.setItem('taystudio.lang-banner-dismissed', '1'); } catch (_) {}
      card.setAttribute('hidden', '');
      document.querySelector('#ts-lang-banner')?.remove();
    });
  }
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setupLangWelcomeCard);
} else {
  setupLangWelcomeCard();
}

// smooth-details — <details> 접기/펴기에 height 트랜지션. .faq · .disclosure-group · .hub-faq 컨테이너 안의 details에 자동 적용.
// prefers-reduced-motion 사용자는 native 즉시 toggle 유지.
(function smoothDetails() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const SELECTOR = '.faq details, .disclosure-group details, .hub-faq details';

  function pickContent(details) {
    // .body (disclosure-group) · .answer (faq·hub-faq) 우선
    const explicit = details.querySelector(':scope > .body, :scope > .answer');
    if (explicit) return explicit;
    // fallback — summary 다음 첫 element
    for (const child of details.children) {
      if (child.tagName !== 'SUMMARY') return child;
    }
    return null;
  }

  function enhance(details) {
    if (details.dataset.sdInit === '1') return;
    const summary = details.querySelector(':scope > summary');
    const content = pickContent(details);
    if (!summary || !content) return;
    details.dataset.sdInit = '1';
    details.classList.add('sd-anim');

    let animating = false;

    summary.addEventListener('click', (e) => {
      e.preventDefault();
      if (animating) return;
      animating = true;

      if (details.open) {
        // ─── collapse ───
        // 1) 현재 정상 height·padding을 inline에 명시 (시작 frame 안정)
        const cs = getComputedStyle(content);
        const padT = cs.paddingTop;
        const padB = cs.paddingBottom;
        const h = content.scrollHeight;
        content.style.height = h + 'px';
        content.style.paddingTop = padT;
        content.style.paddingBottom = padB;
        content.style.opacity = '1';
        content.offsetHeight; // 강제 reflow
        // 2) 다음 frame에 모든 트랜지션 동시 시작 (height·padding·opacity + sd-closing 색)
        requestAnimationFrame(() => {
          details.classList.add('sd-closing');
          content.style.height = '0px';
          content.style.paddingTop = '0px';
          content.style.paddingBottom = '0px';
          content.style.opacity = '0';
        });
        const onEnd = (ev) => {
          if (ev.target !== content) return;
          if (ev.propertyName !== 'height') return;
          content.removeEventListener('transitionend', onEnd);
          // transition disable → open=false + sd-closing 제거 + inline 제거 → reflow → transition 복원
          content.style.transition = 'none';
          details.open = false;
          details.classList.remove('sd-closing');
          content.style.height = '';
          content.style.paddingTop = '';
          content.style.paddingBottom = '';
          content.style.opacity = '';
          content.offsetHeight; // reflow 강제
          content.style.transition = '';
          animating = false;
        };
        content.addEventListener('transitionend', onEnd);
      } else {
        // ─── expand ───
        // 1) transition 일시 disable — 측정 시 padding 트랜지션이 0→정상값으로 진행하면 잘못 측정됨
        content.style.transition = 'none';
        details.open = true;
        content.style.height = 'auto';
        content.style.paddingTop = '';
        content.style.paddingBottom = '';
        content.style.opacity = '0';
        content.offsetHeight; // reflow — transition none이라 padding 즉시 정상값
        const target = content.scrollHeight; // ← 정확한 target (padding 포함)
        // 2) 시작점 (모든 0)으로 되돌림 (여전히 transition none)
        content.style.height = '0px';
        content.style.paddingTop = '0px';
        content.style.paddingBottom = '0px';
        content.offsetHeight;
        // 3) transition 복원 후 다음 frame에 target 값으로 동시 트랜지션
        requestAnimationFrame(() => {
          content.style.transition = '';
          requestAnimationFrame(() => {
            content.style.height = target + 'px';
            content.style.paddingTop = '';
            content.style.paddingBottom = '';
            content.style.opacity = '1';
          });
        });
        const onEnd = (ev) => {
          if (ev.target !== content) return;
          if (ev.propertyName !== 'height') return;
          content.removeEventListener('transitionend', onEnd);
          // jitter 방지 — transition disable + inline 제거 + reflow + 복원
          content.style.transition = 'none';
          content.style.height = '';
          content.style.paddingTop = '';
          content.style.paddingBottom = '';
          content.style.opacity = '';
          content.offsetHeight;
          content.style.transition = '';
          animating = false;
        };
        content.addEventListener('transitionend', onEnd);
      }
    });
  }

  function scan(root) {
    (root || document).querySelectorAll(SELECTOR).forEach(enhance);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => scan(document));
  } else {
    scan(document);
  }

  // 동적 추가된 details도 자동 대응
  // 주의: document.body 가 null 일 수 있으니 DOMContentLoaded 이후 실행
  function setupObserver() {
    if (typeof MutationObserver !== 'function' || !document.body) return;
    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((n) => {
          if (n.nodeType !== 1) return;
          if (n.matches && n.matches(SELECTOR)) enhance(n);
          if (n.querySelectorAll) n.querySelectorAll(SELECTOR).forEach(enhance);
        });
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) {
    setupObserver();
  } else {
    document.addEventListener('DOMContentLoaded', setupObserver);
  }
})();

// PWA Service Worker — 사이트 전체 scope `/`. 60+ 페이지에 인라인 register 두는 대신 한 군데로 통합.
// 기존 `/tools/sw.js`(scope `./tools/`) 등록은 자동 정리 — root SW로 마이그레이션.
(function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const ALLOWED = ['taystudios.com', 'www.taystudios.com', 'taystudio.github.io', 'localhost', '127.0.0.1'];
  if (!ALLOWED.includes(location.hostname)) return;

  const hadController = !!navigator.serviceWorker.controller;
  let swReloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || swReloaded) return;
    swReloaded = true;
    try {
      const last = Number(sessionStorage.getItem('ts_sw_reload_ts') || '0');
      if (Date.now() - last < 10000) return;
      sessionStorage.setItem('ts_sw_reload_ts', String(Date.now()));
    } catch (_) {}
    location.reload();
  });

  window.addEventListener('load', async () => {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        const url = reg.active?.scriptURL || '';
        if (url.endsWith('/tools/sw.js')) {
          try { await reg.unregister(); } catch (_) {}
        }
      }
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
      try { reg.update(); } catch (_) {}
    } catch (_) {
      // SW 등록 실패해도 페이지 동작에는 영향 없음
    }
  });

  /* ── 확인된 사람 비콘 ── (JS 실행+실제 렌더한 브라우저만 기록 → 봇 대부분 자동 제외.
     GoatCounter식 클라이언트 신호. 봇/데이터센터·내방문(tay_nolog)·대시보드는 worker 가 재차 필터.) */
  try {
    if (location.pathname.indexOf('/dashboard') !== 0 && document.cookie.indexOf('tay_nolog=1') === -1) {
      const _beacon = () => {
        if (document.visibilityState !== 'visible') return;   // 백그라운드/prerender 제외
        try {
          navigator.sendBeacon('/_stats/beacon?p=' + encodeURIComponent(location.pathname) +
            '&r=' + encodeURIComponent(document.referrer || ''));
        } catch (_) {}
      };
      // 렌더 후 1.2초 뒤 1회 — 즉시 이탈하는 크롤러/스캐너 제외
      if (document.readyState === 'complete') setTimeout(_beacon, 1200);
      else window.addEventListener('load', () => setTimeout(_beacon, 1200));
    }
  } catch (_) {}
})();

/* ── 도구 페이지 광고 (AdFit) — 기존 .ad-slot 앵커에 300x250 1개.
   광고단위 1개는 페이지당 1회라 모든 도구 페이지에서 재사용 가능(다른 URL=다른 페이지).
   진입 즉시 노출 X — 계산기는 결과가 나오면, 그 외 도구는 첫 스크롤 후 노출(덜 거슬리게). ── */
(function () {
  var TOOL_AD_LIVE = true;                     // false = 도구 광고 끄기 (원클릭 kill switch)
  var TOOL_AD_UNIT = 'DAN-80LnKknEiRptaI3r';   // AdFit 300x250 단위 (도구 전용 단위 만들면 여기 교체)
  function initToolAd() {
    try {
      if (!TOOL_AD_LIVE) return;
      var p = location.pathname;
      if (p.indexOf('/dashboard') === 0 || p.indexOf('/admin') !== -1 || p.indexOf('/blog') === 0) return;
      var slot = document.querySelector('.ad-slot');           // 페이지당 첫 슬롯 1개만
      if (!slot || slot.querySelector('.kakao_ad_area')) return;
      // ins 는 미리 넣되 슬롯은 숨김 유지(adfit-on X) → 진입 즉시 노출 안 됨
      slot.innerHTML = '<ins class="kakao_ad_area" style="display:none"'
        + ' data-ad-unit="' + TOOL_AD_UNIT + '" data-ad-width="300" data-ad-height="250"></ins>';
      var revealed = false;
      function reveal() {
        if (revealed) return;
        revealed = true;
        slot.classList.add('adfit-on');                        // 여기서 자리 노출 + 로더 로드
        var s = document.createElement('script');
        s.async = true; s.src = '//t1.kakaocdn.net/kas/static/ba.min.js';
        document.body.appendChild(s);
      }
      var result = document.querySelector('#result, .result');
      if (result) {
        // 계산기: 결과가 표시되면(display 바뀜) 그때 광고 노출
        var shown = function () { return getComputedStyle(result).display !== 'none'; };
        if (shown()) { reveal(); return; }
        var mo = new MutationObserver(function () { if (shown()) { reveal(); mo.disconnect(); } });
        mo.observe(result, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
      } else {
        // 결과 요소 없는 도구: 첫 스크롤(200px) 후 노출 — 진입 즉시 X
        var onScroll = function () {
          if (window.scrollY > 200) { reveal(); window.removeEventListener('scroll', onScroll); }
        };
        window.addEventListener('scroll', onScroll, { passive: true });
      }
    } catch (_) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initToolAd);
  else initToolAd();
})();

/* ── 도구 하단 줄글 가이드(.tool-article) & 출처(.sources) 자동 카드·아코디언 정리 ──
   SEO/AdSense용 DOM·<h2> 구조는 100% 유지하면서, 긴 줄글 나열을 깔끔한 카드형 아코디언으로 정돈.
   - 연속된 에디토리얼 .tool-article 2개 이상: 1개 통합 카드로 묶고 첫 항목만 기본 펼침 + 모두 펼치기 버튼
   - 단독 .tool-article 1개: 깔끔한 카드 스타일(.ts-guide-solo)
   - 관련 도구(.related-calc) 및 제휴(.aff-grid/.partner-disclosure) 섹션은 제외(항상 노출)
   - 도구 페이지 하단 .sources(출처)는 검증일을 헤더에 노출한 컴팩트 접힘 카드로 정리 ── */
(function enhanceToolGuides() {
  function run() {
    try {
      const main = document.querySelector('main');
      if (!main) return;
      // 허브·홈·블로그·법적 페이지는 제외하고 개별 도구 페이지에만 적용
      const p = location.pathname;
      if (p === '/' || p === '/en/' || p.indexOf('/blog') === 0) return;
      if (main.querySelector('.hub-grid, .tool-grid')) return;

      const isEn = LANG === 'en';
      const isGuideSection = (el) => {
        if (!el || el.tagName !== 'SECTION' || !el.classList.contains('tool-article')) return false;
        if (el.dataset.tsGuideDone) return false;
        if (el.querySelector('.related-calc, .aff-grid, .partner-disclosure')) return false;
        const h2 = el.querySelector(':scope > h2');
        if (!h2) return false;
        return true;
      };

      // 연속된 가이드 섹션 묶기 (중간에 <style>이 끼어 있어도 같은 묶음으로 허용)
      const runs = [];
      let cur = [];
      for (const child of Array.from(main.children)) {
        if (isGuideSection(child)) {
          cur.push(child);
        } else if (child.tagName === 'STYLE' && cur.length) {
          continue;
        } else {
          if (cur.length) { runs.push(cur); cur = []; }
        }
      }
      if (cur.length) runs.push(cur);

      const openItem = (sec, open) => {
        const btn = sec.querySelector(':scope > .ts-guide-h2 > .ts-guide-btn');
        const panel = sec.querySelector(':scope > .ts-guide-panel');
        if (!btn || !panel) return;
        sec.classList.toggle('is-open', open);
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        panel.hidden = !open;
      };

      runs.forEach((group) => {
        if (group.length === 1) {
          group[0].classList.add('ts-guide-solo');
          group[0].dataset.tsGuideDone = '1';
          return;
        }

        const wrap = document.createElement('div');
        wrap.className = 'ts-guide-group';

        const head = document.createElement('div');
        head.className = 'ts-guide-group-head';
        head.innerHTML =
          `<span class="ts-guide-group-title">${isEn ? 'Guide & Reference' : '이용 가이드 & 참고 자료'}` +
          `<span class="ts-guide-group-count">${isEn ? group.length : group.length + '개'}</span></span>` +
          `<button type="button" class="ts-guide-toggle-all">${isEn ? 'Expand all' : '모두 펼치기'}</button>`;
        wrap.appendChild(head);

        const first = group[0];
        first.parentNode.insertBefore(wrap, first);

        const toggleAllBtn = head.querySelector('.ts-guide-toggle-all');
        const syncToggleAllLabel = () => {
          const allOpen = group.every(s => s.classList.contains('is-open'));
          toggleAllBtn.textContent = allOpen
            ? (isEn ? 'Collapse all' : '모두 접기')
            : (isEn ? 'Expand all' : '모두 펼치기');
        };

        group.forEach((sec, idx) => {
          sec.dataset.tsGuideDone = '1';
          sec.classList.add('ts-guide-item');
          const h2 = sec.querySelector(':scope > h2');
          const isWarn = sec.classList.contains('callout-warn');

          const panel = document.createElement('div');
          panel.className = 'ts-guide-panel';
          while (h2.nextSibling) panel.appendChild(h2.nextSibling);

          const titleHtml = h2.innerHTML;
          h2.className = 'ts-guide-h2';
          h2.innerHTML = '';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ts-guide-btn';
          btn.innerHTML =
            `<span class="ts-guide-title-wrap">` +
            (isWarn ? `<span class="ts-guide-warn-pill">${isEn ? 'Note' : '주의'}</span>` : '') +
            `<span>${titleHtml}</span></span>` +
            `<span class="ts-guide-icon" aria-hidden="true"></span>`;
          h2.appendChild(btn);
          sec.appendChild(panel);
          wrap.appendChild(sec);

          openItem(sec, idx === 0);
          btn.addEventListener('click', () => {
            openItem(sec, !sec.classList.contains('is-open'));
            syncToggleAllLabel();
          });
        });

        toggleAllBtn.addEventListener('click', () => {
          const allOpen = group.every(s => s.classList.contains('is-open'));
          group.forEach((sec, idx) => openItem(sec, allOpen ? idx === 0 : true));
          syncToggleAllLabel();
        });
        syncToggleAllLabel();
      });

      // 출처(.sources) 컴팩트 접힘 카드 (항목 2개 이상일 때만 접어 깔끔하게)
      const src = main.querySelector('section.sources');
      if (src && !src.dataset.tsSrcDone) {
        const items = src.querySelectorAll('li');
        const h2 = src.querySelector(':scope > h2');
        if (h2 && items.length >= 2) {
          src.dataset.tsSrcDone = '1';
          src.classList.add('ts-src-collapsible');
          const updated = src.querySelector(':scope > .updated');
          const metaText = updated ? updated.textContent.trim().replace(/\s*·\s*/g, ' | ') : '';

          const panel = document.createElement('div');
          panel.className = 'ts-src-panel';
          while (h2.nextSibling) panel.appendChild(h2.nextSibling);
          if (updated) updated.remove();

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ts-src-btn';
          btn.setAttribute('aria-expanded', 'false');
          btn.innerHTML =
            `<span class="ts-src-head-left">` +
            `<span class="ts-src-title">${h2.textContent.trim()}</span>` +
            (metaText ? `<span class="ts-src-meta">${metaText}</span>` : '') +
            `</span><span class="ts-guide-icon" aria-hidden="true"></span>`;

          h2.className = 'ts-guide-h2';
          h2.innerHTML = '';
          h2.appendChild(btn);
          src.appendChild(panel);
          panel.hidden = true;

          btn.addEventListener('click', () => {
            const open = !src.classList.contains('is-open');
            src.classList.toggle('is-open', open);
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
            panel.hidden = !open;
          });
        }
      }

      // 해시 링크(#id)가 접힌 가이드 안에 있으면 자동으로 펼쳐주기
      const openHashTarget = () => {
        if (!location.hash) return;
        const target = document.getElementById(location.hash.slice(1));
        if (!target) return;
        const item = target.closest('.ts-guide-item');
        if (item && !item.classList.contains('is-open')) openItem(item, true);
      };
      openHashTarget();
      window.addEventListener('hashchange', openHashTarget);
    } catch (_) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();

// TayStudio AI Agent — render FAB button immediately (zero pop-in) + async load full engine
(function () {
  const path = location.pathname;
  if (/^\/(dashboard|privacy|terms|licenses|en\/privacy|en\/terms|en\/licenses)(\/|$)/.test(path)) return;
  const isEn = path.startsWith('/en/') || (document.documentElement.lang || '').toLowerCase().startsWith('en');

  // Ensure Windows/Linux shows "Ctrl K" on any .home-search-kbd as well
  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
  function syncKbdHints() {
    if (isMac) return;
    document.querySelectorAll('.home-search-kbd').forEach((el) => { el.textContent = 'Ctrl K'; });
  }

  // Paint the floating AI Agent pill immediately (same timing as static HTML buttons)
  function ensureAgentFab() {
    syncKbdHints();
    if (!document.body || document.querySelector('.ts-agent-fab')) return;
    if (!document.getElementById('ts-agent-fab-boot-css')) {
      const st = document.createElement('style');
      st.id = 'ts-agent-fab-boot-css';
      st.textContent = `
        button.ts-agent-fab {
          position: fixed; right: 20px; bottom: max(20px, env(safe-area-inset-bottom, 20px));
          z-index: 9990; width: auto !important; min-width: 0 !important; margin: 0 !important;
          display: inline-flex !important; align-items: center; justify-content: center; gap: 8px;
          height: 46px; padding: 0 18px !important; border-radius: 999px !important;
          border: 1px solid rgba(59, 130, 246, 0.35) !important;
          background: linear-gradient(135deg, #2563eb, #1d4ed8) !important;
          color: #fff !important; font-family: inherit; font-size: 13.5px !important; font-weight: 700;
          line-height: 1 !important; white-space: nowrap; cursor: pointer;
          box-shadow: 0 8px 24px rgba(37, 99, 235, 0.35);
          transition: transform .15s ease, box-shadow .15s ease;
        }
        button.ts-agent-fab:hover { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(37, 99, 235, 0.45); }
        button.ts-agent-fab svg { width: 17px; height: 17px; flex-shrink: 0; }
        @media (max-width: 520px) {
          button.ts-agent-fab { right: 14px; bottom: max(14px, env(safe-area-inset-bottom, 14px)); height: 42px; padding: 0 14px !important; font-size: 13px !important; }
        }
      `;
      (document.head || document.documentElement).appendChild(st);
    }
    const fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'ts-agent-fab';
    const fabLabel = isEn ? 'AI Assistant' : 'AI 도우미';
    fab.setAttribute('aria-label', isEn ? 'Open TayStudio AI Assistant' : 'TayStudio AI 도우미 열기');
    fab.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.3L19 10.2l-5.1 1.9L12 17.4l-1.9-5.3L5 10.2l5.1-1.9L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/></svg><span>${fabLabel}</span>`;
    fab.addEventListener('click', () => {
      if (window.TayStudioAgent && !window.TayStudioAgent._stub) return;
      window.__tsPendingAgentOpen = { showGuide: false };
      const span = fab.querySelector('span');
      if (span) span.textContent = isEn ? 'Opening...' : '여는 중...';
      fab.style.opacity = '0.85';
      setTimeout(() => {
        if (window.TayStudioAgent && window.TayStudioAgent._stub && span) {
          span.textContent = fabLabel;
          fab.style.opacity = '';
        }
      }, 4000);
    });
    document.body.appendChild(fab);
  }

  if (!window.TayStudioAgent) {
    window.TayStudioAgent = {
      _stub: true,
      open: (showGuide = false) => { window.__tsPendingAgentOpen = { showGuide: Boolean(showGuide) }; },
      close: () => { window.__tsPendingAgentOpen = null; },
    };
  }

  if (document.body) ensureAgentFab();
  else document.addEventListener('DOMContentLoaded', ensureAgentFab, { once: true });

  if (!document.getElementById('ts-tool-agent-script') && !document.querySelector('script[src*="/common/tool-agent.js"]')) {
    const s = document.createElement('script');
    s.id = 'ts-tool-agent-script';
    s.src = '/common/tool-agent.js?v=4';
    s.async = true;
    (document.head || document.documentElement).appendChild(s);
  }
})();
