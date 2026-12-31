// TayStudio AI Agent — Local Tool Finder + In-Browser File Executor + Chrome AI (Gemini Nano)
// 100% browser-local execution (Canvas API + vendored /pdf/vendor/pdf-lib.min.js + optional on-device Gemini Nano).
// Zero external APIs, zero server uploads, zero third-party CDNs.
(function () {
  if (window.__tsToolAgentLoaded) return;
  window.__tsToolAgentLoaded = true;

  const path = location.pathname;
  if (/^\/(dashboard|privacy|terms|licenses|en\/privacy|en\/terms|en\/licenses)(\/|$)/.test(path)) return;

  const IS_EN = path.startsWith('/en/') || (document.documentElement.lang || '').toLowerCase().startsWith('en');
  const esc = (s) => (window.TayStudio && window.TayStudio.escapeHtml)
    ? window.TayStudio.escapeHtml(s)
    : String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const fmtBytes = (b) => {
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  };

  // Load vendored pdf-lib (MIT, local /pdf/vendor/pdf-lib.min.js) lazily or during idle so Airplane Mode PDF works
  let pdfLibPromise = null;
  function loadPdfLib() {
    if (window.PDFLib && window.PDFLib.PDFDocument) return Promise.resolve(window.PDFLib);
    if (pdfLibPromise) return pdfLibPromise;
    pdfLibPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '/pdf/vendor/pdf-lib.min.js';
      s.async = true;
      s.onload = () => {
        if (window.PDFLib) resolve(window.PDFLib);
        else { pdfLibPromise = null; reject(new Error('PDFLib missing')); }
      };
      s.onerror = () => { pdfLibPromise = null; reject(new Error('Failed to load pdf-lib')); };
      document.head.appendChild(s);
    });
    return pdfLibPromise;
  }
  function warmPdfLib() {
    if (window.PDFLib && window.PDFLib.PDFDocument) return;
    if (navigator.onLine === false) return;
    if (navigator.connection && navigator.connection.saveData) return;
    loadPdfLib().catch(() => {});
  }
  function scheduleIdleWarmup() {
    const run = () => {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(() => warmPdfLib(), { timeout: 2500 });
      } else {
        setTimeout(warmPdfLib, 1500);
      }
    };
    if (document.readyState === 'complete') run();
    else window.addEventListener('load', run, { once: true });
  }

  // Track created Object URLs so we clean up cleanly on page unload
  const createdUrls = [];
  window.addEventListener('beforeunload', () => {
    createdUrls.forEach((u) => { try { URL.revokeObjectURL(u); } catch (_) {} });
  });
  function makeDownloadUrl(blob) {
    const u = URL.createObjectURL(blob);
    createdUrls.push(u);
    return u;
  }

  function isImageFile(f) {
    return (f.type && f.type.startsWith('image/')) || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name);
  }
  function isHeicFile(f) {
    return /\.(heic|heif)$/i.test(f.name) || /heic|heif/i.test(f.type || '');
  }
  function isPdfFile(f) {
    return f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  }
  function isVideoFile(f) {
    return (f.type && f.type.startsWith('video/')) || /\.(mp4|mov|webm|mkv|avi)$/i.test(f.name);
  }

  // Load any browser-decodable image into a canvas-ready ImageBitmap or HTMLImageElement
  async function decodeImage(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        const bm = await createImageBitmap(file);
        return { source: bm, width: bm.width, height: bm.height, close: () => bm.close() };
      } catch (_) {}
    }
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve({ source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image decode failed')); };
      img.src = url;
    });
  }

  // =========================================================================
  // REAL IN-BROWSER FILE EXECUTORS (Canvas API + vendored pdf-lib)
  // =========================================================================

  // Executor 1: Images -> single PDF (fits cleanly to each image's aspect ratio or A4)
  async function execImagesToPdf(files, onStatus) {
    const imgs = files.filter(isImageFile);
    if (!imgs.length) return null;
    if (onStatus) onStatus(IS_EN ? 'Loading local PDF engine...' : '로컬 PDF 엔진 준비 중...');
    const { PDFDocument } = await loadPdfLib();
    const pdfDoc = await PDFDocument.create();

    for (let i = 0; i < imgs.length; i++) {
      const f = imgs[i];
      if (onStatus) onStatus(IS_EN ? `Adding image ${i + 1}/${imgs.length} to PDF...` : `이미지 ${i + 1}/${imgs.length} PDF 변환 중...`);
      const dec = await decodeImage(f);
      // Normalize via Canvas (handles WebP/GIF/BMP/EXIF-orientation cleanly & strips EXIF!)
      const canvas = document.createElement('canvas');
      const maxDim = 2200;
      let w = dec.width, h = dec.height;
      if (Math.max(w, h) > maxDim) {
        const ratio = maxDim / Math.max(w, h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      const isPng = f.type === 'image/png' || /\.png$/i.test(f.name);
      if (!isPng) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(dec.source, 0, 0, w, h);
      dec.close();

      const blob = await new Promise((res, rej) =>
        canvas.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), isPng ? 'image/png' : 'image/jpeg', 0.90)
      );
      const ab = await blob.arrayBuffer();
      const embedded = isPng ? await pdfDoc.embedPng(ab) : await pdfDoc.embedJpg(ab);
      // Fit cleanly on A4 (595 x 842 pt) preserving orientation & aspect ratio with 24pt margin
      const landscape = w > h;
      const pageW = landscape ? 842 : 595;
      const pageH = landscape ? 595 : 842;
      const margin = 24;
      const scale = Math.min((pageW - margin * 2) / w, (pageH - margin * 2) / h);
      const drawW = w * scale;
      const drawH = h * scale;
      const page = pdfDoc.addPage([pageW, pageH]);
      page.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }

    const pdfBytes = await pdfDoc.save();
    const outBlob = new Blob([pdfBytes], { type: 'application/pdf' });
    const baseName = imgs.length === 1 ? imgs[0].name.replace(/\.[^.]+$/, '') : 'taystudio-images';
    const fileName = `${baseName}.pdf`;
    return {
      trace: IS_EN ? ['Executed locally: Image → PDF', `${imgs.length} page${imgs.length > 1 ? 's' : ''}`] : ['로컬 실행 완료: 이미지 → PDF', `${imgs.length}페이지 생성`],
      text: IS_EN
        ? `Done! Converted ${imgs.length} image${imgs.length > 1 ? 's' : ''} into a clean A4 PDF locally (EXIF stripped, zero uploads). Need custom margins, page size, or drag-to-reorder? Continue in the dedicated tool below:`
        : `완료했어요! 이미지 ${imgs.length}장을 브라우저에서 바로 A4 PDF로 만들었습니다. (EXIF 자동 제거 · 서버 전송 0%)\n여백·용지 크기·사진 순서 바꾸기 등 세부 설정이 필요하면 아래 전용 도구로 이동하세요:`,
      metrics: [
        { k: IS_EN ? 'Pages' : '페이지 수', v: `${imgs.length}p` },
        { k: IS_EN ? 'Output Size' : 'PDF 용량', v: fmtBytes(outBlob.size) },
      ],
      downloads: [{ name: fileName, url: makeDownloadUrl(outBlob), size: fmtBytes(outBlob.size) }],
      tools: [
        { path: IS_EN ? '/en/pdf/img-to-pdf/' : '/pdf/img-to-pdf/', title: IS_EN ? 'Fine-tune margins & order (Image to PDF)' : '여백·용지·순서 세부 설정 (이미지 → PDF)' },
      ],
    };
  }

  // Executor 2: Merge multiple PDFs locally
  async function execMergePdfs(files, onStatus) {
    const pdfs = files.filter(isPdfFile);
    if (pdfs.length < 2) return null;
    if (onStatus) onStatus(IS_EN ? 'Merging PDFs locally...' : 'PDF 파일 로컬 병합 중...');
    const { PDFDocument } = await loadPdfLib();
    const merged = await PDFDocument.create();
    let totalPages = 0;

    for (let i = 0; i < pdfs.length; i++) {
      if (onStatus) onStatus(IS_EN ? `Merging PDF ${i + 1}/${pdfs.length}...` : `PDF ${i + 1}/${pdfs.length} 합치는 중...`);
      const bytes = await pdfs[i].arrayBuffer();
      const doc = await PDFDocument.load(bytes);
      const copied = await merged.copyPages(doc, doc.getPageIndices());
      copied.forEach((p) => { merged.addPage(p); totalPages++; });
    }

    const outBytes = await merged.save();
    const outBlob = new Blob([outBytes], { type: 'application/pdf' });
    return {
      trace: IS_EN ? ['Executed locally: Merge PDF', `${pdfs.length} files → ${totalPages}p`] : ['로컬 실행 완료: PDF 합치기', `${pdfs.length}개 → ${totalPages}페이지`],
      text: IS_EN
        ? `Done! Merged ${pdfs.length} PDFs (${totalPages} pages total) right inside your browser with zero server uploads. Need to reorder files, delete specific pages, or rotate pages? Open the dedicated PDF tools below:`
        : `완료했어요! PDF ${pdfs.length}개(총 ${totalPages}페이지)를 브라우저에서 바로 하나로 합쳤습니다.\n파일 순서 바꾸기·특정 페이지 삭제·회전 등 세부 편집이 필요하면 아래 전용 도구로 이동하세요:`,
      metrics: [
        { k: IS_EN ? 'Total Pages' : '총 페이지', v: `${totalPages}p` },
        { k: IS_EN ? 'Merged Size' : '결과 용량', v: fmtBytes(outBlob.size) },
      ],
      downloads: [{ name: 'taystudio-merged.pdf', url: makeDownloadUrl(outBlob), size: fmtBytes(outBlob.size) }],
      tools: [
        { path: IS_EN ? '/en/pdf/pdf-merge/' : '/pdf/pdf-merge/', title: IS_EN ? 'Reorder & select files (Full Merge PDF)' : '파일 순서·세부 병합 (PDF 합치기 전용 도구)' },
        { path: IS_EN ? '/en/pdf/pdf-edit/' : '/pdf/pdf-edit/', title: IS_EN ? 'Delete, rotate & reorder pages (Edit PDF)' : '페이지 삭제·회전·순서 편집 (PDF 편집)' },
      ],
    };
  }

  // Executor 3: Image transform pipeline (EXIF/GPS strip + Resize + Format convert + Compress + Grayscale)
  async function execImageProcess(files, opts, onStatus) {
    const imgs = files.filter(isImageFile);
    if (!imgs.length) return null;
    const downloads = [];
    let totalIn = 0, totalOut = 0;
    let lastDims = '';

    for (let i = 0; i < imgs.length; i++) {
      const f = imgs[i];
      totalIn += f.size;
      if (onStatus) onStatus(IS_EN ? `Processing image ${i + 1}/${imgs.length}...` : `이미지 ${i + 1}/${imgs.length} 처리 중...`);
      const dec = await decodeImage(f);
      let w = dec.width, h = dec.height;
      if (opts.maxWidth && w > opts.maxWidth) {
        h = Math.round(h * (opts.maxWidth / w));
        w = opts.maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (opts.grayscale) ctx.filter = 'grayscale(100%)';
      const targetMime = opts.mime || (f.type === 'image/png' && !opts.compress ? 'image/png' : 'image/jpeg');
      if (targetMime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(dec.source, 0, 0, w, h);
      dec.close();

      const quality = opts.quality || (opts.compress ? 0.78 : 0.92);
      const outBlob = await new Promise((res, rej) =>
        canvas.toBlob((b) => (b ? res(b) : rej(new Error('Encode failed'))), targetMime, quality)
      );
      totalOut += outBlob.size;
      lastDims = `${w}×${h}`;
      const ext = targetMime === 'image/webp' ? 'webp' : targetMime === 'image/png' ? 'png' : 'jpg';
      const stem = f.name.replace(/\.[^.]+$/, '');
      const prefix = opts.stripExif ? 'clean-' : '';
      const url = makeDownloadUrl(outBlob);
      downloads.push({ name: `${prefix}${stem}.${ext}`, url, size: fmtBytes(outBlob.size), preview: url });
    }

    const savedPct = totalIn > 0 ? Math.round((1 - totalOut / totalIn) * 100) : 0;
    const actionsKo = [];
    const actionsEn = [];
    if (opts.stripExif) { actionsKo.push('EXIF/GPS 삭제'); actionsEn.push('EXIF/GPS stripped'); }
    if (opts.maxWidth) { actionsKo.push(`가로 ${opts.maxWidth}px`); actionsEn.push(`width ${opts.maxWidth}px`); }
    if (opts.mime === 'image/webp') { actionsKo.push('WebP 변환'); actionsEn.push('WebP'); }
    else if (opts.mime === 'image/png') { actionsKo.push('PNG 변환'); actionsEn.push('PNG'); }
    else if (opts.mime === 'image/jpeg') { actionsKo.push('JPG 변환'); actionsEn.push('JPG'); }
    if (opts.compress) { actionsKo.push('용량 압축'); actionsEn.push('Compressed'); }
    if (opts.grayscale) { actionsKo.push('흑백 변환'); actionsEn.push('Grayscale'); }
    if (!actionsKo.length) { actionsKo.push('EXIF 제거 + 최적화'); actionsEn.push('EXIF stripped + optimized'); }

    const detailTools = [];
    if (opts.stripExif) detailTools.push({ path: IS_EN ? '/en/image/exif-remove/' : '/image/exif-remove/', title: IS_EN ? 'Inspect & batch strip EXIF/GPS (EXIF Remover)' : 'EXIF·GPS 상세 확인 및 일괄 삭제 (EXIF 제거)' });
    if (opts.maxWidth) detailTools.push({ path: IS_EN ? '/en/image/resize/' : '/image/resize/', title: IS_EN ? 'Exact width/height & presets (Image Resize)' : '가로·세로 비율·크기 세부 조절 (이미지 리사이즈)' });
    if (opts.mime) detailTools.push({ path: IS_EN ? '/en/image/format-convert/' : '/image/format-convert/', title: IS_EN ? 'WebP / AVIF / PNG / JPG options (Format Convert)' : 'WebP·AVIF·PNG·JPG 세부 변환 (포맷 변환)' });
    if (opts.compress || !detailTools.length) detailTools.push({ path: IS_EN ? '/en/image/compress/' : '/image/compress/', title: IS_EN ? 'Quality slider & target size (Image Compress)' : '품질 슬라이더·목표 용량 조절 (이미지 압축)' });

    return {
      trace: IS_EN ? ['Executed locally', actionsEn.join(' + ')] : ['로컬 실행 완료', actionsKo.join(' + ')],
      text: IS_EN
        ? `Done! Processed ${imgs.length} image${imgs.length > 1 ? 's' : ''} locally (${actionsEn.join(', ')}). Download below, or open a dedicated tool for fine-grained quality and sizing controls:`
        : `완료했어요! 이미지 ${imgs.length}장을 브라우저에서 바로 처리했습니다 (${actionsKo.join(' · ')}).\n품질 슬라이더·정확한 비율·대량 일괄 처리 등 세부 설정이 필요하면 아래 전용 도구로 이동하세요:`,
      metrics: [
        { k: IS_EN ? 'Before → After' : '원본 → 결과', v: `${fmtBytes(totalIn)} → ${fmtBytes(totalOut)}` },
        { k: savedPct > 0 ? (IS_EN ? 'Saved' : '절감') : (IS_EN ? 'Dimensions' : '해상도'), v: savedPct > 0 ? `-${savedPct}%` : lastDims },
      ],
      downloads,
      tools: detailTools.slice(0, 2),
    };
  }

  // Executor 4: Stitch multiple images vertically or horizontally
  async function execStitchImages(files, horizontal, onStatus) {
    const imgs = files.filter(isImageFile);
    if (imgs.length < 2) return null;
    if (onStatus) onStatus(IS_EN ? 'Stitching images locally...' : '이미지 이어붙이는 중...');
    const decoded = [];
    for (const f of imgs) decoded.push(await decodeImage(f));

    let totalW = 0, totalH = 0;
    const rects = [];
    if (horizontal) {
      const targetH = Math.min(1600, Math.max(...decoded.map((d) => d.height)));
      for (const d of decoded) {
        const w = Math.round(d.width * (targetH / d.height));
        rects.push({ d, x: totalW, y: 0, w, h: targetH });
        totalW += w;
      }
      totalH = targetH;
    } else {
      const targetW = Math.min(1600, Math.max(...decoded.map((d) => d.width)));
      for (const d of decoded) {
        const h = Math.round(d.height * (targetW / d.width));
        rects.push({ d, x: 0, y: totalH, w: targetW, h });
        totalH += h;
      }
      totalW = targetW;
    }

    const canvas = document.createElement('canvas');
    canvas.width = totalW;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, totalW, totalH);
    for (const r of rects) {
      ctx.drawImage(r.d.source, r.x, r.y, r.w, r.h);
      r.d.close();
    }

    const outBlob = await new Promise((res, rej) =>
      canvas.toBlob((b) => (b ? res(b) : rej(new Error('Stitch encode failed'))), 'image/png')
    );
    const url = makeDownloadUrl(outBlob);
    return {
      trace: IS_EN ? ['Executed locally: Stitch Images', horizontal ? 'Horizontal' : 'Vertical'] : ['로컬 실행 완료: 이미지 합치기', horizontal ? '가로 이어붙이기' : '세로 이어붙이기'],
      text: IS_EN
        ? `Done! Combined ${imgs.length} images ${horizontal ? 'horizontally' : 'vertically'} (${totalW}×${totalH}px). Need spacing, background color, grid layout, or custom order? Open the dedicated tool below:`
        : `완료했어요! 이미지 ${imgs.length}장을 ${horizontal ? '가로' : '세로'}로 깔끔하게 이어붙였습니다 (${totalW}×${totalH}px).\n간격·배경색·배치 순서 등 세부 편집이 필요하면 아래 전용 도구로 이동하세요:`,
      metrics: [
        { k: IS_EN ? 'Dimensions' : '해상도', v: `${totalW}×${totalH}` },
        { k: IS_EN ? 'Size' : '용량', v: fmtBytes(outBlob.size) },
      ],
      downloads: [{ name: 'taystudio-stitched.png', url, size: fmtBytes(outBlob.size), preview: url }],
      tools: [
        { path: IS_EN ? '/en/image/merge/' : '/image/merge/', title: IS_EN ? 'Spacing, background & layout (Merge Images)' : '간격·배경색·순서 세부 설정 (이미지 합치기)' },
      ],
    };
  }

  // Decide & execute file action when files are attached
  async function runAttachedFileCommand(q, files, list, onStatus) {
    const imgs = files.filter(isImageFile);
    const pdfs = files.filter(isPdfFile);
    const heics = files.filter(isHeicFile);
    const videos = files.filter(isVideoFile);

    // 1. Images -> PDF
    if (imgs.length > 0 && /(pdf|피디에프)/i.test(q)) {
      return execImagesToPdf(imgs, onStatus);
    }

    // 2. Stitch multiple images
    if (imgs.length >= 2 && /(합치|합쳐|이어\s*붙|콜라주|세로|가로|stitch|combine|merge)/i.test(q)) {
      const horiz = /(가로|옆으로|horizontal|side\s*by\s*side)/i.test(q);
      return execStitchImages(imgs, horiz, onStatus);
    }

    // 3. Image EXIF / compress / resize / format convert / grayscale
    if (imgs.length > 0 && /(gps|exif|집\s*주소|위치|메타|압축|용량|줄이|줄여|webp|png|jpg|jpeg|변환|리사이즈|가로|px|픽셀|흑백|compress|shrink|strip|remove.*gps|convert|resize|grayscale)/i.test(q)) {
      const pxM = q.match(/(?:가로\s*|너비\s*|width\s*|to\s*)?(\d{3,4})\s*(?:px|픽셀)/i) || q.match(/(?:가로|너비)\s*(\d{3,4})/);
      const opts = {
        stripExif: /(gps|exif|집\s*주소|위치|메타|strip|clean|당근|중고)/i.test(q),
        compress: /(압축|용량|줄이|줄여|작게|compress|shrink|smaller)/i.test(q),
        maxWidth: pxM ? Math.max(100, Math.min(4000, parseInt(pxM[1], 10))) : null,
        mime: /webp/i.test(q) ? 'image/webp' : /\bpng\b/i.test(q) ? 'image/png' : /(jpg|jpeg)/i.test(q) ? 'image/jpeg' : null,
        grayscale: /(흑백|grayscale|black\s*and\s*white)/i.test(q),
      };
      return execImageProcess(imgs, opts, onStatus);
    }

    // 4. Merge multiple PDFs
    if (pdfs.length >= 2 && /(합치|합쳐|병합|하나로|merge|combine)/i.test(q)) {
      return execMergePdfs(pdfs, onStatus);
    }

    // 5. HEIC / Video / interactive PDF tools (need dedicated UI or ffmpeg.wasm)
    if (heics.length > 0) {
      const t = findByBase(list, '/image/heic-to-jpg/');
      return {
        trace: IS_EN ? ['HEIC detected'] : ['아이폰 HEIC 감지'],
        text: IS_EN
          ? 'HEIC decoding uses a dedicated converter page. Open HEIC to JPG below (runs locally in your browser):'
          : '아이폰 HEIC 파일은 전용 변환기에서 처리해야 해요. 아래 도구에서 서버 전송 없이 바로 JPG로 바꿀 수 있어요:',
        tools: t ? [t] : [],
      };
    }
    if (videos.length > 0) {
      return {
        trace: IS_EN ? ['Video detected'] : ['동영상 파일 감지'],
        text: IS_EN
          ? 'Video tools use ffmpeg.wasm (~32MB) on their dedicated pages. Pick what you want to do:'
          : '동영상 처리는 전용 ffmpeg.wasm 페이지에서 안정적으로 실행돼요. 원하는 작업을 선택하세요:',
        tools: ['/video/to-gif/', '/video/compress/', '/video/trim/', '/video/to-mp3/'].map((b) => findByBase(list, b)).filter(Boolean),
      };
    }
    if (pdfs.length === 1 && /(서명|사인|도장|sign|암호|비번|비밀번호|encrypt|unlock|자르|나누|split|편집|주석)/i.test(q)) {
      return null; // Fall through to semantic router to link exact interactive PDF page
    }

    // Default if images attached and vague command like "해줘"
    if (imgs.length > 0 && /(해줘|처리|변환|do it|run)/i.test(q)) {
      return execImageProcess(imgs, { stripExif: true, compress: true }, onStatus);
    }
    return null;
  }

  // =========================================================================
  // TOOL CATALOG + MULTI-INTENT ROUTER + INLINE CALCULATORS
  // =========================================================================
  const INTENT_MAP = {
    '/tools/salary/': '연봉 월급 실수령 세후 급여 4대보험 떼고 얼마 salary net pay',
    '/tools/brokerage/': '복비 부동산 중개수수료 중개보수 집 구할때 공인중개사',
    '/tools/acqtax/': '취득세 집 살때 아파트 매매 세금 주택 구입',
    '/tools/capgain/': '양도세 양도소득세 집 팔때 비과세 1주택 다주택',
    '/tools/comprehensive/': '종소세 종합소득세 5월 세금 프리랜서 부업',
    '/tools/year-end/': '연말정산 13월 월급 환급 세액공제',
    '/tools/property-tax/': '재산세 아파트 보유세 7월 9월',
    '/tools/comp-property/': '종부세 종합부동산세 고가주택',
    '/tools/gifttax/': '증여세 부모님 돈 줄때 가족 증여 공제',
    '/tools/inheritance/': '상속세 유산 상속 공제',
    '/tools/vat/': '부가세 부가가치세 공급가액 세금계산서 10%',
    '/tools/weekly-pay/': '주휴수당 알바 15시간 주휴',
    '/tools/hourly/': '시급 월급 환산 최저시급 알바비',
    '/tools/annual-leave/': '연차수당 미사용 연차 휴가비',
    '/tools/severance/': '퇴직금 퇴사 이직 근속',
    '/tools/unemployment/': '실업급여 구직급여 권고사직 퇴사 급여',
    '/tools/insurance/': '4대보험 건강보험 국민연금 고용보험 산재',
    '/tools/parental-leave/': '육아휴직 6+6 부모급여 출산 휴직 급여',
    '/tools/growth/': '아기 키 몸무게 백분위 영유아 성장곡선 소아',
    '/tools/baby-clothes/': '아기옷 신생아 옷 사이즈 몇호 백일 돌',
    '/tools/baby-formula/': '분유 신생아 수유량 아기 몇 ml',
    '/tools/baby-names/': '아기 이름 순위 작명 인기 이름',
    '/tools/pregnancy/': '임신 출산 예정일 주수 몇주',
    '/tools/ovulation/': '배란일 가임기 생리주기',
    '/tools/age/': '만나이 나이 계산 띠 몇살',
    '/tools/bmi/': 'bmi 비만도 체질량 과체중 다이어트 키 몸무게 weight obesity',
    '/tools/body-fat/': '체지방 체지방률 navy 허리둘레 body fat',
    '/tools/calorie/': '기초대사량 bmr tdee 칼로리 다이어트 식단 calories metabolism',
    '/tools/ideal-weight/': '표준체중 적정체중 몇키로 ideal weight',
    '/tools/heart-rate/': '심박수 운동 심박존 유산소 카르보넨',
    '/tools/loan/': '대출 주담대 이자 상환 원리금 mortgage loan interest',
    '/tools/compound/': '복리 투자 수익률 적립식 자산 굴리 compound interest invest',
    '/tools/savings/': '적금 예금 이자 만기 세후 이자 savings deposit',
    '/tools/rent-convert/': '전월세 전세 월세 전환율 보증금',
    '/tools/cartax/': '자동차 취득세 차 살때 등록세 취등록세',
    '/tools/cartax-yearly/': '자동차세 연간 차 세금 배기량 연납',
    '/tools/monitor/': '모니터 ppi 시야거리 4k 27인치 32인치 해상도',
    '/tools/storage/': '저장공간 용량 ssd 외장하드 몇기가 사진 몇장',
    '/tools/dday/': '디데이 dday d-day 며칠 남았 날짜 계산 기념일 days until countdown',
    '/image/compress/': '사진 용량 줄이기 압축 이미지 크기 카톡 이메일 첨부 compress shrink photo mb',
    '/image/resize/': '이미지 리사이즈 가로 세로 픽셀 크기 조절 포맷 변환 resize dimensions px',
    '/image/format-convert/': 'webp avif png jpg 포맷 변환 이미지 확장자 convert format',
    '/image/heic-to-jpg/': 'heic 아이폰 사진 안열려 pc 변환 jpg iphone photo cant open',
    '/image/crop/': '이미지 자르기 크롭 비율 16:9 1:1 인스타 crop cut',
    '/image/merge/': '이미지 합치기 사진 이어붙이기 세로 가로 콜라주 combine stitch photos',
    '/image/id-photo/': '증명사진 여권사진 반명함 민증 운전면허 이력서 사진관 passport id photo',
    '/image/bg-remove/': '누끼 배경 제거 투명 png 로고 배경 지우기 background remove cutout transparent',
    '/image/watermark/': '이미지 워터마크 로고 도장 글자 넣기 저작권 watermark',
    '/image/mosaic/': '모자이크 블러 얼굴 가리기 번호판 개인정보 가림 mosaic blur censor face',
    '/image/exif-remove/': 'gps exif 집주소 위치정보 삭제 당근 중고거래 인스타 블로그 메타데이터 location strip metadata',
    '/image/qr-gen/': 'qr 큐알 코드 만들기 생성 링크 주소 qr code generate create',
    '/image/qr-scan/': 'qr 큐알 스캔 인식 읽기 카메라 사진 qr scan read decode',
    '/image/ocr/': 'ocr 이미지 글자 추출 텍스트 복사 사진 글씨 스캔 extract text from image',
    '/image/gif-compress/': 'gif 움짤 용량 줄이기 압축 compress gif',
    '/image/photo-to-gif/': '사진으로 움짤 gif 만들기 여러장 애니메이션 photos to gif slideshow',
    '/image/color-picker/': '컬러 픽커 색상 추출 hex rgb 팔레트 스포이드 color picker eyedropper',
    '/image/favicon-gen/': '파비콘 favicon 아이콘 ico 웹사이트 로고',
    '/pdf/pdf-merge/': 'pdf 합치기 병합 여러개 하나로 이력서 서류 merge combine pdf',
    '/pdf/pdf-split/': 'pdf 나누기 자르기 분할 페이지 추출 split extract pdf pages',
    '/pdf/pdf-edit/': 'pdf 페이지 삭제 순서 바꾸기 회전 편집 reorder rotate delete pdf',
    '/pdf/pdf-annotate/': 'pdf 주석 형광펜 메모 필기 글자 쓰기 모자이크 블러 영구 가림 개인정보 민감정보 검열 annotate highlight draw mosaic redact blur pdf',
    '/pdf/pdf-esign/': 'pdf 전자서명 사인 도장 계약서 서명 sign signature contract pdf',
    '/pdf/pdf-stamp/': 'pdf 워터마크 페이지 번호 대외비 메타데이터 watermark page number pdf',
    '/pdf/pdf-encrypt/': 'pdf 암호 비밀번호 잠금 보안 인쇄 금지 encrypt lock password protect pdf',
    '/pdf/pdf-unlock/': 'pdf 비밀번호 해제 비번 풀기 암호 제거 unlock remove password pdf',
    '/pdf/img-to-pdf/': '이미지 사진 jpg png pdf로 변환 만들기 image photo to pdf',
    '/pdf/pdf-to-image/': 'pdf 이미지 jpg png 사진으로 변환 pdf to image jpg png',
    '/video/compress/': '동영상 영상 용량 줄이기 압축 카톡 디스코드 10mb 25mb compress shrink video mp4 discord',
    '/video/trim/': '동영상 영상 자르기 컷편집 구간 자르기 trim cut clip video',
    '/video/rotate/': '동영상 영상 회전 뒤집기 90도 세로 가로 rotate flip video',
    '/video/to-gif/': '동영상 영상 mp4 gif 움짤 변환 만들기 video mp4 to gif',
    '/video/to-mp3/': '동영상 영상 mp3 오디오 음원 소리 추출 extract audio mp3 from video',
    '/text/counter/': '글자수 세기 자소서 공백 바이트 utf8 단어수 character word byte counter',
    '/text/symbols/': '특수문자 이모지 카오모지 기호 화살표 하트 symbols emoji special characters',
    '/text/ascii-banner/': '아스키 아트 배너 ascii text art',
    '/text/kbd-convert/': '한영타 오타 키보드 변환 dkssudgktpdy 영타 한글',
    '/text/sns-format/': '인스타 줄바꿈 공백 sns 글 정리 해시태그',
  };

  const UNSUPPORTED = [
    {
      re: /(자막|subtitle|caption|stt|음성\s*인식|음성.*텍스트|transcrib)/i,
      ko: '아직 영상 자동 자막 생성·음성 텍스트 변환(STT) 기능은 지원하지 않아요. 대신 현재 브라우저에서 바로 쓸 수 있는 동영상 도구는 아래와 같습니다:',
      en: 'Automatic video subtitles / speech-to-text is not supported yet. Here are the browser video tools currently available:',
      fallback: ['/video/to-mp3/', '/video/trim/', '/video/compress/', '/video/to-gif/'],
    },
    {
      re: /(tts|목소리\s*생성|음성\s*합성|voice\s*clone|text\s*to\s*speech)/i,
      ko: '아직 AI 음성 합성(TTS) 기능은 지원하지 않아요. 대신 동영상에서 오디오만 추출하는 MP3 변환 도구는 바로 쓸 수 있어요:',
      en: 'Text-to-speech (TTS) is not supported yet. If you need audio extraction from a video, this tool runs locally:',
      fallback: ['/video/to-mp3/', '/text/counter/'],
    },
    {
      re: /(docx|워드\s*변환|hwp|한글\s*파일|엑셀\s*변환|excel|pptx|ppt\s*변환|word\s*to\s*pdf|pdf\s*to\s*word)/i,
      ko: '아직 HWP·Word·Excel·PPT 파일 변환은 지원하지 않아요. 대신 PDF와 이미지 간의 변환·합치기·전자서명은 모두 서버 전송 없이 가능합니다:',
      en: 'Word/Excel/PowerPoint conversion is not supported yet. However, PDF merging, splitting, e-signing, and PDF-to-image conversion all run locally:',
      fallback: ['/pdf/pdf-merge/', '/pdf/pdf-esign/', '/pdf/pdf-to-image/', '/pdf/img-to-pdf/'],
    },
    {
      re: /(번역|translate|translation|영작|문법\s*검사)/i,
      ko: '아직 다국어 자동 번역 기능은 지원하지 않아요. 대신 이미지 속 글자를 뽑아내는 OCR과 글자수 카운터는 바로 사용 가능합니다:',
      en: 'Language translation is not supported yet. For text utilities, we currently offer Image OCR and Character/Byte Counter:',
      fallback: ['/image/ocr/', '/text/counter/'],
    },
    {
      re: /(ai\s*그림|이미지\s*생성|generate\s*image|유튜브\s*다운|youtube\s*download|영상\s*다운로드)/i,
      ko: '해당 기능(AI 이미지 생성 · 외부 영상 다운로드)은 지원하지 않아요. 대신 내 기기 파일의 편집·변환·압축 도구를 무료로 제공합니다:',
      en: 'AI image generation and third-party video downloading are not supported. TayStudio focuses on local editing, conversion, and compression for your own files:',
      fallback: ['/image/compress/', '/video/compress/', '/video/to-gif/'],
    },
  ];

  const PIPELINE_ORDER = {
    '/image/heic-to-jpg/': 10, '/image/crop/': 20, '/image/id-photo/': 21, '/image/bg-remove/': 22,
    '/image/mosaic/': 23, '/image/watermark/': 24, '/image/exif-remove/': 30, '/image/compress/': 40,
    '/image/resize/': 41, '/image/format-convert/': 42, '/image/ocr/': 50, '/text/counter/': 60,
    '/pdf/pdf-unlock/': 10, '/pdf/img-to-pdf/': 15, '/pdf/pdf-merge/': 20, '/pdf/pdf-split/': 21,
    '/pdf/pdf-edit/': 22, '/pdf/pdf-annotate/': 25, '/pdf/pdf-esign/': 30, '/pdf/pdf-stamp/': 35,
    '/pdf/pdf-encrypt/': 40, '/pdf/pdf-to-image/': 45,
    '/video/trim/': 10, '/video/rotate/': 20, '/video/compress/': 30, '/video/to-gif/': 40, '/video/to-mp3/': 45,
    '/tools/acqtax/': 10, '/tools/brokerage/': 20, '/tools/loan/': 30,
    '/tools/growth/': 10, '/tools/baby-formula/': 20, '/tools/baby-clothes/': 30,
  };

  const EXPLICIT_INTENTS = [
    ['/image/heic-to-jpg/', /(heic|아이폰.*(안\s*열|안열|jpg|변환)|iphone.*(won'?t\s*open|heic|jpg))/i],
    ['/image/exif-remove/', /(집\s*주소|위치\s*정보|당근|중고\s*나라|중고\s*거래|gps|exif|메타\s*데이터|location.*(remov|strip)|strip.*(gps|exif))/i],
    ['/image/mosaic/', /^(?!.*pdf).*(모자이크|블러|얼굴.*가리|번호판.*가리|mosaic|blur|censor)|(사진|이미지|얼굴|번호판|photo|image|face).*(모자이크|블러|가리|mosaic|blur|censor)/i],
    ['/image/id-photo/', /(증명\s*사진|여권\s*사진|민증|반명함|passport\s*photo|id\s*photo)/i],
    ['/image/bg-remove/', /(누끼|배경\s*(제거|지우)|background\s*(remov|cutout)|remove.{0,20}(?:bg|background))/i],
    ['/image/format-convert/', /(webp|avif)/i],
    ['/image/ocr/', /(ocr|영수증.*글자|사진.*글자|이미지.*글자|글자만\s*복사|extract\s*text|scanned.*text|receipt.*text)/i],
    ['/image/compress/', /((사진|이미지|jpg|png|photo|image).*(압축|용량|줄이|작게|compress|shrink|under\s*\d+\s*mb)|(압축|용량.*줄이|shrink|compress).*(사진|이미지|photo|image))/i],
    ['/image/qr-gen/', /(qr.*만들|큐알.*만들|qr\s*code\s*(gen|creat|mak))/i],
    ['/image/qr-scan/', /(qr.*스캔|qr.*인식|큐알.*스캔|scan\s*qr|read\s*qr)/i],
    ['/pdf/pdf-unlock/', /(pdf.*(비밀번호|비번|암호).*(해제|풀|제거)|unlock.{0,12}pdf|pdf.*unlock|remove.{0,12}password.*pdf)/i],
    ['/pdf/pdf-merge/', /((pdf|이력서|계약서|서류|contract).*(합치|병합|하나로|merge|combine)|(merge|combine).*(pdf|contract))/i],
    ['/pdf/pdf-split/', /(pdf.*(나누|분할|자르|페이지\s*추출)|split.{0,14}(?:pdf|out\s*pages?|pages?))/i],
    ['/pdf/pdf-esign/', /(서명|사인|도장|e-?sign|signature|\bsign\b.*(pdf|page|contract)|(pdf|contract).*\bsign\b)/i],
    ['/pdf/pdf-encrypt/', /((pdf|서류|계약서|contract).*(비밀번호|비번|암호|잠금|password\s*protect|encrypt)|(비밀번호|암호)\s*걸)/i],
    ['/pdf/pdf-annotate/', /(pdf.*(주석|형광펜|메모|필기|모자이크|블러|가리|가림|검열|민감정보|개인정보)|(모자이크|블러|가리|가림|검열|redact|mosaic|blur|censor).*pdf|annotate.{0,10}pdf|redact.{0,12}pdf)/i],
    ['/pdf/img-to-pdf/', /((사진|이미지|jpg|png|image|photo)s?\s*(?:을|를)?\s*pdf(?:로)?\s*(변환|만들)|(image|photo|jpg|png)s?\s*(?:to|into)\s*pdf)/i],
    ['/pdf/pdf-to-image/', /(pdf.*(?:을|를)?\s*(사진|이미지|jpg|png)(?:으로|로)?\s*(변환|저장)|pdf.{0,70}(?:to|into)\s*(?:jpg|jpeg|png|image)s?)/i],
    ['/video/trim/', /((영상|동영상|mp4|video|clip).*(자르|잘라|컷|구간|trim|cut)|(trim|cut).*(mp4|video|clip|seconds))/i],
    ['/video/rotate/', /((영상|동영상|mp4|video).*(회전|돌리|뒤집|rotate|upright|flip)|(rotate|flip).*(mp4|video))/i],
    ['/video/compress/', /((영상|동영상|mp4|video|clip).*(압축|용량|줄이|작게|compress|shrink|mb)|(compress|shrink).*(mp4|video))/i],
    ['/video/to-gif/', /((영상|동영상|mp4|video|clip).*(움짤|gif)|(움짤|gif).*(만들|변환|discord))/i],
    ['/video/to-mp3/', /(mp3|음원\s*추출|소리만\s*추출|extract\s*(mp3|audio))/i],
    ['/text/counter/', /(글자\s*수|몇\s*자|바이트\s*수|count\s*(the\s*)?char|character\s*count)/i],
    ['/tools/acqtax/', /(취득세|집\s*살\s*때\s*세금)/i],
    ['/tools/brokerage/', /(복비|중개\s*수수료|중개\s*보수)/i],
    ['/tools/loan/', /(대출|주담대|월\s*상환|원리금|mortgage|loan\s*payment)/i],
    ['/tools/salary/', /(연봉|실수령액|월급\s*세후)/i],
    ['/tools/compound/', /(복리|compound\s*interest|invest.*%)/i],
    ['/tools/unemployment/', /(실업\s*급여|구직\s*급여)/i],
    ['/tools/severance/', /(퇴직금)/i],
    ['/tools/growth/', /((아기|영유아|개월).*(kg|키|몸무게|정상|백분위|성장))/i],
    ['/tools/baby-formula/', /(분유|수유량)/i],
    ['/tools/baby-clothes/', /((아기|신생아|개월).*(옷|몇\s*호|사이즈)|아기\s*옷)/i],
    ['/tools/parental-leave/', /(육아\s*휴직|6\+6)/i],
    ['/tools/bmi/', /(bmi|체질량|비만도)/i],
    ['/tools/calorie/', /(기초\s*대사량|bmr|tdee|하루\s*칼로리|칼로리.*살|daily\s*calor)/i],
  ];

  let catalog = null;
  async function getCatalog() {
    if (catalog) return catalog;
    try {
      const r = await fetch('/common/tool-titles.json');
      const map = await r.json();
      const list = [];
      for (const [p, rawTitle] of Object.entries(map)) {
        const isEnPath = p.startsWith('/en/');
        if (IS_EN ? !isEnPath : isEnPath) continue;
        const base = p.replace(/^\/en/, '');
        if (!/^\/(tools|image|pdf|video|text)\/[^/]+\/$/.test(base)) continue;
        const title = String(rawTitle).replace(/&amp;/g, '&');
        const extra = INTENT_MAP[base] || '';
        list.push({ path: p, base, title, cat: base.split('/')[1], haystack: (title + ' ' + base + ' ' + extra).toLowerCase() });
      }
      catalog = list;
    } catch (_) {
      catalog = [];
    }
    return catalog;
  }

  function findByBase(list, basePath) {
    return list.find((item) => item.base === basePath);
  }

  function tryGreetingOrMeta(q, list) {
    const clean = q.trim().toLowerCase().replace(/[!?.,~\s]+/g, ' ').trim();
    if (/^(안녕|안녕하세요|안녕하십니까|하이|헬로|방가|반가워|반가워요|ㅎㅇ|ㅇㅇ|hi|hello|hey|yo|good morning|good afternoon|good evening)$/.test(clean)) {
      return {
        trace: IS_EN ? ['Instant reply'] : ['즉시 응답'],
        text: IS_EN
          ? `Hi! I'm TayStudio AI Assistant. Ask me to find any of our ${list.length} free browser tools, calculate BMI/mortgage/compound interest, or drop images & PDFs with 📎 to convert and merge right here.`
          : `안녕하세요! TayStudio AI 도우미입니다. 보유한 ${list.length}개 무료 도구를 찾아드리고, 연봉·BMI·대출은 바로 계산하며, 이미지나 PDF를 📎로 올리시면 여기서 직접 변환·병합해 드려요.`,
        promptAttach: true,
        chips: IS_EN
          ? ['Find a tool to merge & sign a PDF', 'Tool to pull MP3 audio from a video', 'BMI 178cm 74kg']
          : ['이력서 PDF 합치고 서명할 도구 찾아줘', '영상에서 소리만 MP3 뽑는 도구 있어?', '연봉 6500만원 실수령액'],
      };
    }
    if (/^(고마워|고마워요|감사|감사합니다|땡큐|ㄳ|ㄱㅅ|thanks|thank you|thx|ty)$/.test(clean)) {
      return {
        trace: IS_EN ? ['Instant reply'] : ['즉시 응답'],
        text: IS_EN ? 'You are welcome! Ask for another tool or drop a file anytime.' : '천만에요! 다른 도구 찾기나 파일 변환이 필요할 때 언제든 말씀해 주세요.',
      };
    }
    if (/(뭐\s*할\s*수\s*있|무슨\s*기능|어떤\s*도구|도움말|사용법|넌\s*누구|누구야|정체가|what\s*can\s*you\s*do|who\s*are\s*you|^help$)/i.test(clean)) {
      return {
        trace: IS_EN ? ['TayStudio AI Assistant'] : ['TayStudio AI 도우미'],
        text: IS_EN
          ? `I am TayStudio AI Assistant (${list.length} free browser tools + local file executor):\n• Fast tool finder & multi-step workflows\n• Instant calculators (BMI, calories, compound interest, mortgage, char count)\n• Direct in-browser execution with 📎: Images → PDF, Merge PDFs, Strip GPS/EXIF + Resize + WebP/JPG, Stitch images\n• Chrome on-device Gemini Nano assist when available`
          : `저는 TayStudio AI 도우미입니다 (${list.length}개 무료 도구 + 로컬 파일 실행):\n• 빠른 도구 검색 & 복합 작업 순서 안내\n• 연봉·BMI·복리·대출·글자수 즉시 계산\n• 📎 파일 첨부 시 여기서 바로 실행: 이미지 → PDF, PDF 병합, GPS/EXIF 삭제·압축·리사이즈·WebP 변환, 이미지 이어붙이기\n• Chrome 내장 AI(Gemini Nano) 지원 시 자연어 대화 보조`,
        promptAttach: true,
      };
    }
    // Catch keyboard-smash / pure Korean jamo gibberish instantly (avoid wasting LLM time)
    const stripped = q.replace(/[\s!?.,'"~`@#$%^&*()_+\-=\[\]{};:<>\/\\|]/g, '');
    const jamoCount = (stripped.match(/[ㄱ-ㅎㅏ-ㅣ]/g) || []).length;
    if (!stripped || stripped.length <= 1 || (jamoCount >= 2 && jamoCount / stripped.length >= 0.35) || /^[asdfghjklqwertyuiopzxcvbnm]{5,}$/i.test(stripped) && !/[aeiou]/i.test(stripped)) {
      return {
        trace: IS_EN ? ['Input check'] : ['입력 확인'],
        text: IS_EN
          ? 'Looks like a typo! Tell me what tool you need (e.g. "compress video", "sign PDF") or drop a file with 📎.'
          : '오타가 섞인 것 같아요! 필요하신 작업(예: "사진 집주소 삭제", "연봉 6천 실수령액")을 적거나 📎로 이미지·PDF를 바로 올려보세요.',
        promptAttach: true,
      };
    }
    return null;
  }

  function tryInlineCalc(q, list) {
    const cntMatch = q.match(/(?:글자수|글자\s*수|count\s*chars?|length)\s*[:：]\s*(.+)$/i);
    if (cntMatch) {
      const sample = cntMatch[1];
      const noSpace = sample.replace(/\s/g, '').length;
      const bytes = new TextEncoder().encode(sample).length;
      const tool = findByBase(list, '/text/counter/');
      return {
        trace: IS_EN ? ['Inline: Character Counter'] : ['바로 실행: 글자수 카운터'],
        text: IS_EN
          ? `Counted locally: ${sample.length} characters (${noSpace} without spaces, ${bytes} UTF-8 bytes).`
          : `공백 포함 ${sample.length}자, 공백 제외 ${noSpace}자, UTF-8 ${bytes}바이트입니다.`,
        metrics: [
          { k: IS_EN ? 'With spaces' : '공백 포함', v: `${sample.length}` },
          { k: IS_EN ? 'No spaces' : '공백 제외', v: `${noSpace}` },
          { k: 'UTF-8', v: `${bytes} B` },
        ],
        tools: tool ? [tool] : [],
      };
    }

    if (!IS_EN && /(연봉|실수령|세후)/.test(q) && /\d/.test(q)) {
      let annual = 0;
      const mEok = q.match(/(\d+(?:\.\d+)?)\s*억/);
      const mCheon = q.match(/(\d+(?:\.\d+)?)\s*천/);
      const mMan = q.match(/(\d+(?:\.\d+)?)\s*만/);
      const mPlain = q.match(/연봉\s*(\d{4,5})/);
      if (mEok) annual += parseFloat(mEok[1]) * 1e8;
      if (mCheon) annual += parseFloat(mCheon[1]) * 1e7;
      if (mMan) annual += parseFloat(mMan[1]) * 1e4;
      if (!annual && mPlain) {
        const v = parseFloat(mPlain[1]);
        annual = v >= 1000 ? v * 1e4 : v * 1e7;
      }
      if (annual >= 1e7 && annual <= 1e9) {
        const monthly = annual / 12;
        const taxable = Math.max(0, monthly - 200000);
        const ded = Math.min(taxable, 6170000) * 0.045 + taxable * 0.03545 * 1.1295 + taxable * 0.009;
        let taxRate = 0.03;
        if (annual > 1.2e8) taxRate = 0.175;
        else if (annual > 8.8e7) taxRate = 0.125;
        else if (annual > 6e7) taxRate = 0.082;
        else if (annual > 4.5e7) taxRate = 0.055;
        const tax = taxable * taxRate * 1.1;
        const net = monthly - ded - tax;
        const t1 = findByBase(list, '/tools/salary/');
        return {
          trace: ['바로 실행: 연봉 실수령액', `연봉 ${(annual / 1e4).toLocaleString()}만원`],
          text: `연봉 ${(annual / 1e4).toLocaleString()}만원(1인·식대 20만원 기준)의 예상 월 실수령액은 약 ${Math.round(net).toLocaleString()}원입니다.`,
          metrics: [
            { k: '예상 월 실수령', v: `${Math.round(net).toLocaleString()}원` },
            { k: '세전 월급', v: `${Math.round(monthly).toLocaleString()}원` },
          ],
          tools: t1 ? [t1] : [],
        };
      }
    }

    if (/(bmi|체질량|비만도|기초\s*대사량|tdee|bmr|칼로리|calor)/i.test(q) && /\d{2,3}/.test(q)) {
      const cmM = q.match(/(\d{3}(?:\.\d+)?)\s*cm/i) || q.match(/키(?:는|가|은)?\s*(\d{3}(?:\.\d+)?)/);
      const kgM = q.match(/(\d{2,3}(?:\.\d+)?)\s*kg/i) || q.match(/(?:몸무게|체중)(?:는|가|은)?\s*(\d{2,3}(?:\.\d+)?)/);
      if (cmM && kgM) {
        const cm = parseFloat(cmM[1]);
        const kg = parseFloat(kgM[1]);
        const ageM = q.match(/(\d{2})\s*(?:살|세|yo|yr|years)/i);
        const age = ageM ? parseFloat(ageM[1]) : 30;
        const isFemale = /(여|female|woman)/i.test(q);
        const bmi = kg / ((cm / 100) ** 2);
        const bmr = 10 * kg + 6.25 * cm - 5 * age + (isFemale ? -161 : 5);
        const tdee = bmr * 1.375;
        const cut = Math.max(1200, tdee - 450);
        const wantsCal = /(칼로리|기초\s*대사량|살\s*빠|다이어트|calor|tdee|bmr)/i.test(q);
        const status = IS_EN
          ? (bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese')
          : (bmi < 18.5 ? '저체중' : bmi < 23 ? '정상' : bmi < 25 ? '과체중' : '비만');
        const t1 = findByBase(list, '/tools/bmi/');
        const t2 = findByBase(list, '/tools/calorie/');
        const metrics = [{ k: 'BMI', v: bmi.toFixed(1) }, { k: IS_EN ? 'Category' : '판정', v: status }];
        if (wantsCal) {
          metrics.push({ k: IS_EN ? 'Maintain (TDEE)' : '유지 칼로리', v: `${Math.round(tdee)} kcal` });
          metrics.push({ k: IS_EN ? 'Fat Loss Target' : '감량 권장', v: `~${Math.round(cut)} kcal` });
        }
        return {
          trace: IS_EN ? ['Inline: BMI + TDEE', `${cm}cm, ${kg}kg`] : ['바로 실행: BMI · 칼로리', `${cm}cm · ${kg}kg`],
          text: IS_EN
            ? (wantsCal ? `BMI is ${bmi.toFixed(1)} (${status}), maintenance ~${Math.round(tdee)} kcal/day, gentle deficit ~${Math.round(cut)} kcal/day.` : `BMI is ${bmi.toFixed(1)} (${status}).`)
            : (wantsCal ? `키 ${cm}cm · ${kg}kg 기준 BMI ${bmi.toFixed(1)}(${status}), 유지 ${Math.round(tdee)} kcal, 감량 권장 ~${Math.round(cut)} kcal입니다.` : `키 ${cm}cm · ${kg}kg 기준 BMI는 ${bmi.toFixed(1)}(${status})입니다.`),
          metrics,
          tools: [t1, t2].filter(Boolean),
        };
      }
    }

    const metrics = [], traces = [], parts = [], extraTools = [];
    if (/(복리|compound|invest)/i.test(q) && /\d/.test(q)) {
      const compSent = q.replace(/(\d)\.(\d)/g, '$1__DOT__$2').split(/[?!,.]+/).map((s) => s.replace(/__DOT__/g, '.')).find((s) => /(복리|compound|invest)/i.test(s)) || q;
      const rateM = compSent.match(/(\d+(?:\.\d+)?)\s*%/) || q.match(/(\d+(?:\.\d+)?)\s*%/);
      const yrM = compSent.match(/(\d+)\s*(?:년|yr|years?)/i) || q.match(/(\d+)\s*(?:년|yr|years?)/i);
      const amtM = IS_EN
        ? (compSent.match(/\$\s*(\d+(?:,\d+)*)(?!\s*k)/i) || q.match(/\$\s*(\d+(?:,\d+)*)(?!\s*k)/i))
        : (compSent.match(/(\d+(?:\.\d+)?)\s*만/) || q.match(/(\d+(?:\.\d+)?)\s*만/));
      if (rateM && yrM && amtM) {
        const rate = parseFloat(rateM[1]) / 100;
        const years = parseInt(yrM[1], 10);
        const monthly = IS_EN ? parseFloat(amtM[1].replace(/,/g, '')) : parseFloat(amtM[1]) * 1e4;
        const r = rate / 12, n = years * 12;
        const fv = monthly * (((1 + r) ** n - 1) / r) * (1 + r);
        traces.push(IS_EN ? 'Inline: Compound Interest' : '바로 실행: 복리 계산');
        metrics.push({ k: IS_EN ? `Compound (${years}y)` : `복리 ${years}년 후`, v: IS_EN ? `$${Math.round(fv).toLocaleString()}` : `${Math.round(fv / 1e4).toLocaleString()}만원` });
        parts.push(IS_EN ? `$${Math.round(monthly).toLocaleString()}/mo at ${(rate * 100).toFixed(1)}% for ${years}y → ~$${Math.round(fv).toLocaleString()}.` : `월 ${(monthly / 1e4).toLocaleString()}만원 · 연 ${(rate * 100).toFixed(1)}% · ${years}년 복리 시 약 ${Math.round(fv / 1e4).toLocaleString()}만원입니다.`);
        const t = findByBase(list, '/tools/compound/');
        if (t) extraTools.push(t);
      }
    }

    if (/(대출|주담대|상환|mortgage|loan)/i.test(q) && /\d/.test(q)) {
      const loanSent = q.replace(/(\d)\.(\d)/g, '$1__DOT__$2').split(/[?!,.]+/).map((s) => s.replace(/__DOT__/g, '.')).find((s) => /(대출|주담대|상환|mortgage|loan)/i.test(s)) || q;
      const rateM = loanSent.match(/(\d+(?:\.\d+)?)\s*%/) || q.match(/(\d+(?:\.\d+)?)\s*%/);
      const yrM = loanSent.match(/(\d+)\s*(?:년|yr|years?)/i) || q.match(/(\d+)\s*(?:년|yr|years?)/i);
      let principal = 0;
      if (IS_EN) {
        const mK = loanSent.match(/\$\s*(\d+(?:\.\d+)?)\s*k/i) || q.match(/\$\s*(\d+(?:\.\d+)?)\s*k/i);
        const mFull = loanSent.match(/\$\s*(\d{1,3}(?:,\d{3})+)/) || q.match(/\$\s*(\d{1,3}(?:,\d{3})+)/);
        if (mK) principal = parseFloat(mK[1]) * 1000;
        else if (mFull) principal = parseFloat(mFull[1].replace(/,/g, ''));
      } else {
        const mEok = loanSent.match(/(\d+(?:\.\d+)?)\s*억/);
        const mCheon = loanSent.match(/(\d+(?:\.\d+)?)\s*천/);
        if (mEok) principal += parseFloat(mEok[1]) * 1e8;
        if (mCheon) principal += parseFloat(mCheon[1]) * 1e7;
      }
      if (principal > 0 && rateM && yrM) {
        const rate = parseFloat(rateM[1]) / 100;
        const years = parseInt(yrM[1], 10);
        const r = rate / 12, n = years * 12;
        const pmt = principal * (r * (1 + r) ** n) / ((1 + r) ** n - 1);
        traces.push(IS_EN ? 'Inline: Loan / Mortgage' : '바로 실행: 대출 월 상환액');
        metrics.push({ k: IS_EN ? `Mortgage (${years}y)` : `월 상환액 (${years}년)`, v: IS_EN ? `$${Math.round(pmt).toLocaleString()}/mo` : `${Math.round(pmt).toLocaleString()}원` });
        parts.push(IS_EN ? `$${Math.round(principal).toLocaleString()} at ${(rate * 100).toFixed(2)}% for ${years}y → ~$${Math.round(pmt).toLocaleString()}/mo.` : `${(principal / 1e8).toFixed(1)}억원 · 연 ${(rate * 100).toFixed(2)}% · ${years}년 원리금균등 월 상환액은 약 ${Math.round(pmt).toLocaleString()}원입니다.`);
        const t = findByBase(list, '/tools/loan/');
        if (t) extraTools.push(t);
      }
    }

    if (metrics.length > 0) {
      const companion = matchTools(q, list);
      const merged = [...companion];
      for (const et of extraTools) if (!merged.some((m) => m.base === et.base)) merged.push(et);
      merged.sort((a, b) => (PIPELINE_ORDER[a.base] || 99) - (PIPELINE_ORDER[b.base] || 99));
      return { trace: traces, text: parts.join(' '), metrics, tools: merged.slice(0, 4), numbered: merged.length >= 2 };
    }
    return null;
  }

  function matchTools(q, list) {
    const explicitHits = [];
    for (const [base, re] of EXPLICIT_INTENTS) {
      if (re.test(q)) {
        const found = findByBase(list, base);
        if (found && !explicitHits.some((x) => x.base === base)) explicitHits.push(found);
      }
    }
    if (explicitHits.length > 0) {
      explicitHits.sort((a, b) => (PIPELINE_ORDER[a.base] || 99) - (PIPELINE_ORDER[b.base] || 99));
      return explicitHits.slice(0, 4);
    }

    const low = q.toLowerCase();
    const rawTokens = low.replace(/[?!.,~()\[\]{}"'""'']/g, ' ').split(/\s+/).filter((w) => w.length >= 2);
    const stop = new Set([
      '가능해', '가능한가요', '있어', '있나요', '해줘', '하고', '싶어', '알려줘', '어떻게', '어디', '무료로', '만들어줘', '바꿔줘',
      'can', 'you', 'how', 'the', 'for', 'and', 'with', 'want', 'need', 'this', 'that', 'please', 'free', 'tool', 'tools',
      'what', 'should', 'would', 'could', 'about', 'from', 'into', 'your', 'have', 'here', 'there', 'where', 'when', 'today', 'tonight',
    ]);
    const shortAsciiOk = new Set(['qr', 'id', 'mb', 'kb', 'px', 'ai']);
    const tokens = rawTokens
      .map((w) => w.replace(/(에서|으로|하고|인데|까지|부터|이랑|랑|을|를|이|가|은|는|도|만|에|의|로)$/, ''))
      .filter((w) => {
        if (w.length < 2 || stop.has(w)) return false;
        if (/^[a-z0-9]+$/.test(w) && w.length < 3 && !shortAsciiOk.has(w)) return false;
        return true;
      });
    const scored = list.map((item) => {
      let score = 0;
      const titleLow = item.title.toLowerCase();
      for (const tok of tokens) {
        if (/^[a-z0-9]+$/.test(tok)) {
          const re = new RegExp(`\\b${tok}`);
          if (re.test(titleLow)) score += 5;
          else if (re.test(item.haystack)) score += 3;
        } else {
          if (titleLow.includes(tok)) score += 5;
          else if (item.haystack.includes(tok)) score += 3;
        }
      }
      return { item, score };
    });
    const filtered = scored.filter((x) => x.score >= 3).sort((a, b) => b.score - a.score);
    if (!filtered.length) return [];
    const topScore = filtered[0].score;
    return filtered.filter((x) => x.score >= Math.max(3, topScore * 0.55)).slice(0, 3).map((x) => x.item);
  }

  // =========================================================================
  // LAYER 3: CHROME ON-DEVICE AI (GEMINI NANO) CONVERSATIONAL + ROUTING ASSIST
  // Supports both window.LanguageModel and legacy window.ai.languageModel.
  // 100% optional: Safari / Firefox / Edge / mobile fall back cleanly with 0 errors.
  // =========================================================================
  let chromeAiStatus = 'unknown'; // 'unknown' | 'available' | 'unavailable'
  let chromeAiSession = null;

  function getChromeAiApi() {
    if (typeof window.LanguageModel !== 'undefined' && typeof window.LanguageModel.create === 'function') {
      return window.LanguageModel;
    }
    if (window.ai && window.ai.languageModel && typeof window.ai.languageModel.create === 'function') {
      return window.ai.languageModel;
    }
    return null;
  }

  async function detectChromeAi() {
    if (chromeAiStatus !== 'unknown') return chromeAiStatus === 'available';
    const api = getChromeAiApi();
    if (!api) {
      chromeAiStatus = 'unavailable';
      return false;
    }
    try {
      let avail = null;
      if (typeof api.availability === 'function') avail = await api.availability();
      else if (typeof api.capabilities === 'function') {
        const cap = await api.capabilities();
        avail = cap && cap.available;
      }
      if (avail === 'available' || avail === 'readily') {
        chromeAiStatus = 'available';
        return true;
      }
    } catch (_) {}
    chromeAiStatus = 'unavailable';
    return false;
  }

  async function getChromeAiSession(list) {
    if (chromeAiSession) return chromeAiSession;
    const api = getChromeAiApi();
    if (!api) return null;
    const catalogLines = list.map((t) => `${t.path}: ${t.title}`).join('\n');
    const systemPrompt = IS_EN
      ? `You are TayStudio AI Assistant, a concise, helpful browser-local assistant.
You can: (1) recommend ONLY real tools from the catalog below, (2) invite the user to attach images/PDFs with 📎 to convert/merge directly in chat, and (3) answer brief conversational follow-ups naturally in 1-2 short sentences.
Never invent tool URLs or features outside the catalog.
Reply ONLY in valid JSON: {"reply": "short natural answer", "paths": ["/en/.../"], "suggestAttach": false}
Catalog:\n${catalogLines}`
      : `당신은 TayStudio AI 도우미입니다. 친절하고 간결한 한국어 도우미로 1~2문장으로 자연스럽게 답하세요.
가능한 일: (1) 아래 카탈로그에 실제로 있는 도구 경로만 추천, (2) 이미지·PDF 변환/병합이 필요하면 📎 버튼으로 파일 첨부를 안내, (3) 일상 대화나 맥락 있는 후속 질문에 자연스럽게 응대.
카탈로그에 없는 URL이나 미지원 기능을 절대 지어내지 마세요.
반드시 JSON 형식으로만 답하세요: {"reply": "자연스러운 짧은 답변", "paths": ["/.../" ], "suggestAttach": false}
카탈로그:\n${catalogLines}`;

    try {
      chromeAiSession = await api.create({
        systemPrompt,
        initialPrompts: [{ role: 'system', content: systemPrompt }],
      });
    } catch (_) {
      try {
        chromeAiSession = await api.create({ systemPrompt });
      } catch (__) {
        chromeAiSession = null;
      }
    }
    return chromeAiSession;
  }

  async function tryChromeAiAssist(q, list, onStatus) {
    const ok = await detectChromeAi();
    if (!ok) return null;
    if (onStatus) {
      onStatus(IS_EN ? 'Chrome AI (Gemini Nano) is thinking...' : 'Chrome AI (Gemini Nano)가 답변을 준비 중...');
    }
    const session = await getChromeAiSession(list);
    if (!session || typeof session.prompt !== 'function') return null;

    try {
      const raw = await Promise.race([
        session.prompt(q),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 12000)),
      ]);
      if (!raw || typeof raw !== 'string') return null;

      let reply = '';
      let rawPaths = [];
      let suggestAttach = false;

      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          if (typeof parsed.reply === 'string') reply = parsed.reply.trim();
          if (Array.isArray(parsed.paths)) rawPaths = parsed.paths;
          if (parsed.suggestAttach === true) suggestAttach = true;
        } catch (_) {}
      }

      if (!reply) {
        // Plain-text fallback if Nano answered without JSON wrapper
        reply = raw.replace(/```[\s\S]*?```/g, '').trim().slice(0, 320);
        const foundPaths = raw.match(/\/(?:en\/)?(?:tools|image|pdf|video|text)\/[a-z0-9-]+\//gi);
        if (foundPaths) rawPaths = foundPaths;
      }

      // Strict hallucination guard: ONLY allow verified catalog URLs
      const byPath = new Map(list.map((t) => [t.path, t]));
      const byBase = new Map(list.map((t) => [t.base, t]));
      const verified = [];
      for (const p of rawPaths) {
        if (typeof p !== 'string') continue;
        const norm = p.trim().endsWith('/') ? p.trim() : `${p.trim()}/`;
        const hit = byPath.get(norm) || byBase.get(norm.replace(/^\/en/, ''));
        if (hit && !verified.some((v) => v.path === hit.path)) verified.push(hit);
      }

      if (!reply && !verified.length) return null;
      return {
        trace: IS_EN ? ['Chrome AI (Gemini Nano)', 'On-device'] : ['Chrome AI (Gemini Nano)', '온디바이스'],
        text: reply || (IS_EN ? 'Here are the matching TayStudio tools:' : '관련된 TayStudio 도구를 찾았어요:'),
        tools: verified.slice(0, 4),
        numbered: verified.length >= 2,
        promptAttach: suggestAttach,
      };
    } catch (_) {
      // Reset session on error/timeout so next turn can recover cleanly
      chromeAiSession = null;
      return null;
    }
  }

  async function answerQuery(q, attachedFiles, onStatus) {
    const list = await getCatalog();

    // 1. If files are attached, try to ACTUALLY EXECUTE the requested file operation right here!
    if (attachedFiles && attachedFiles.length > 0) {
      const executed = await runAttachedFileCommand(q, attachedFiles, list, onStatus);
      if (executed) return executed;
    }

    // 2. Greeting / meta / gibberish check (instant 0ms, never blocks on LLM)
    const greet = tryGreetingOrMeta(q, list);
    if (greet) return greet;

    // 3. If user explicitly asks to turn images into PDF right here without attaching yet
    if ((!attachedFiles || !attachedFiles.length) && /(이미지|사진|jpg|png|webp|photo|image).*(pdf|피디에프).*(만들|변환|해줘|make|turn|convert)/i.test(q)) {
      return {
        trace: IS_EN ? ['Ready to run: Image → PDF'] : ['바로 실행 가능: 이미지 → PDF'],
        text: IS_EN
          ? 'Attach or drop your images right here and I will convert them into a PDF immediately with no page jump and zero uploads!'
          : '이미지를 📎 버튼으로 올리시거나 여기로 드래그해 주세요! 올리자마자 이 자리에서 바로 PDF 파일로 만들어드릴게요.',
        promptAttach: true,
        tools: [findByBase(list, '/pdf/img-to-pdf/')].filter(Boolean),
      };
    }

    // 4. Inline calculators (instant <5ms)
    const inline = tryInlineCalc(q, list);
    if (inline) return inline;

    // 5. Explicit unsupported features (honest refusal, zero hallucination)
    for (const u of UNSUPPORTED) {
      if (u.re.test(q)) {
        return {
          trace: IS_EN ? ['Not supported yet'] : ['미지원 기능 안내'],
          text: IS_EN ? u.en : u.ko,
          tools: u.fallback.map((b) => findByBase(list, b)).filter(Boolean),
        };
      }
    }

    // 6. Fast semantic tool catalog router (instant <5ms — core multi-step finder)
    const matched = matchTools(q, list);
    if (matched.length > 0) {
      const multi = matched.length >= 2;
      return {
        trace: IS_EN ? [`Matched ${matched.length}-step workflow`, 'Runs locally'] : [`${matched.length}단계 워크플로 매칭`, '로컬 처리'],
        text: IS_EN
          ? (multi ? `Here is the ${matched.length}-step browser workflow:` : 'Click below to open this tool (or attach images/PDFs with 📎 to run directly here):')
          : (multi ? `아래 ${matched.length}개 도구를 순서대로 쓰면 바로 해결됩니다:` : '아래 도구로 이동하거나, 이미지/PDF는 📎로 올려주시면 여기서 직접 처리해드려요:'),
        tools: matched,
        numbered: multi,
      };
    }

    // 7. Chrome On-Device AI (Gemini Nano) conversational & open-intent assist (with hallucination guard)
    const nanoRes = await tryChromeAiAssist(q, list, onStatus);
    if (nanoRes) return nanoRes;

    // 8. Clean cross-browser fallback (Safari / Firefox / Edge / mobile)
    const hubs = IS_EN
      ? [{ path: '/en/pdf/', title: 'Browse all PDF Tools' }, { path: '/en/image/', title: 'Browse all Image Tools' }, { path: '/en/video/', title: 'Browse all Video Tools' }]
      : [{ path: '/pdf/', title: 'PDF 도구 전체 보기' }, { path: '/image/', title: '이미지 도구 전체 보기' }, { path: '/video/', title: '동영상 도구 전체 보기' }];
    return {
      trace: IS_EN ? ['Local Assistant'] : ['로컬 도우미'],
      text: IS_EN
        ? `I couldn't find an exact match among ${list.length} tools yet. Tell me the task (e.g. "sign PDF", "strip GPS", "BMI 178cm 74kg") or drop images/PDFs with 📎 to run directly here:`
        : `현재 ${list.length}개 도구 중 딱 맞는 항목을 아직 못 찾았어요. 원하시는 작업(예: "사진 집주소 삭제", "연봉 6천 실수령액")을 말씀하시거나 📎로 이미지·PDF를 바로 올려보세요:`,
      promptAttach: true,
      tools: hubs,
    };
  }

  async function inspectNewFiles(files) {
    const imgs = files.filter(isImageFile);
    const pdfs = files.filter(isPdfFile);
    const heics = files.filter(isHeicFile);
    const videos = files.filter(isVideoFile);

    if (imgs.length > 0) {
      let exifCount = 0;
      for (const f of imgs) {
        if (/jpe?g$/i.test(f.name) || f.type === 'image/jpeg') {
          const buf = await f.slice(0, 65536).arrayBuffer();
          if (new TextDecoder('latin1').decode(new Uint8Array(buf)).includes('Exif\0\0')) exifCount++;
        }
      }
      const totalSize = fmtBytes(imgs.reduce((s, f) => s + f.size, 0));
      const chips = IS_EN
        ? ['Turn into PDF', 'Strip GPS & compress', 'Convert to WebP', ...(imgs.length >= 2 ? ['Stitch vertically'] : [])]
        : ['PDF로 만들어줘', '집주소 지우고 압축해줘', 'WebP로 변환해줘', ...(imgs.length >= 2 ? ['세로로 이어붙여줘'] : [])];
      return {
        trace: [IS_EN ? `${imgs.length} image(s) attached` : `이미지 ${imgs.length}장 준비됨`, totalSize, ...(exifCount ? [IS_EN ? 'EXIF detected ⚠️' : 'EXIF 감지 ⚠️'] : [])],
        text: IS_EN
          ? `Ready! ${imgs.length} image(s) (${totalSize})${exifCount ? ' (EXIF metadata detected!)' : ''}. Pick an instant action below or type what you want (e.g. "resize to 1200px WebP"):`
          : `이미지 ${imgs.length}장(${totalSize}) 준비됐어요!${exifCount ? ' ⚠️ 사진에 EXIF(위치/기종) 정보가 감지되었습니다.' : ''} 아래 버튼을 누르거나 원하는 작업을 적어주시면 여기서 바로 실행해드릴게요:`,
        chips,
      };
    }

    if (pdfs.length >= 2) {
      const totalSize = fmtBytes(pdfs.reduce((s, f) => s + f.size, 0));
      return {
        trace: [IS_EN ? `${pdfs.length} PDFs attached` : `PDF ${pdfs.length}개 준비됨`, totalSize],
        text: IS_EN
          ? `Ready! ${pdfs.length} PDFs (${totalSize}). Click below or type "merge" to combine them right here:`
          : `PDF ${pdfs.length}개(${totalSize}) 준비됐어요! 아래 버튼을 누르거나 "합쳐줘"라고 입력하면 바로 1개 PDF로 병합해드릴게요:`,
        chips: IS_EN ? ['Merge PDFs'] : ['PDF 하나로 합쳐줘'],
      };
    }

    if (pdfs.length === 1) {
      const f = pdfs[0];
      const buf = await f.slice(0, 65536).arrayBuffer();
      const isEnc = new TextDecoder('latin1').decode(new Uint8Array(buf)).includes('/Encrypt');
      const list = await getCatalog();
      return {
        trace: [IS_EN ? 'PDF ready' : 'PDF 1개 준비됨', fmtBytes(f.size), isEnc ? (IS_EN ? 'Encrypted 🔒' : '암호화됨 🔒') : (IS_EN ? 'Unlocked' : '편집 가능')],
        text: IS_EN
          ? (isEnc ? `"${f.name}" is password-protected. Open Unlock PDF below:` : `"${f.name}" (${fmtBytes(f.size)}) attached! Drop another PDF to merge here, or open an interactive PDF tool:`)
          : (isEnc ? `"${f.name}"은 비밀번호가 걸려 있어요. 아래에서 바로 해제할 수 있어요:` : `"${f.name}"(${fmtBytes(f.size)}) 준비됐어요! PDF를 1개 더 올리면 여기서 바로 합칠 수 있고, 서명·암호화는 아래 도구로 이동하세요:`),
        tools: (isEnc ? ['/pdf/pdf-unlock/'] : ['/pdf/pdf-esign/', '/pdf/pdf-split/', '/pdf/pdf-encrypt/']).map((b) => findByBase(list, b)).filter(Boolean),
      };
    }

    if (heics.length || videos.length) {
      const list = await getCatalog();
      return runAttachedFileCommand('', files, list);
    }
    return {
      text: IS_EN ? 'Attached! Tell me what you want to do with this file.' : '파일이 첨부됐어요! 어떤 작업을 원하시는지 적어주세요.',
    };
  }

  function injectStyles() {
    if (document.getElementById('ts-agent-css')) return;
    const style = document.createElement('style');
    style.id = 'ts-agent-css';
    style.textContent = `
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
      .ts-agent-panel {
        position: fixed; right: 20px; bottom: 78px;
        width: min(410px, calc(100vw - 24px)); height: min(610px, calc(100vh - 104px));
        z-index: 9995; display: none; flex-direction: column;
        background: var(--card, #ffffff); color: var(--text, #0f172a);
        border: 1px solid var(--border, #e2e8f0); border-radius: 20px;
        box-shadow: 0 20px 50px rgba(15, 23, 42, 0.22); overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, "Pretendard", "Apple SD Gothic Neo", "Segoe UI", sans-serif;
      }
      .ts-agent-panel.open { display: flex; animation: tsAgentPop .09s ease-out; }
      .ts-agent-panel.drag-over { border-color: #2563eb; box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.22); }
      @keyframes tsAgentPop { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
      .ts-agent-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 13px 16px; border-bottom: 1px solid var(--border, #e2e8f0); background: var(--card, #ffffff);
      }
      .ts-agent-head-l { display: flex; align-items: center; gap: 9px; min-width: 0; }
      .ts-agent-badge {
        width: 28px; height: 28px; border-radius: 8px; flex-shrink: 0;
        background: linear-gradient(135deg, #3b82f6, #1d4ed8);
        color: #fff; font-weight: 900; font-size: 14px; display: grid; place-items: center;
      }
      .ts-agent-title { font-size: 14px; font-weight: 800; line-height: 1.25; }
      .ts-agent-sub { font-size: 11px; color: #059669; font-weight: 600; }
      .ts-agent-head-r { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
      button.ts-agent-help, button.ts-agent-close {
        height: 32px !important; min-width: 32px !important; padding: 0 !important; margin: 0 !important;
        flex-shrink: 0; display: inline-flex !important; align-items: center; justify-content: center;
        border-radius: 8px !important; border: 1px solid var(--border, #e2e8f0) !important;
        background: transparent !important; color: var(--muted, #64748b) !important; cursor: pointer; font-size: 13px !important; font-weight: 700; line-height: 1 !important;
      }
      button.ts-agent-help { width: auto !important; padding: 0 9px !important; gap: 4px; font-size: 12px !important; }
      button.ts-agent-close { width: 32px !important; font-size: 14px !important; }
      button.ts-agent-help:hover, button.ts-agent-help.active { border-color: #2563eb !important; color: #2563eb !important; background: rgba(37, 99, 235, 0.08) !important; }
      .ts-agent-guide {
        display: none; flex: 1; overflow-y: auto; padding: 14px;
        background: var(--bg, #f8fafc); flex-direction: column; gap: 10px;
      }
      .ts-agent-panel.show-guide .ts-agent-body,
      .ts-agent-panel.show-guide .ts-tray,
      .ts-agent-panel.show-guide .ts-agent-foot { display: none !important; }
      .ts-agent-panel.show-guide .ts-agent-guide { display: flex; }
      .ts-guide-card {
        background: var(--card, #ffffff); border: 1px solid var(--border, #e2e8f0);
        border-radius: 12px; padding: 11px 13px;
      }
      .ts-guide-card h4 { margin: 0 0 6px; font-size: 13px; font-weight: 800; color: var(--text, #0f172a); display: flex; align-items: center; gap: 6px; }
      .ts-guide-card ul { margin: 0; padding-left: 16px; font-size: 12.2px; line-height: 1.55; color: var(--muted, #475569); }
      .ts-guide-card li { margin-bottom: 3px; word-break: keep-all; }
      .ts-guide-card b { color: var(--text, #0f172a); }
      .ts-guide-card.warn { background: rgba(245, 158, 11, 0.06); border-color: rgba(245, 158, 11, 0.28); }
      .ts-guide-tries { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 7px; }
      button.ts-guide-try {
        width: auto !important; min-width: 0 !important; margin: 0 !important;
        padding: 4px 9px !important; border-radius: 999px !important;
        border: 1px solid rgba(37, 99, 235, 0.28) !important; background: rgba(37, 99, 235, 0.07) !important;
        color: #1d4ed8 !important; font-size: 11px !important; font-weight: 600; line-height: 1.35 !important;
        cursor: pointer; text-align: left; font-family: inherit;
      }
      button.ts-guide-try:hover { background: rgba(37, 99, 235, 0.15) !important; border-color: #2563eb !important; }
      .ts-guide-actions { display: flex; gap: 8px; flex-wrap: wrap; padding-top: 2px; }
      button.ts-guide-back {
        flex: 1; width: auto !important; min-width: 0 !important; margin: 0 !important;
        height: 36px !important; padding: 0 12px !important; border-radius: 10px !important;
        border: none !important; background: #2563eb !important; color: #fff !important;
        font-size: 12.5px !important; font-weight: 700; cursor: pointer;
      }
      a.ts-guide-blog {
        display: inline-flex; align-items: center; justify-content: center;
        height: 36px; padding: 0 12px; border-radius: 10px;
        border: 1px solid var(--border, #e2e8f0); background: var(--card, #ffffff);
        color: var(--text, #0f172a); text-decoration: none; font-size: 12px; font-weight: 700;
      }
      a.ts-guide-blog:hover { border-color: #2563eb; color: #2563eb; text-decoration: none; }
      .ts-agent-body {
        flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 12px;
        background: var(--bg, #f8fafc);
      }
      .ts-msg { max-width: 93%; display: flex; flex-direction: column; gap: 6px; }
      .ts-msg.user { align-self: flex-end; }
      .ts-msg.bot { align-self: flex-start; }
      .ts-bubble { padding: 10px 13px; border-radius: 14px; font-size: 13.5px; line-height: 1.5; word-break: keep-all; white-space: pre-line; }
      .ts-msg.user .ts-bubble { background: #2563eb; color: #fff; border-bottom-right-radius: 4px; }
      .ts-msg.bot .ts-bubble { background: var(--card, #ffffff); color: var(--text, #0f172a); border: 1px solid var(--border, #e2e8f0); border-bottom-left-radius: 4px; }
      .ts-traces { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
      .ts-trace { font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: rgba(37, 99, 235, 0.1); color: var(--primary, #2563eb); }
      .ts-metrics { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
      .ts-metric { flex: 1; min-width: 100px; padding: 7px 10px; border-radius: 10px; background: var(--bg, #f8fafc); border: 1px solid var(--border, #e2e8f0); }
      .ts-metric-k { font-size: 10.5px; color: var(--muted, #64748b); font-weight: 600; }
      .ts-metric-v { font-size: 13.5px; font-weight: 800; color: var(--primary, #2563eb); }
      .ts-downloads { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }
      .ts-dl-preview { max-width: 100%; max-height: 150px; object-fit: contain; border-radius: 8px; border: 1px solid var(--border, #e2e8f0); background: #fff; }
      .ts-dl-btn {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 10px 13px; border-radius: 10px; text-decoration: none;
        background: linear-gradient(135deg, #059669, #047857); color: #fff !important;
        font-size: 13px; font-weight: 700; box-shadow: 0 4px 12px rgba(5, 150, 105, 0.25);
      }
      .ts-dl-btn:hover { opacity: 0.94; text-decoration: none; }
      .ts-tools { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; }
      .ts-tool-btn {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 9px 11px; border-radius: 10px; border: 1px solid var(--border, #e2e8f0);
        background: var(--bg, #f8fafc); color: var(--text, #0f172a); text-decoration: none;
        font-size: 12.5px; font-weight: 700;
      }
      .ts-tool-btn:hover { border-color: #2563eb; background: rgba(37, 99, 235, 0.08); text-decoration: none; }
      .ts-tool-step { font-size: 10.5px; font-weight: 800; color: #2563eb; margin-right: 6px; }
      .ts-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
      button.ts-chip {
        width: auto !important; min-width: 0 !important; margin: 0 !important;
        display: inline-flex !important; align-items: center;
        font-size: 11.5px !important; font-weight: 600; line-height: 1.3 !important;
        padding: 6px 11px !important; border-radius: 999px !important;
        border: 1px solid var(--border, #e2e8f0) !important; background: var(--card, #ffffff) !important;
        color: var(--text, #0f172a) !important; cursor: pointer; font-family: inherit;
      }
      button.ts-chip:hover { border-color: #2563eb !important; color: #2563eb !important; }
      button.ts-chip.primary { background: rgba(37, 99, 235, 0.1) !important; border-color: rgba(37, 99, 235, 0.4) !important; color: #2563eb !important; }
      .ts-tray {
        display: none; flex-wrap: wrap; gap: 6px; padding: 8px 12px 2px;
        border-top: 1px solid var(--border, #e2e8f0); background: var(--card, #ffffff);
      }
      .ts-tray.has-files { display: flex; }
      .ts-fchip {
        display: inline-flex; align-items: center; gap: 6px; max-width: 190px;
        padding: 4px 8px; border-radius: 8px; font-size: 11.5px; font-weight: 600;
        background: rgba(37, 99, 235, 0.1); color: var(--primary, #2563eb);
      }
      .ts-fchip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      button.ts-fchip-x {
        width: 16px !important; height: 16px !important; min-width: 16px !important; padding: 0 !important; margin: 0 !important;
        border: none !important; background: transparent !important; color: inherit !important;
        font-size: 12px !important; line-height: 1 !important; cursor: pointer;
      }
      .ts-thinking { display: inline-flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 600; color: var(--muted, #64748b); }
      .ts-dots { display: inline-flex; gap: 3px; }
      .ts-dots span { width: 5px; height: 5px; border-radius: 50%; background: #2563eb; animation: tsDotPulse 1.1s infinite ease-in-out; }
      .ts-dots span:nth-child(2) { animation-delay: .18s; }
      .ts-dots span:nth-child(3) { animation-delay: .36s; }
      @keyframes tsDotPulse { 0%, 80%, 100% { opacity: 0.25; transform: scale(0.8); } 40% { opacity: 1; transform: scale(1.15); } }
      .ts-agent-foot {
        display: flex; align-items: center; gap: 8px; padding: 10px 12px;
        border-top: 1px solid var(--border, #e2e8f0); background: var(--card, #ffffff);
      }
      input.ts-agent-input {
        flex: 1 1 auto !important; width: auto !important; min-width: 0 !important; margin: 0 !important; height: 38px !important;
        border: 1px solid var(--border, #e2e8f0) !important; border-radius: 10px !important;
        padding: 0 12px !important; font-size: 13.5px !important; background: var(--bg, #f8fafc) !important;
        color: var(--text, #0f172a) !important; outline: none; font-family: inherit;
      }
      input.ts-agent-input:focus { border-color: #2563eb !important; }
      button.ts-agent-file, button.ts-agent-send {
        height: 38px !important; margin: 0 !important; flex-shrink: 0 !important;
        display: inline-flex !important; align-items: center; justify-content: center;
        border-radius: 10px !important; cursor: pointer; font-weight: 700; font-size: 13px !important; line-height: 1 !important;
      }
      button.ts-agent-file { width: 38px !important; min-width: 38px !important; padding: 0 !important; background: var(--bg, #f8fafc) !important; border: 1px solid var(--border, #e2e8f0) !important; color: var(--muted, #64748b) !important; }
      button.ts-agent-send { width: auto !important; min-width: 0 !important; padding: 0 14px !important; border: none !important; background: #2563eb !important; color: #fff !important; white-space: nowrap; }
      @media (max-width: 520px) {
        .ts-agent-panel { right: 10px; left: 10px; width: auto; bottom: 72px; height: min(540px, 74vh); }
        button.ts-agent-fab { right: 14px; bottom: max(14px, env(safe-area-inset-bottom, 14px)); height: 42px; padding: 0 14px !important; font-size: 13px !important; }
      }
    `;
    document.head.appendChild(style);
  }

  function mount() {
    if (!document.body || document.querySelector('.ts-agent-panel')) return;
    injectStyles();

    let fab = document.querySelector('.ts-agent-fab');
    const fabHtml = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.3L19 10.2l-5.1 1.9L12 17.4l-1.9-5.3L5 10.2l5.1-1.9L12 3z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/></svg><span>${IS_EN ? 'AI Assistant' : 'AI 도우미'}</span>`;
    if (!fab) {
      fab = document.createElement('button');
      fab.type = 'button';
      fab.className = 'ts-agent-fab';
      fab.setAttribute('aria-label', IS_EN ? 'Open TayStudio AI Assistant' : 'TayStudio AI 도우미 열기');
      fab.innerHTML = fabHtml;
      document.body.appendChild(fab);
    } else {
      fab.innerHTML = fabHtml;
      fab.style.opacity = '';
    }

    const panel = document.createElement('div');
    panel.className = 'ts-agent-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', IS_EN ? 'TayStudio AI Assistant' : 'TayStudio AI 도우미');
    panel.innerHTML = `
      <div class="ts-agent-head">
        <div class="ts-agent-head-l">
          <div class="ts-agent-badge">T</div>
          <div>
            <div class="ts-agent-title">${IS_EN ? 'TayStudio AI Assistant' : 'TayStudio AI 도우미'}</div>
            <div class="ts-agent-sub" id="tsAgentSub">${IS_EN ? '● Browser Local | Search &amp; Run' : '● 브라우저 로컬 · 도구 찾기 + 즉시 실행'}</div>
          </div>
        </div>
        <div class="ts-agent-head-r">
          <button type="button" class="ts-agent-help" id="tsAgentHelpBtn" aria-label="${IS_EN ? 'How to use AI Assistant' : 'AI 도우미 사용법 보기'}">? ${IS_EN ? 'Guide' : '사용법'}</button>
          <button type="button" class="ts-agent-close" aria-label="Close">✕</button>
        </div>
      </div>
      <div class="ts-agent-guide" id="tsAgentGuide">
        ${IS_EN ? `
        <div class="ts-guide-card">
          <h4>1. Find Any Tool (Even Without Knowing Its Name)</h4>
          <ul>
            <li><b>44 browser tools:</b> Describe what you want in plain English to get exact tools and ordered workflows (<code>STEP 1 → 2 → 3</code>).</li>
            <li><b>Instant math:</b> Type BMI/calories, compound interest, mortgage payment, or <code>count chars: ...</code> directly in chat.</li>
          </ul>
          <div class="ts-guide-tries">
            <button type="button" class="ts-guide-try" data-try-prompt="Pull the MP3 audio out of my MP4 video">Pull MP3 from video</button>
            <button type="button" class="ts-guide-try" data-try-prompt="I need a passport photo and want to remove white background from a logo">Passport photo + cutout</button>
            <button type="button" class="ts-guide-try" data-try-prompt="Unlock a PDF, split pages 2 to 5, and turn them into JPG images">Unlock → Split → JPG</button>
            <button type="button" class="ts-guide-try" data-try-prompt="Extract text from a receipt photo and count characters">Receipt OCR + char count</button>
          </div>
        </div>
        <div class="ts-guide-card">
          <h4>2. Direct File Actions Inside Chat (📎 or Drag &amp; Drop)</h4>
          <ul>
            <li><b>Images to PDF:</b> Drop 1+ photos and type <code>"turn into PDF"</code>.</li>
            <li><b>Merge PDFs:</b> Drop 2+ PDFs and type <code>"merge"</code>.</li>
            <li><b>Photo cleanup &amp; convert:</b> Type <code>"strip GPS and resize to 1200px WebP"</code> or <code>"grayscale"</code>.</li>
            <li><b>Stitch images:</b> Drop 2+ images and type <code>"stitch vertically"</code> or <code>"horizontally"</code>.</li>
            <li><b>Need fine-grained edits?</b> Every result links directly to the full dedicated page (e.g. page reorder, delete/rotate, quality slider, spacing).</li>
          </ul>
        </div>
        <div class="ts-guide-card">
          <h4>3. Privacy &amp; Chrome AI (Gemini Nano)</h4>
          <ul>
            <li><b>Zero uploads:</b> Every file and calculation stays inside your browser tab.</li>
            <li><b>On-device AI assist:</b> On supported Chrome, built-in Gemini Nano helps with open-ended questions (verified against real tools only). Works cleanly on Safari, Edge, Firefox, and mobile too.</li>
          </ul>
        </div>
        <div class="ts-guide-card warn">
          <h4>4. Not Supported Yet</h4>
          <ul>
            <li>Word/Excel/PPT conversion, automatic video subtitles (STT), AI image generation, and third-party video downloads are not supported.</li>
          </ul>
        </div>
        <div class="ts-guide-actions">
          <button type="button" class="ts-guide-back" id="tsGuideBackBtn">Back to Chat</button>
        </div>
        ` : `
        <div class="ts-guide-card">
          <h4>1. 원하는 도구 찾기 &amp; 즉시 계산 (눌러서 바로 실행)</h4>
          <ul>
            <li><b>도구 이름을 몰라도 OK:</b> 하고 싶은 작업을 말로 설명하면 77개 도구 중 딱 맞는 도구와 순서(<code>STEP 1 → 2 → 3</code>)를 찾아드립니다.</li>
            <li><b>채팅창 즉시 계산:</b> 연봉 실수령액, BMI·칼로리, 복리, 대출 월 상환액, <code>글자수: ...</code>를 바로 계산합니다.</li>
          </ul>
          <div class="ts-guide-tries">
            <button type="button" class="ts-guide-try" data-try-prompt="영상에서 소리만 MP3로 뽑는 도구 있어?">영상에서 MP3 추출 도구</button>
            <button type="button" class="ts-guide-try" data-try-prompt="아이폰 사진 윈도우에서 안 열리는데 JPG로 바꾸고 집주소 지워줘">아이폰 HEIC + 집주소 삭제</button>
            <button type="button" class="ts-guide-try" data-try-prompt="이력서 PDF 합치고 서명 넣은 다음 비밀번호 걸고 싶어">PDF 합치기 → 서명 → 암호</button>
            <button type="button" class="ts-guide-try" data-try-prompt="영수증 사진에서 글자만 복사해서 글자수 세고 싶어">사진 글자 추출(OCR) + 글자수</button>
            <button type="button" class="ts-guide-try" data-try-prompt="증명사진 만드는 도구 어디 있어?">증명사진 만들기 찾기</button>
          </div>
        </div>
        <div class="ts-guide-card">
          <h4>2. 채팅창에서 파일 바로 변환 (📎 또는 드래그)</h4>
          <ul>
            <li><b>이미지 → PDF:</b> 사진 1장 이상 올리고 <code>"PDF로 만들어줘"</code></li>
            <li><b>PDF 합치기:</b> PDF 2개 이상 올리고 <code>"하나로 합쳐줘"</code></li>
            <li><b>사진 정리·변환:</b> <code>"집주소 지우고 가로 1200px WebP로 줄여줘"</code>, <code>"흑백"</code></li>
            <li><b>이미지 이어붙이기:</b> 사진 2장 이상 올리고 <code>"세로로 이어붙여줘"</code> / <code>"가로로"</code></li>
            <li><b>세부 편집이 필요할 때:</b> 처리 완료 후 페이지 순서 변경·삭제·회전·여백·품질 조절용 <b>전용 도구 링크</b>로 바로 안내해 드려요.</li>
          </ul>
        </div>
        <div class="ts-guide-card">
          <h4>3. 프라이버시 &amp; Chrome AI (Gemini Nano)</h4>
          <ul>
            <li><b>서버 전송 0%:</b> 첨부한 파일과 입력값은 100% 내 브라우저 안에서만 처리됩니다.</li>
            <li><b>온디바이스 AI 보조:</b> 지원 Chrome에서는 내장 Gemini Nano가 자연어 대화와 상황 질문을 보조합니다(없는 URL 환각 차단). Safari·Edge·모바일에서도 로컬 엔진으로 동일하게 동작합니다.</li>
          </ul>
        </div>
        <div class="ts-guide-card warn">
          <h4>4. 아직 미지원 기능</h4>
          <ul>
            <li>HWP·Word·Excel 변환, 영상 자동 자막(STT), AI 이미지 생성, 외부 영상 다운로드는 지원하지 않으며 가능한 대체 도구만 정직하게 안내합니다.</li>
          </ul>
        </div>
        <div class="ts-guide-actions">
          <button type="button" class="ts-guide-back" id="tsGuideBackBtn">채팅으로 돌아가기</button>
        </div>
        `}
      </div>
      <div class="ts-agent-body" id="tsAgentBody"></div>
      <div class="ts-tray" id="tsFileTray"></div>
      <form class="ts-agent-foot" id="tsAgentForm">
        <input type="file" id="tsAgentFileInput" multiple hidden>
        <button type="button" class="ts-agent-file" id="tsAgentFileBtn" title="${IS_EN ? 'Attach images or PDFs' : '이미지·PDF 파일 첨부 (복수 선택 가능)'}" aria-label="${IS_EN ? 'Attach images or PDFs' : '이미지·PDF 파일 첨부'}"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg></button>
        <input type="text" class="ts-agent-input" id="tsAgentInput" autocomplete="off" placeholder="${IS_EN ? "Ask anything, find a tool, or drop files..." : "무엇이든 물어보거나 파일 올려서 'PDF로 만들어줘'..."}">
        <button type="submit" class="ts-agent-send">${IS_EN ? 'Send' : '전송'}</button>
      </form>
    `;

    document.body.appendChild(panel);

    const body = panel.querySelector('#tsAgentBody');
    const tray = panel.querySelector('#tsFileTray');
    const subEl = panel.querySelector('#tsAgentSub');
    const helpBtn = panel.querySelector('#tsAgentHelpBtn');
    const guideBackBtn = panel.querySelector('#tsGuideBackBtn');
    const form = panel.querySelector('#tsAgentForm');
    const input = panel.querySelector('#tsAgentInput');
    const fileBtn = panel.querySelector('#tsAgentFileBtn');
    const fileInput = panel.querySelector('#tsAgentFileInput');

    function setGuide(on) {
      const next = typeof on === 'boolean' ? on : !panel.classList.contains('show-guide');
      panel.classList.toggle('show-guide', next);
      if (helpBtn) {
        helpBtn.classList.toggle('active', next);
        helpBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
      }
      if (!next) setTimeout(() => input.focus(), 40);
    }

    let attachedFiles = [];
    let aiChecked = false;
    function refreshAiBadge() {
      if (aiChecked) return;
      aiChecked = true;
      detectChromeAi().then((ok) => {
        if (ok && subEl) {
          subEl.textContent = IS_EN
            ? '● Local + Chrome AI (Gemini Nano)'
            : '● 로컬 + Chrome AI (Gemini Nano)';
        }
      });
    }

    function renderTray() {
      tray.innerHTML = '';
      tray.classList.toggle('has-files', attachedFiles.length > 0);
      attachedFiles.forEach((f, idx) => {
        const chip = document.createElement('div');
        chip.className = 'ts-fchip';
        chip.innerHTML = `<span title="${esc(f.name)}">📄 ${esc(f.name)}</span><button type="button" class="ts-fchip-x" aria-label="Remove">×</button>`;
        chip.querySelector('.ts-fchip-x').addEventListener('click', () => {
          attachedFiles.splice(idx, 1);
          renderTray();
        });
        tray.appendChild(chip);
      });
    }

    function appendUser(text) {
      const wrap = document.createElement('div');
      wrap.className = 'ts-msg user';
      wrap.innerHTML = `<div class="ts-bubble">${esc(text)}</div>`;
      body.appendChild(wrap);
      body.scrollTop = body.scrollHeight;
    }

    function appendThinking(msg) {
      const wrap = document.createElement('div');
      wrap.className = 'ts-msg bot ts-msg-thinking';
      wrap.innerHTML = `<div class="ts-bubble"><div class="ts-thinking"><span class="ts-dots"><span></span><span></span><span></span></span><span class="ts-think-label">${esc(msg)}</span></div></div>`;
      body.appendChild(wrap);
      body.scrollTop = body.scrollHeight;
      return {
        update(m) {
          const el = wrap.querySelector('.ts-think-label');
          if (el) el.textContent = m;
          body.scrollTop = body.scrollHeight;
        },
        remove() { wrap.remove(); },
      };
    }

    function appendBot(res, extraChips = []) {
      const wrap = document.createElement('div');
      wrap.className = 'ts-msg bot';
      const tracesHtml = (res.trace || []).length
        ? `<div class="ts-traces">${res.trace.map((t) => `<span class="ts-trace">${esc(t)}</span>`).join('')}</div>`
        : '';
      const metricsHtml = (res.metrics || []).length
        ? `<div class="ts-metrics">${res.metrics.map((m) => `<div class="ts-metric"><div class="ts-metric-k">${esc(m.k)}</div><div class="ts-metric-v">${esc(m.v)}</div></div>`).join('')}</div>`
        : '';
      const downloadsHtml = (res.downloads || []).length
        ? `<div class="ts-downloads">${res.downloads.map((d) =>
            `${d.preview ? `<img class="ts-dl-preview" src="${esc(d.preview)}" alt="${esc(d.name)}">` : ''}` +
            `<a class="ts-dl-btn" href="${esc(d.url)}" download="${esc(d.name)}"><span>⬇ ${esc(d.name)}</span><span>${esc(d.size)}</span></a>`
          ).join('')}</div>`
        : '';
      const toolsHtml = (res.tools || []).length
        ? `<div class="ts-tools">${res.tools.map((t, i) => `<a class="ts-tool-btn" href="${esc(t.path)}"><span>${res.numbered ? `<span class="ts-tool-step">STEP ${i + 1}</span>` : ''}${esc(t.title)}</span><span>→</span></a>`).join('')}</div>`
        : '';

      const allChips = [...(res.chips || []), ...extraChips];
      const attachChip = res.promptAttach
        ? `<button type="button" class="ts-chip primary" data-attach-trigger>📎 ${IS_EN ? 'Select Images / PDFs' : '이미지 · PDF 파일 선택'}</button>`
        : '';
      const guideChip = res.showGuideChip
        ? `<button type="button" class="ts-chip" data-guide-trigger>? ${IS_EN ? 'What can you do?' : '어디까지 되나요?'}</button>`
        : '';
      const chipsHtml = (allChips.length || attachChip || guideChip)
        ? `<div class="ts-chips">${attachChip}${guideChip}${allChips.map((c) => `<button type="button" class="ts-chip">${esc(c)}</button>`).join('')}</div>`
        : '';

      wrap.innerHTML = `<div class="ts-bubble">${tracesHtml}<div class="ts-bot-text"></div>${metricsHtml}${downloadsHtml}${toolsHtml}</div>${chipsHtml}`;
      body.appendChild(wrap);
      wrap.querySelector('.ts-bot-text').textContent = res.text || '';
      body.scrollTop = body.scrollHeight;

      wrap.querySelectorAll('.ts-chip:not([data-attach-trigger]):not([data-guide-trigger])').forEach((btn) => {
        btn.addEventListener('click', () => handleSubmit(btn.textContent));
      });
      const trig = wrap.querySelector('[data-attach-trigger]');
      if (trig) trig.addEventListener('click', () => fileInput.click());
      const gTrig = wrap.querySelector('[data-guide-trigger]');
      if (gTrig) gTrig.addEventListener('click', () => setGuide(true));
    }

    let greeted = false;
    function toggle(open, showGuide = false) {
      const next = typeof open === 'boolean' ? open : !panel.classList.contains('open');
      panel.classList.toggle('open', next);
      if (next) {
        const wnPop = document.getElementById('whatsnewPopover');
        if (wnPop) wnPop.classList.remove('open');
        refreshAiBadge();
        if (!greeted) {
          greeted = true;
          appendBot({
            text: IS_EN
              ? 'Hi! I am TayStudio AI Assistant. Ask me to find any free tool, run quick calculations, or drop images/PDFs with 📎 to convert and merge right here.'
              : '안녕하세요! TayStudio AI 도우미입니다. 필요한 무료 도구를 빠르게 찾아드리고, 연봉·BMI·대출은 바로 계산하며, 이미지·PDF를 📎로 올리시면 여기서 직접 변환·병합해 드려요.',
            promptAttach: true,
          }, IS_EN
            ? [
                'Find a tool to merge & sign a PDF',
                'Strip GPS from photo & convert to JPG',
                'Tool to pull MP3 audio from a video',
                "I'm 170cm and 64kg, calculate my BMI",
                'Compound $500/mo at 7% for 10 years',
              ]
            : [
                '이력서 PDF 합치고 서명할 도구 찾아줘',
                '아이폰 사진 JPG 바꾸고 집주소 지워줘',
                '영상에서 소리만 MP3 뽑는 도구 있어?',
                '내 몸무게 64kg에 키 170이야 BMI 구해줘',
                '연봉 6500만원 실수령액 얼마야?',
              ]);
        }
        setGuide(Boolean(showGuide));
        warmPdfLib();
        if (!showGuide) setTimeout(() => input.focus(), 60);
      }
    }

    window.TayStudioAgent = {
      open: (showGuide = false) => toggle(true, showGuide),
      close: () => toggle(false),
    };
    if (window.__tsPendingAgentOpen) {
      const pending = window.__tsPendingAgentOpen;
      window.__tsPendingAgentOpen = null;
      toggle(true, Boolean(pending.showGuide));
    }
    document.addEventListener('click', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href="#ai-agent"]') : null;
      if (a) { e.preventDefault(); toggle(true, false); }
    });

    async function handleFilesAdded(fileList) {
      const added = Array.from(fileList || []).filter((f) => f && f.size > 0);
      if (!added.length) return;
      warmPdfLib();
      attachedFiles = [...attachedFiles, ...added].slice(0, 20);
      renderTray();
      const names = added.map((f) => f.name).join(', ');
      appendUser(`📎 ${names}`);
      const thinking = appendThinking(IS_EN ? 'Inspecting file(s) locally...' : '파일 로컬 분석 중...');
      try {
        const res = await inspectNewFiles(attachedFiles);
        thinking.remove();
        appendBot(res);
      } catch (_) {
        thinking.remove();
        appendBot({ text: IS_EN ? 'Could not inspect the file.' : '파일 분석 중 오류가 발생했어요.' });
      }
    }

    async function handleSubmit(raw) {
      const q = (raw || '').trim();
      if (!q) return;
      input.value = '';
      appendUser(q);
      const thinking = appendThinking(attachedFiles.length ? (IS_EN ? 'Processing locally...' : '브라우저에서 바로 처리 중...') : (IS_EN ? 'Searching tools...' : '확인 중...'));
      try {
        const res = await answerQuery(q, attachedFiles, (m) => thinking.update(m));
        thinking.remove();
        appendBot(res);
      } catch (err) {
        thinking.remove();
        appendBot({ text: IS_EN ? `Local processing failed: ${err && err.message ? err.message : 'unknown error'}` : `로컬 처리 중 오류가 발생했어요. (${err && err.message ? err.message : '파일 형식 확인'})` });
      }
    }

    fab.addEventListener('click', () => toggle());
    if (helpBtn) helpBtn.addEventListener('click', () => setGuide());
    if (guideBackBtn) guideBackBtn.addEventListener('click', () => setGuide(false));
    panel.querySelectorAll('[data-try-prompt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prompt = btn.getAttribute('data-try-prompt');
        setGuide(false);
        if (prompt) handleSubmit(prompt);
      });
    });
    panel.querySelector('.ts-agent-close').addEventListener('click', () => toggle(false));
    form.addEventListener('submit', (e) => { e.preventDefault(); handleSubmit(input.value); });
    fileBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
      handleFilesAdded(e.target.files);
      fileInput.value = '';
    });
    ['dragenter', 'dragover'].forEach((ev) => panel.addEventListener(ev, (e) => { e.preventDefault(); panel.classList.add('drag-over'); }));
    ['dragleave', 'drop'].forEach((ev) => panel.addEventListener(ev, (e) => { e.preventDefault(); panel.classList.remove('drag-over'); }));
    panel.addEventListener('drop', (e) => handleFilesAdded(e.dataTransfer?.files));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  scheduleIdleWarmup();
})();
