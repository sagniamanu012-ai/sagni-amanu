export interface PrintFallbackPayload {
  title: string;
  htmlBody: string;
  wordHtmlBody: string;
  excelHtmlBody: string;
}

/**
 * Prepares standalone HTML (for PDF / browser print), Microsoft Word (.doc) HTML,
 * and Microsoft Excel (.xls) HTML for the given section element, then opens the format choice modal.
 */
export function triggerSectionPrint(
  sectionElement: HTMLElement | null,
  documentTitle: string,
  onOpenPrintChoice: (payload: PrintFallbackPayload) => void
) {
  const htmlBody = buildStandalonePrintableHtml(sectionElement, documentTitle);
  const wordHtmlBody = buildWordDocumentHtml(sectionElement, documentTitle);
  const excelHtmlBody = buildExcelDocumentHtml(sectionElement, documentTitle);
  onOpenPrintChoice({
    title: documentTitle,
    htmlBody,
    wordHtmlBody,
    excelHtmlBody,
  });
}

function collectSameOriginCss(): string {
  const chunks: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      if (sheet.href && !sheet.href.startsWith(window.location.origin)) {
        continue;
      }
      const rules = sheet.cssRules;
      if (rules && rules.length > 0) {
        chunks.push(Array.from(rules).map((r) => r.cssText).join('\n'));
      }
    } catch {
      // Ignore cross-origin or inaccessible stylesheets
    }
  }
  return chunks.join('\n');
}

function syncFormValuesToClone(source: HTMLElement, clone: HTMLElement) {
  const origControls = source.querySelectorAll('input, textarea, select');
  const cloneControls = clone.querySelectorAll('input, textarea, select');
  origControls.forEach((orig, idx) => {
    const cl = cloneControls[idx];
    if (!cl) return;
    if (orig instanceof HTMLInputElement) {
      if (orig.type === 'checkbox' || orig.type === 'radio') {
        if (orig.checked) cl.setAttribute('checked', 'checked');
        else cl.removeAttribute('checked');
      } else {
        cl.setAttribute('value', orig.value);
      }
    } else if (orig instanceof HTMLTextAreaElement) {
      cl.textContent = orig.value;
    } else if (orig instanceof HTMLSelectElement) {
      Array.from(cl.querySelectorAll('option')).forEach((opt, oIdx) => {
        const origOpt = orig.options[oIdx];
        if (origOpt?.selected) opt.setAttribute('selected', 'selected');
        else opt.removeAttribute('selected');
      });
    }
  });
}

function revealPrintVisibilityClasses(clone: HTMLElement) {
  clone.classList.remove('crrsa-print-target');
  clone.querySelectorAll('.no-print, .print\\:hidden').forEach((el) => el.remove());

  const isIndividualCard = clone.classList.contains('crrsa-individual-card');
  if (isIndividualCard) {
    clone.querySelectorAll('.crrsa-card-print-only-flex').forEach((el) => {
      el.classList.remove('hidden');
      el.classList.add('flex');
    });
    clone.querySelectorAll('.crrsa-card-print-only-grid').forEach((el) => {
      el.classList.remove('hidden');
      el.classList.add('grid');
    });
  } else {
    clone
      .querySelectorAll('.crrsa-card-print-only-flex, .crrsa-card-print-only-grid')
      .forEach((el) => el.remove());
  }

  clone.querySelectorAll('.hidden.print\\:flex').forEach((el) => {
    el.classList.remove('hidden');
    el.classList.add('flex');
  });
  clone.querySelectorAll('.hidden.print\\:grid').forEach((el) => {
    el.classList.remove('hidden');
    el.classList.add('grid');
  });
  clone.querySelectorAll('.hidden.print\\:inline').forEach((el) => {
    el.classList.remove('hidden');
    el.classList.add('inline');
  });
  clone.querySelectorAll('.hidden.print\\:block').forEach((el) => {
    el.classList.remove('hidden');
    el.classList.add('block');
  });
}

