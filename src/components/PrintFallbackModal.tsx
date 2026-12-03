import { CheckCircle2, ExternalLink, FileSpreadsheet, FileText, Printer, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  PrintFallbackPayload,
  downloadExcelDocumentFile,
  downloadPrintableHtmlFile,
  downloadWordDocumentFile,
} from '../utils/printHelper';

interface PrintFallbackModalProps {
  payload: PrintFallbackPayload | null;
  onClose: () => void;
}

export function PrintFallbackModal({ payload, onClose }: PrintFallbackModalProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<
    'printing_pdf' | 'pdf_fallback_downloaded' | 'word_downloaded' | 'excel_downloaded' | null
  >(null);

  useEffect(() => {
    setExportStatus(null);
    if (!payload) {
      setBlobUrl(null);
      return;
    }
    const blob = new Blob([payload.htmlBody], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [payload]);

  if (!payload) return null;

  const handlePrintPdfClick = () => {
    const iframeWin = iframeRef.current?.contentWindow;
    let didOpenPrint = false;
    const markPrinted = () => {
      didOpenPrint = true;
    };

    window.addEventListener('beforeprint', markPrinted, { once: true });
    iframeWin?.addEventListener('beforeprint', markPrinted, { once: true });

    try {
      if (iframeWin) {
        iframeWin.focus();
        iframeWin.print();
      } else {
        window.print();
      }
    } catch {
      didOpenPrint = false;
    }

    window.setTimeout(() => {
      window.removeEventListener('beforeprint', markPrinted);
      iframeWin?.removeEventListener('beforeprint', markPrinted);
      if (didOpenPrint) {
        setExportStatus('printing_pdf');
      } else {
        downloadPrintableHtmlFile(payload);
        setExportStatus('pdf_fallback_downloaded');
      }
    }, 350);
  };

  const handleDownloadWordClick = () => {
    downloadWordDocumentFile(payload);
    setExportStatus('word_downloaded');
  };

  const handleDownloadExcelClick = () => {
    downloadExcelDocumentFile(payload);
    setExportStatus('excel_downloaded');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-fallback-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header & Format Selector */}
        <div className="bg-[#0E3A53] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 id="print-fallback-title" className="text-sm sm:text-base font-bold text-white truncate">
              {payload.title}
            </h3>
            <p className="text-xs text-sky-100/85 mt-0.5">
              ለማተም ወይም ለማውረድ የሚፈልጉትን ቅርጸት ይምረጡ — በPDF፣ በWord (.doc) ወይም በExcel (.xls)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-sky-100 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            aria-label="ዝጋ"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Format Choice Action Strip */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handlePrintPdfClick}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors whitespace-nowrap shadow-xs"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>በPDF አትም / Save as PDF</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadWordClick}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border-2 border-[#0E3A53] bg-white text-[#0E3A53] text-xs font-semibold hover:bg-sky-50 transition-colors whitespace-nowrap shadow-xs"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>በWord አውርድ (.doc)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadExcelClick}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border-2 border-emerald-700 bg-white text-emerald-800 text-xs font-semibold hover:bg-emerald-50 transition-colors whitespace-nowrap shadow-xs"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>በExcel አውርድ (.xls)</span>
            </button>
          </div>

          {blobUrl && (
            <a
              href={blobUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#0E3A53]" />
              <span>በአዲስ መስኮት ክፈት (PDF)</span>
            </a>
          )}
        </div>

        {exportStatus === 'word_downloaded' && (
          <div
            role="status"
            className="mx-5 mt-3 px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              ሰነዱ በMicrosoft Word (.doc) ቅርጸት በተሳካ ሁኔታ ወርዷል። በWord መክፈት፣ ማረም እና ማተም ይችላሉ።
            </span>
          </div>
        )}

        {exportStatus === 'excel_downloaded' && (
          <div
            role="status"
            className="mx-5 mt-3 px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              ሰነዱ በMicrosoft Excel (.xls) ቅርጸት በተሳካ ሁኔታ ወርዷል። በExcel መክፈት፣ ማረም እና በቀጥታ Print ማድረግ ይችላሉ።
            </span>
          </div>
        )}

        {exportStatus === 'pdf_fallback_downloaded' && (
          <div
            role="status"
            className="mx-5 mt-3 px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              ቀጥታ ፕሪንት በአሳሹ ስለተገደበ የሚታተመው የPDF ፋይል ወርዷል። ሲከፍቱት የSave as PDF መስኮቱ በቀጥታ ይከፈታል፤ ወይም «በአዲስ መስኮት ክፈት (PDF)» ይጠቀሙ።
            </span>
          </div>
        )}

        <div className="flex-1 bg-slate-100 p-4 overflow-auto">
          <iframe
            ref={iframeRef}
            title={payload.title}
            srcDoc={payload.htmlBody}
            className="w-full h-[62vh] bg-white rounded-lg border border-slate-200 shadow-sm"
          />
        </div>
      </div>
    </div>
  );
}
