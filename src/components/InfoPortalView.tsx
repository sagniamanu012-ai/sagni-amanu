import {
  BookOpen,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Globe,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ChangeEvent, DragEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  InfoCategory,
  InfoFileType,
  OfficeSettings,
  SpecialistId,
  SpecialistProfile,
  UserRole,
} from '../types/crrsa';
import { formatEthiopianDate, getTodayEthiopian } from '../utils/ethiopianCalendar';
import {
  StoredInfoDocument,
  deleteInfoDocument,
  detectInfoFileType,
  formatFileSize,
  loadAllInfoDocuments,
  saveInfoDocument,
} from '../utils/infoPortalStorage';
import { CrrsaLogo } from './CrrsaLogo';

interface InfoPortalViewProps {
  activeRole: UserRole;
  activeSpecialistId: SpecialistId;
  specialists: SpecialistProfile[];
  officeSettings: OfficeSettings;
}

const INFO_CATEGORY_LABELS: Record<InfoCategory, string> = {
  announcement: 'ማስታወቂያ',
  guideline: 'መመሪያና ደንብ',
  report: 'ሪፖርት',
  form: 'ቅጽ / ቴምፕሌት',
  other: 'ሌላ መረጃ',
};

const FILE_TYPE_META: Record<
  InfoFileType,
  {
    label: string;
    shortLabel: string;
    extHint: string;
    coverBg: string;
    coverText: string;
    iconColor: string;
  }
> = {
  pdf: {
    label: 'PDF ሰነድ',
    shortLabel: 'PDF',
    extHint: '.pdf',
    coverBg: 'bg-rose-50 border-b border-rose-200',
    coverText: 'text-rose-900',
    iconColor: 'text-rose-700',
  },
  word: {
    label: 'Word ሰነድ',
    shortLabel: 'Word',
    extHint: '.doc, .docx',
    coverBg: 'bg-sky-50 border-b border-sky-200',
    coverText: 'text-sky-900',
    iconColor: 'text-sky-700',
  },
  image: {
    label: 'ምስል / ፎቶ',
    shortLabel: 'Image',
    extHint: '.jpg, .png, .webp',
    coverBg: 'bg-amber-50 border-b border-amber-200',
    coverText: 'text-amber-900',
    iconColor: 'text-amber-700',
  },
  excel: {
    label: 'Excel ሰንጠረዥ',
    shortLabel: 'Excel',
    extHint: '.xls, .xlsx, .csv',
    coverBg: 'bg-emerald-50 border-b border-emerald-200',
    coverText: 'text-emerald-900',
    iconColor: 'text-emerald-700',
  },
};

function renderFileTypeIcon(fileType: InfoFileType, className: string) {
  switch (fileType) {
    case 'pdf':
      return <FileText className={className} />;
    case 'word':
      return <BookOpen className={className} />;
    case 'image':
      return <ImageIcon className={className} />;
    case 'excel':
      return <FileSpreadsheet className={className} />;
  }
}