export function buildStandalonePrintableHtml(
  sectionElement: HTMLElement | null,
  documentTitle: string
): string {
  const clone = sectionElement ? (sectionElement.cloneNode(true) as HTMLElement) : null;
  if (sectionElement && clone) {
    syncFormValuesToClone(sectionElement, clone);
    revealPrintVisibilityClasses(clone);
  }

  const inlineCss = collectSameOriginCss();
  const externalLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
    .filter((node) => {
      const href = node.getAttribute('href') ?? '';
      return href.startsWith('http://') || href.startsWith('https://');
    })
    .map((node) => node.outerHTML)
    .join('\n');

  const fallbackHeadStyles = inlineCss
    ? `${externalLinks}\n<style id="crrsa-inline-styles">${inlineCss}</style>`
    : Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
        .map((node) => node.outerHTML)
        .join('\n');

  const bodyContent = clone ? clone.outerHTML : '<p>የሚታተም መረጃ አልተገኘም።</p>';

  return `<!doctype html>
<html lang="am">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(documentTitle)}</title>
  ${fallbackHeadStyles}
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    body { background: #ffffff !important; color: #0f172a !important; padding: 16px; }
    .overflow-x-auto, .overflow-hidden, .print-full { overflow: visible !important; max-width: none !important; }
    .no-print { display: none !important; }
    body.in-modal-preview .print-toolbar { display: none !important; }
    @media print {
      body { padding: 0 !important; }
      .print-toolbar { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="print-toolbar" style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 16px;margin-bottom:16px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;">
    <span style="font-size:13px;font-weight:600;color:#0E3A53;">${escapeHtml(documentTitle)}</span>
    <button type="button" onclick="window.print()" style="background:#0E3A53;color:#fff;border:none;padding:8px 16px;border-radius:6px;font-size:13px;font-weight:600;cursor:pointer;">
      አትም / Print (PDF)
    </button>
  </div>
  ${bodyContent}
  <script>
    (function () {
      var isEmbeddedPreview = false;
      try {
        isEmbeddedPreview = Boolean(window.frameElement);
      } catch (e) {
        isEmbeddedPreview = true;
      }
      if (isEmbeddedPreview) {
        document.body.classList.add('in-modal-preview');
      } else {
        window.addEventListener('load', function () {
          setTimeout(function () { window.print(); }, 250);
        });
      }
    })();
  </script>
</body>
</html>`;
}