export function InfoPortalView({
  activeRole,
  activeSpecialistId,
  specialists,
  officeSettings,
}: InfoPortalViewProps) {
  const [documents, setDocuments] = useState<StoredInfoDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | InfoFileType>('all');
  const [filterCategory, setFilterCategory] = useState<'all' | InfoCategory>('all');

  // Upload Panel State
  const [showAddForm, setShowAddForm] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [descriptionInput, setDescriptionInput] = useState('');
  const [categoryInput, setCategoryInput] = useState<InfoCategory>('announcement');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFileType, setSelectedFileType] = useState<InfoFileType | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Preview & Delete
  const [previewDoc, setPreviewDoc] = useState<StoredInfoDocument | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeSpecialist = specialists.find((s) => s.id === activeSpecialistId);
  const uploaderLabel =
    activeRole === 'team_leader'
      ? officeSettings.teamLeaderName.trim()
        ? `የኩነት ቡድን መሪ (${officeSettings.teamLeaderName.trim()})`
        : 'የኩነት ቡድን መሪ (Admin)'
      : activeSpecialist?.fullName.trim()
        ? `${activeSpecialist.codeLabel} (${activeSpecialist.fullName.trim()})`
        : activeSpecialist?.codeLabel ?? 'ባለሙያ';

  useEffect(() => {
    let cancelled = false;
    loadAllInfoDocuments()
      .then((loaded) => {
        if (!cancelled) {
          setDocuments(loaded);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Create and clean up Object URLs for images & previewing PDFs
  useEffect(() => {
    const nextUrls: Record<string, string> = {};
    for (const doc of documents) {
      nextUrls[doc.id] = URL.createObjectURL(doc.fileBlob);
    }
    setBlobUrls(nextUrls);
    return () => {
      Object.values(nextUrls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [documents]);

  useEffect(() => {
    if (!previewDoc) return;
    const handleEsc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewDoc(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [previewDoc]);

  const handlePickedFile = (file: File | null) => {
    setFormError(null);
    if (!file) {
      setSelectedFile(null);
      setSelectedFileType(null);
      return;
    }
    const detected = detectInfoFileType(file);
    if (!detected) {
      setSelectedFile(null);
      setSelectedFileType(null);
      setFormError(
        'የተመረጠው ፋይል አይነት አይደገፍም። እባክዎ PDF (.pdf)፣ Word (.doc/.docx)፣ ምስል (.jpg/.png/.webp) ወይም Excel (.xls/.xlsx/.csv) ይምረጡ።'
      );
      return;
    }
    setSelectedFile(file);
    setSelectedFileType(detected);
    if (!titleInput.trim()) {
      const baseName = file.name.replace(/\.[^/.]+$/, '');
      setTitleInput(baseName);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    handlePickedFile(e.target.files?.[0] ?? null);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handlePickedFile(e.dataTransfer.files?.[0] ?? null);
  };

  const resetForm = () => {
    setTitleInput('');
    setDescriptionInput('');
    setCategoryInput('announcement');
    setSelectedFile(null);
    setSelectedFileType(null);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!titleInput.trim()) {
      setFormError('እባክዎ የመረጃውን ርዕስ ያስገቡ።');
      return;
    }
    if (!selectedFile || !selectedFileType) {
      setFormError('እባክዎ PDF፣ Word፣ ምስል ወይም Excel ፋይል ይምረጡ።');
      return;
    }

    setIsSaving(true);
    try {
      const todayEC = formatEthiopianDate(getTodayEthiopian());
      const newDoc: StoredInfoDocument = {
        id: `info_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        title: titleInput.trim(),
        description: descriptionInput.trim(),
        category: categoryInput,
        fileType: selectedFileType,
        fileName: selectedFile.name,
        mimeType: selectedFile.type || 'application/octet-stream',
        fileSize: selectedFile.size,
        uploadedByRole: activeRole,
        uploadedByLabel: uploaderLabel,
        uploadedBySpecialistId:
          activeRole === 'specialist' ? activeSpecialistId : undefined,
        createdAt: new Date().toISOString(),
        dateEC: todayEC,
        fileBlob: selectedFile,
      };
      await saveInfoDocument(newDoc);
      setDocuments((prev) => [newDoc, ...prev]);
      resetForm();
      setShowAddForm(false);
    } catch {
      setFormError('ፋይሉን ማስቀመጥ አልተቻለም። እባክዎ እንደገና ይሞክሩ።');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteInfoDocument(id);
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    if (previewDoc?.id === id) setPreviewDoc(null);
    setConfirmDeleteId(null);
  };

  const handleDownload = (doc: StoredInfoDocument) => {
    const url = blobUrls[doc.id] ?? URL.createObjectURL(doc.fileBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = doc.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (!blobUrls[doc.id]) {
      URL.revokeObjectURL(url);
    }
  };

  const canDeleteDocument = (doc: StoredInfoDocument): boolean => {
    if (activeRole === 'team_leader') return true;
    return (
      doc.uploadedByRole === 'specialist' &&
      doc.uploadedBySpecialistId === activeSpecialistId
    );
  };

  const countsByType = useMemo(() => {
    const counts: Record<'all' | InfoFileType, number> = {
      all: documents.length,
      pdf: 0,
      word: 0,
      image: 0,
      excel: 0,
    };
    for (const d of documents) {
      counts[d.fileType] += 1;
    }
    return counts;
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (filterType !== 'all' && doc.fileType !== filterType) return false;
      if (filterCategory !== 'all' && doc.category !== filterCategory) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.description.toLowerCase().includes(q) ||
        doc.fileName.toLowerCase().includes(q) ||
        doc.uploadedByLabel.toLowerCase().includes(q) ||
        INFO_CATEGORY_LABELS[doc.category].toLowerCase().includes(q)
      );
    });
  }, [documents, filterType, filterCategory, searchQuery]);

  const featuredDoc = filteredDocuments[0] ?? null;
  const gridDocuments = filteredDocuments.slice(1);

  return (
    <div className="space-y-6">
      {/* Website Masthead / Portal Hero Banner */}
      <section className="rounded-2xl bg-[#0E3A53] text-white overflow-hidden border border-[#0E3A53]">
        <div className="p-6 sm:p-8 lg:p-9 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-3 text-xs font-medium text-sky-200">
              <CrrsaLogo className="w-8 h-8 shrink-0 bg-white rounded-full p-0.5" />
              <span>{officeSettings.officeName} · የመረጃ ማዕከል</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
              የወረዳ 02 የመረጃ እና ሰነዶች ድህረ-ገጽ
            </h2>

            <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-sky-200 tabular-nums">
              <span>ጠቅላላ መረጃዎች፡ {countsByType.all}</span>
              <span aria-hidden="true">·</span>
              <span>PDF: {countsByType.pdf}</span>
              <span aria-hidden="true">·</span>
              <span>Word: {countsByType.word}</span>
              <span aria-hidden="true">·</span>
              <span>ምስል: {countsByType.image}</span>
              <span aria-hidden="true">·</span>
              <span>Excel: {countsByType.excel}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-[#0E3A53] text-sm font-bold hover:bg-sky-50 transition-colors whitespace-nowrap shadow-sm"
            >
              {showAddForm ? (
                <>
                  <X className="w-4 h-4" />
                  <span>መጫኛውን ዝጋ</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>አዲስ መረጃ ጨምር</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Add Information / Upload Form */}
      {showAddForm && (
        <section className="bg-white border border-slate-300 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                አዲስ መረጃ / ሰነድ መጫኛ
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                የሚጫነው በ፡ <strong className="text-[#0E3A53]">{uploaderLabel}</strong> · PDF, Word, Image እና Excel ፋይሎች ይፈቀዳሉ
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowAddForm(false);
              }}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 self-start sm:self-auto"
            >
              ዝጋ
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label
                  htmlFor="info-title"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  የመረጃው ርዕስ *
                </label>
                <input
                  id="info-title"
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="ለምሳሌ፡ የ2019 ዓ.ም የኩነት ምዝገባ አዲስ መመሪያ..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="info-category"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  የመረጃ ምድብ *
                </label>
                <select
                  id="info-category"
                  value={categoryInput}
                  onChange={(e) => setCategoryInput(e.target.value as InfoCategory)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                >
                  {Object.entries(INFO_CATEGORY_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="info-desc"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                ዝርዝር መግለጫ (ማብራሪያ)
              </label>
              <textarea
                id="info-desc"
                rows={3}
                value={descriptionInput}
                onChange={(e) => setDescriptionInput(e.target.value)}
                placeholder="ስለ ሰነዱ ወይም ማስታወቂያው አጭር መግለጫ እዚህ ይጻፉ..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
              />
            </div>

            {/* Drag & Drop File Upload Zone */}
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                ፋይል ይምረጡ (PDF, Word, Image, Excel) *
              </span>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                  isDragging
                    ? 'border-[#0E3A53] bg-[#0E3A53]/5'
                    : 'border-slate-300 bg-slate-50/70 hover:border-[#0E3A53]/60 hover:bg-slate-50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                {selectedFile && selectedFileType ? (
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3 text-left">
                    <div className="p-3 rounded-xl bg-white border border-slate-200">
                      {renderFileTypeIcon(
                        selectedFileType,
                        `w-6 h-6 ${FILE_TYPE_META[selectedFileType].iconColor}`
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {selectedFile.name}
                      </div>
                      <div className="text-xs text-slate-600 tabular-nums mt-0.5">
                        {FILE_TYPE_META[selectedFileType].label} ·{' '}
                        {formatFileSize(selectedFile.size)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Upload className="w-7 h-7 text-[#0E3A53] mx-auto" />
                    <div className="text-sm font-medium text-slate-800">
                      ፋይል ለመምረጥ እዚህ ይጫኑ ወይም ጎትተው ያምጡ
                    </div>
                    <div className="text-xs text-slate-500">
                      PDF (.pdf) · Word (.doc, .docx) · ምስል (.jpg, .png, .webp) · Excel (.xls, .xlsx, .csv)
                    </div>
                  </div>
                )}
              </div>
            </div>

            {formError && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors"
              >
                አጽዳ
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] disabled:opacity-60 transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>{isSaving ? 'በመጫን ላይ...' : 'መረጃውን ጫን እና አጋራ'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Website Portal Navigation & Filter Bar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
          {(
            [
              { id: 'all', label: 'ሁሉም', count: countsByType.all },
              { id: 'pdf', label: 'PDF', count: countsByType.pdf },
              { id: 'word', label: 'Word', count: countsByType.word },
              { id: 'image', label: 'ምስል', count: countsByType.image },
              { id: 'excel', label: 'Excel', count: countsByType.excel },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                filterType === tab.id
                  ? 'bg-[#0E3A53] text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <select
            aria-label="በምድብ አጣራ"
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value as 'all' | InfoCategory)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
          >
            <option value="all">ሁሉም ምድቦች</option>
            {Object.entries(INFO_CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              placeholder="መረጃ፣ ፋይል ወይም ጫኝ ፈልግ..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0E3A53] focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Content Showcase Area */}
      {isLoading ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
          መረጃዎችን በመጫን ላይ...
        </section>
      ) : filteredDocuments.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-10 sm:p-14 text-center space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center text-[#0E3A53]">
            <Globe className="w-7 h-7" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h3 className="text-lg font-bold text-slate-900">
              {documents.length === 0
                ? 'እስካሁን የተጫነ መረጃ ወይም ሰነድ የለም'
                : 'ከፍለጋዎ ጋር የሚመሳሰል መረጃ አልተገኘም'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              {documents.length === 0
                ? 'ሁሉም ባለሙያዎች እና የኩነት ቡድን መሪ ጠቃሚ መመሪያዎችን፣ ማስታወቂያዎችን፣ ምስሎችን እና የExcel ሪፖርቶችን እዚህ በቀጥታ መጫን ይችላሉ።'
                : 'የፍለጋ ቃሉን ወይም የፋይል አይነት ማጣሪያውን ቀይረው እንደገና ይሞክሩ።'}
            </p>
          </div>
          {documents.length === 0 && (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>የመጀመሪያውን መረጃ ጨምር</span>
            </button>
          )}
        </section>
      ) : (
        <div className="space-y-6">
          {/* Featured Top Editorial Article / Document */}
          {featuredDoc && (
            <article className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-5 bg-slate-50 flex items-center justify-center min-h-[220px] lg:min-h-[280px] border-b lg:border-b-0 lg:border-r border-slate-200 overflow-hidden">
                {featuredDoc.fileType === 'image' && blobUrls[featuredDoc.id] ? (
                  <img
                    src={blobUrls[featuredDoc.id]}
                    alt={featuredDoc.title}
                    className="w-full h-full max-h-[320px] object-cover"
                  />
                ) : (
                  <div
                    className={`w-full h-full flex flex-col items-center justify-center p-8 text-center gap-3 ${
                      FILE_TYPE_META[featuredDoc.fileType].coverBg
                    }`}
                  >
                    {renderFileTypeIcon(
                      featuredDoc.fileType,
                      `w-14 h-14 ${FILE_TYPE_META[featuredDoc.fileType].iconColor}`
                    )}
                    <div
                      className={`text-sm font-bold tracking-wide ${
                        FILE_TYPE_META[featuredDoc.fileType].coverText
                      }`}
                    >
                      {FILE_TYPE_META[featuredDoc.fileType].label}
                    </div>
                    <div className="text-xs text-slate-600 font-mono truncate max-w-full px-4">
                      {featuredDoc.fileName}
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[#0E3A53] flex flex-wrap items-center gap-2">
                    <span>የቅርብ ጊዜ መረጃ</span>
                    <span aria-hidden="true">·</span>
                    <span>{INFO_CATEGORY_LABELS[featuredDoc.category]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{FILE_TYPE_META[featuredDoc.fileType].shortLabel}</span>
                  </div>

                  <h3 className="text-xl sm:text-2xl font-bold text-slate-900 text-balance">
                    {featuredDoc.title}
                  </h3>

                  <p className="text-sm text-slate-600 leading-relaxed max-w-[65ch]">
                    {featuredDoc.description.trim()
                      ? featuredDoc.description
                      : `${featuredDoc.fileName} — ለቡድኑ እና ለባለሙያዎች የተጋራ ሰነድ።`}
                  </p>
                </div>

                <div className="space-y-4 pt-3 border-t border-slate-100">
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
                    <span>{featuredDoc.uploadedByLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{featuredDoc.dateEC}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatFileSize(featuredDoc.fileSize)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[220px]">{featuredDoc.fileName}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(featuredDoc)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>ተመልከት / ክፈት</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(featuredDoc)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-[#0E3A53]" />
                      <span>አውርድ</span>
                    </button>
                    {canDeleteDocument(featuredDoc) && (
                      <div className="ml-auto">
                        {confirmDeleteId === featuredDoc.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDelete(featuredDoc.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
                            >
                              አረጋግጥ
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-600 hover:bg-slate-50"
                            >
                              ተው
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(featuredDoc.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>ሰርዝ</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </article>
          )}

          {/* Multi-Column Document Feed Grid */}
          {gridDocuments.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {gridDocuments.map((doc) => {
                const meta = FILE_TYPE_META[doc.fileType];
                return (
                  <article
                    key={doc.id}
                    className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between hover:border-slate-300 transition-colors"
                  >
                    <div>
                      <div className="aspect-[16/9] bg-slate-50 overflow-hidden">
                        {doc.fileType === 'image' && blobUrls[doc.id] ? (
                          <img
                            src={blobUrls[doc.id]}
                            alt={doc.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div
                            className={`w-full h-full flex flex-col items-center justify-center p-5 text-center gap-2 ${meta.coverBg}`}
                          >
                            {renderFileTypeIcon(doc.fileType, `w-10 h-10 ${meta.iconColor}`)}
                            <div className={`text-xs font-bold ${meta.coverText}`}>
                              {meta.label}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="p-5 space-y-2.5">
                        <div className="text-[11px] font-semibold text-[#0E3A53] flex items-center gap-1.5">
                          <span>{INFO_CATEGORY_LABELS[doc.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{meta.shortLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatFileSize(doc.fileSize)}
                          </span>
                        </div>

                        <h4 className="text-base font-bold text-slate-900 line-clamp-2">
                          {doc.title}
                        </h4>

                        <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                          {doc.description.trim()
                            ? doc.description
                            : doc.fileName}
                        </p>
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-3 border-t border-slate-100 space-y-3">
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        <span className="truncate max-w-[160px]">{doc.uploadedByLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{doc.dateEC}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0E3A53] text-white text-xs font-medium hover:bg-[#09293b] transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>ተመልከት</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(doc)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5 text-[#0E3A53]" />
                          <span>አውርድ</span>
                        </button>

                        {canDeleteDocument(doc) && (
                          <div className="ml-auto">
                            {confirmDeleteId === doc.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(doc.id)}
                                  className="px-2 py-1 rounded bg-red-600 text-white text-[11px]"
                                >
                                  አረጋግጥ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded border border-slate-300 text-[11px] text-slate-600"
                                >
                                  ተው
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(doc.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                                aria-label="መረጃ ሰርዝ"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Document Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-300 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="text-xs font-semibold text-[#0E3A53] flex flex-wrap items-center gap-2">
                  <span>{INFO_CATEGORY_LABELS[previewDoc.category]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{FILE_TYPE_META[previewDoc.fileType].label}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{formatFileSize(previewDoc.fileSize)}</span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                  {previewDoc.title}
                </h3>
                <div className="text-xs text-slate-500 tabular-nums">
                  {previewDoc.uploadedByLabel} · {previewDoc.dateEC} · {previewDoc.fileName}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownload(previewDoc)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>አውርድ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                  aria-label="ዝጋ"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-50 p-4 sm:p-6">
              {previewDoc.description.trim() && (
                <p className="text-sm text-slate-700 mb-4 bg-white border border-slate-200 rounded-xl p-4">
                  {previewDoc.description}
                </p>
              )}

              {previewDoc.fileType === 'image' && blobUrls[previewDoc.id] && (
                <div className="flex justify-center">
                  <img
                    src={blobUrls[previewDoc.id]}
                    alt={previewDoc.title}
                    className="max-h-[65vh] w-auto rounded-xl border border-slate-200 bg-white"
                  />
                </div>
              )}

              {previewDoc.fileType === 'pdf' && blobUrls[previewDoc.id] && (
                <iframe
                  src={blobUrls[previewDoc.id]}
                  title={previewDoc.title}
                  className="w-full h-[65vh] rounded-xl border border-slate-200 bg-white"
                />
              )}

              {(previewDoc.fileType === 'word' || previewDoc.fileType === 'excel') && (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
                  <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
                    {renderFileTypeIcon(
                      previewDoc.fileType,
                      `w-7 h-7 ${FILE_TYPE_META[previewDoc.fileType].iconColor}`
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-slate-900">
                      {previewDoc.fileName}
                    </div>
                    <p className="text-xs text-slate-600 max-w-md mx-auto">
                      ይህ {FILE_TYPE_META[previewDoc.fileType].label} በመሳሪያዎ ላይ ለመክፈት ከታች ያለውን «ፋይሉን አውርድ» የሚለውን በተን ይጫኑ።
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownload(previewDoc)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b] transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>ፋይሉን አውርድ</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