function tryImageToDataUrl(origImg: HTMLImageElement): string | null {
  try {
    if (!origImg.complete || origImg.naturalWidth === 0) return null;
    const canvas = document.createElement('canvas');
    canvas.width = origImg.naturalWidth;
    canvas.height = origImg.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(origImg, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function replaceControlsWithTextForWord(source: HTMLElement, clone: HTMLElement) {
  const origControls = Array.from(source.querySelectorAll('input, textarea, select'));
  const cloneControls = Array.from(clone.querySelectorAll('input, textarea, select'));

  origControls.forEach((orig, idx) => {
    const cl = cloneControls[idx];
    if (!cl || !cl.parentNode) return;
    const span = document.createElement('span');

    if (orig instanceof HTMLInputElement) {
      if (orig.type === 'checkbox' || orig.type === 'radio') {
        span.textContent = orig.checked ? '☑' : '☐';
        span.setAttribute('style', 'font-weight:bold;');
      } else {
        span.textContent = orig.value.trim() ? orig.value : '—';
        span.setAttribute('style', 'font-weight:600;');
      }
    } else if (orig instanceof HTMLTextAreaElement) {
      span.textContent = orig.value.trim() ? orig.value : '—';
    } else if (orig instanceof HTMLSelectElement) {
      const selected = orig.options[orig.selectedIndex];
      span.textContent = selected?.text ?? orig.value ?? '';
      span.setAttribute('style', 'font-weight:600;');
    }

    cl.parentNode.replaceChild(span, cl);
  });
}

function applyWordInlineStyles(clone: HTMLElement) {
  // Strip decorative SVGs that Microsoft Word cannot render cleanly
  clone.querySelectorAll('svg').forEach((svg) => svg.remove());

  // Make empty signature border lines visible in Word
  clone.querySelectorAll('div').forEach((div) => {
    const cls = div.getAttribute('class') ?? '';
    if (cls.includes('border-b') && !div.textContent?.trim() && div.children.length === 0) {
      div.innerHTML = '&nbsp;';
      div.setAttribute(
        'style',
        'margin-top:16pt;border-bottom:1pt solid #475569;width:85%;height:12pt;'
      );
    }
  });

  // Convert 2-4 column CSS grids (e.g. PrintSignatureFooter) into Word layout tables
  const gridCandidates = Array.from(clone.querySelectorAll('div')).filter((div) => {
    const cls = div.getAttribute('class') ?? '';
    return (
      (cls.includes('print:grid-cols-3') ||
        cls.includes('sm:grid-cols-3') ||
        cls.includes('grid-cols-3')) &&
      div.children.length >= 2 &&
      div.children.length <= 4
    );
  });

  gridCandidates.forEach((gridDiv) => {
    const cls = gridDiv.getAttribute('class') ?? '';
    const isSigFooter = cls.includes('border-t');
    const tbl = document.createElement('table');
    tbl.className = 'crrsa-word-layout-table';
    tbl.setAttribute(
      'style',
      isSigFooter
        ? 'width:100%;border-collapse:collapse;margin-top:14pt;border-top:1.5pt solid #334155;background-color:#ffffff;'
        : 'width:100%;border-collapse:collapse;margin-top:8pt;margin-bottom:8pt;'
    );
    const tr = document.createElement('tr');
    const colWidth = `${Math.floor(100 / gridDiv.children.length)}%`;
    Array.from(gridDiv.children).forEach((child) => {
      const td = document.createElement('td');
      td.setAttribute(
        'style',
        `width:${colWidth};vertical-align:top;padding:8pt 10pt;border:none;`
      );
      td.appendChild(child.cloneNode(true));
      tr.appendChild(td);
    });
    tbl.appendChild(tr);
    gridDiv.parentNode?.replaceChild(tbl, gridDiv);
  });

  // Convert flex banners that pair a logo image + text column into a clean 2-cell Word table
  const flexBanners = Array.from(clone.querySelectorAll('div')).filter((div) => {
    const cls = div.getAttribute('class') ?? '';
    return (
      cls.includes('flex') &&
      !cls.includes('inline-flex') &&
      div.querySelector('img') !== null &&
      div.children.length >= 2 &&
      div.children.length <= 3 &&
      div.querySelector('table') === null
    );
  });

  flexBanners.forEach((banner) => {
    const cls = banner.getAttribute('class') ?? '';
    const isDark = cls.includes('bg-[#0E3A53]');
    const tbl = document.createElement('table');
    tbl.className = 'crrsa-word-layout-table';
    tbl.setAttribute(
      'style',
      isDark
        ? 'width:100%;border-collapse:collapse;background-color:#0E3A53;color:#ffffff;margin-bottom:10pt;'
        : 'width:100%;border-collapse:collapse;border-bottom:1.5pt solid #0E3A53;margin-bottom:10pt;padding-bottom:6pt;'
    );
    const tr = document.createElement('tr');
    Array.from(banner.children).forEach((child, idx) => {
      const td = document.createElement('td');
      const hasImg = child.tagName === 'IMG' || child.querySelector('img') !== null;
      const isRightBlock = idx === banner.children.length - 1 && banner.children.length === 3;
      td.setAttribute(
        'style',
        `border:none;vertical-align:middle;padding:6pt 8pt;${
          hasImg ? 'width:52pt;' : isRightBlock ? 'text-align:right;width:160pt;' : ''
        }${isDark ? 'background-color:#0E3A53;color:#ffffff;' : ''}`
      );
      td.appendChild(child.cloneNode(true));
      tr.appendChild(td);
    });
    tbl.appendChild(tr);
    banner.parentNode?.replaceChild(tbl, banner);
  });

  // Style data tables explicitly for Word
  clone.querySelectorAll('table').forEach((table) => {
    if (table.classList.contains('crrsa-word-layout-table')) return;
    table.classList.add('crrsa-word-table');
    table.setAttribute(
      'style',
      'width:100%;border-collapse:collapse;margin-top:6pt;margin-bottom:10pt;font-size:8.5pt;'
    );

    const theadRows = Array.from(table.querySelectorAll('thead tr'));
    theadRows.forEach((tr) => {
      const trCls = tr.getAttribute('class') ?? '';
      const isDarkHeader = trCls.includes('bg-[#0E3A53]') || trCls.includes('bg-slate-800');
      const isSubHeader = trCls.includes('bg-slate-100') || trCls.includes('bg-slate-50');
      Array.from(tr.children).forEach((cell) => {
        const cCls = cell.getAttribute('class') ?? '';
        const bg =
          isDarkHeader || cCls.includes('bg-[#0E3A53]')
            ? '#0E3A53'
            : cCls.includes('bg-slate-800')
              ? '#1e293b'
              : isSubHeader || cCls.includes('bg-slate-100')
                ? '#f1f5f9'
                : '#0E3A53';
        const fg =
          bg === '#0E3A53' || bg === '#1e293b' || cCls.includes('text-white')
            ? '#ffffff'
            : '#0f172a';
        const align = cCls.includes('text-center')
          ? 'center'
          : cCls.includes('text-right')
            ? 'right'
            : 'left';
        cell.setAttribute(
          'style',
          `border:1pt solid #334155;padding:4pt 5pt;font-weight:bold;font-size:8.5pt;background-color:${bg};color:${fg};text-align:${align};vertical-align:middle;`
        );
      });
    });

    table.querySelectorAll('tbody tr, tfoot tr').forEach((tr) => {
      const isFooter = tr.parentElement?.tagName.toLowerCase() === 'tfoot';
      const trCls = tr.getAttribute('class') ?? '';
      const rowBg = isFooter
        ? '#f1f5f9'
        : trCls.includes('bg-slate-100')
          ? '#f1f5f9'
          : trCls.includes('bg-slate-50')
            ? '#f8fafc'
            : trCls.includes('bg-sky-50')
              ? '#f0f9ff'
              : '';
      Array.from(tr.children).forEach((cell) => {
        const cCls = cell.getAttribute('class') ?? '';
        const bg = cCls.includes('bg-emerald-50')
          ? '#ecfdf5'
          : cCls.includes('bg-amber-50')
            ? '#fffbeb'
            : cCls.includes('bg-rose-50')
              ? '#fff1f2'
              : cCls.includes('bg-sky-50')
                ? '#f0f9ff'
                : cCls.includes('bg-slate-100')
                  ? '#f1f5f9'
                  : cCls.includes('bg-slate-50')
                    ? '#f8fafc'
                    : rowBg;
        const align = cCls.includes('text-center')
          ? 'center'
          : cCls.includes('text-right')
            ? 'right'
            : 'left';
        const weight =
          isFooter || cCls.includes('font-bold') || cCls.includes('font-semibold')
            ? 'bold'
            : 'normal';
        cell.setAttribute(
          'style',
          `border:1pt solid #334155;padding:3.5pt 5pt;font-size:8.5pt;font-weight:${weight};text-align:${align};vertical-align:middle;${
            bg ? `background-color:${bg};` : ''
          }`
        );
      });
    });
  });

  // Apply clean spacing/colors on section headers outside tables
  clone.querySelectorAll('h2, h3, h4').forEach((heading) => {
    const cls = heading.getAttribute('class') ?? '';
    const isWhite = cls.includes('text-white');
    const size = heading.tagName === 'H2' ? '13pt' : heading.tagName === 'H3' ? '11pt' : '10pt';
    heading.setAttribute(
      'style',
      `margin:2pt 0 4pt 0;font-size:${size};font-weight:bold;color:${isWhite ? '#ffffff' : '#0E3A53'};`
    );
  });
}

export function buildWordDocumentHtml(
  sectionElement: HTMLElement | null,
  documentTitle: string
): string {
  const clone = sectionElement ? (sectionElement.cloneNode(true) as HTMLElement) : null;
  if (sectionElement && clone) {
    // Convert images to embedded base64 data URIs before mutating DOM
    const origImgs = Array.from(sectionElement.querySelectorAll('img'));
    const cloneImgs = Array.from(clone.querySelectorAll('img'));
    origImgs.forEach((origImg, idx) => {
      const clImg = cloneImgs[idx];
      if (!clImg) return;
      const dataUrl = tryImageToDataUrl(origImg);
      clImg.setAttribute('src', dataUrl ?? origImg.src);
      clImg.setAttribute('width', '44');
      clImg.setAttribute('height', '44');
      clImg.setAttribute('style', 'width:44px;height:44px;object-fit:cover;');
    });

    replaceControlsWithTextForWord(sectionElement, clone);
    revealPrintVisibilityClasses(clone);
    applyWordInlineStyles(clone);
  }

  const bodyContent = clone ? clone.innerHTML : '<p>የሚወርድ መረጃ አልተገኘም።</p>';

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:w="urn:schemas-microsoft-com:office:word"
  xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
  <title>${escapeHtml(documentTitle)}</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>100</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>
    @page WordSection1 {
      size: 841.9pt 595.3pt;
      mso-page-orientation: landscape;
      margin: 1.1cm 1.1cm 1.1cm 1.1cm;
    }
    div.WordSection1 {
      page: WordSection1;
    }
    body {
      font-family: "Noto Sans Ethiopic", "Nyala", "Ebrima", "Abyssinica SIL", Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 9.5pt;
      line-height: 1.35;
    }
    p {
      margin: 2pt 0 4pt 0;
    }
    table.crrsa-word-table {
      border-collapse: collapse;
      width: 100%;
    }
    table.crrsa-word-table th,
    table.crrsa-word-table td {
      border: 1pt solid #334155;
      padding: 4pt 5pt;
    }
    table.crrsa-word-layout-table,
    table.crrsa-word-layout-table td {
      border: none;
    }
  </style>
</head>
<body>
  <div class="WordSection1">
    ${bodyContent}
  </div>
</body>
</html>`;
}

export function buildExcelDocumentHtml(
  sectionElement: HTMLElement | null,
  documentTitle: string
): string {
  const clone = sectionElement ? (sectionElement.cloneNode(true) as HTMLElement) : null;
  if (sectionElement && clone) {
    replaceControlsWithTextForWord(sectionElement, clone);
    revealPrintVisibilityClasses(clone);
    // Remove images so Excel does not float shapes over worksheet cells
    clone.querySelectorAll('img').forEach((img) => img.remove());
    applyWordInlineStyles(clone);

    // Protect ratio / date strings (e.g., "12/15", "01-05-2019") from Excel auto-date parsing
    clone.querySelectorAll('table.crrsa-word-table td, table.crrsa-word-table th').forEach((cell) => {
      const txt = cell.textContent?.trim() ?? '';
      if (txt.includes('/') || /^\d{1,4}-\d{1,2}/.test(txt)) {
        const existing = cell.getAttribute('style') ?? '';
        cell.setAttribute('style', `${existing};mso-number-format:"\\@";`);
      }
    });
  }

  const sheetName =
    documentTitle
      .replace(/[\\/?*[\]:]/g, ' ')
      .trim()
      .slice(0, 31) || 'CRRSA_Report';
  const bodyContent = clone ? clone.innerHTML : '<p>የሚወርድ መረጃ አልተገኘም።</p>';

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
  <title>${escapeHtml(documentTitle)}</title>
  <!--[if gte mso 9]>
  <xml>
    <x:ExcelWorkbook>
      <x:ExcelWorksheets>
        <x:ExcelWorksheet>
          <x:Name>${escapeHtml(sheetName)}</x:Name>
          <x:WorksheetOptions>
            <x:DisplayGridlines/>
            <x:PageSetup>
              <x:Layout x:Orientation="Landscape"/>
              <x:PageMargins x:Bottom="0.4" x:Left="0.35" x:Right="0.35" x:Top="0.4"/>
            </x:PageSetup>
            <x:FitToPage/>
            <x:Print>
              <x:FitWidth>1</x:FitWidth>
              <x:FitHeight>0</x:FitHeight>
              <x:ValidPrinterInfo/>
            </x:Print>
          </x:WorksheetOptions>
        </x:ExcelWorksheet>
      </x:ExcelWorksheets>
    </x:ExcelWorkbook>
  </xml>
  <![endif]-->
  <style>
    body {
      font-family: "Noto Sans Ethiopic", "Nyala", "Ebrima", "Abyssinica SIL", Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 10pt;
    }
    table.crrsa-word-table {
      border-collapse: collapse;
    }
    table.crrsa-word-table th,
    table.crrsa-word-table td {
      border: 0.5pt solid #334155;
      padding: 4pt 6pt;
    }
    table.crrsa-word-layout-table td {
      border: none;
    }
  </style>
</head>
<body>
  ${bodyContent}
</body>
</html>`;
}

export function downloadPrintableHtmlFile(payload: PrintFallbackPayload) {
  const blob = new Blob([payload.htmlBody], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = payload.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60);
  a.href = url;
  a.download = `${safeName || 'CRRSA_Print'}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadWordDocumentFile(payload: PrintFallbackPayload) {
  const blob = new Blob(['\uFEFF', payload.wordHtmlBody], {
    type: 'application/msword;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = payload.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60);
  a.href = url;
  a.download = `${safeName || 'CRRSA_Document'}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadExcelDocumentFile(payload: PrintFallbackPayload) {
  const blob = new Blob(['\uFEFF', payload.excelHtmlBody], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = payload.title.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60);
  a.href = url;
  a.download = `${safeName || 'CRRSA_Spreadsheet'}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
