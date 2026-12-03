interface PrintSignatureFooterProps {
  teamLeaderName?: string;
  specialistName?: string;
  leftTitle?: string;
  middleTitle?: string;
  rightTitle?: string;
  dateLabel?: string;
  className?: string;
}

export function PrintSignatureFooter({
  teamLeaderName = '',
  specialistName = '',
  leftTitle = 'የቡድን መሪ ስም እና ፊርማ',
  middleTitle = 'የባለሙያ (ፈጻሚ) ስም እና ፊርማ',
  rightTitle = 'ቀን እና ማህተም',
  dateLabel = '',
  className = '',
}: PrintSignatureFooterProps) {
  const isCardPrintOnly = className.includes('crrsa-card-print-only-grid');
  const visibilityClass = isCardPrintOnly ? 'hidden' : 'hidden print:grid';

  return (
    <div
      className={`${visibilityClass} grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-6 sm:gap-8 p-5 sm:p-6 pt-6 bg-slate-50/75 border-t-2 border-slate-300 text-xs text-slate-900 print:bg-white print:border-slate-800 ${className}`}
    >
      <div className="space-y-2">
        <div className="font-bold text-[#0E3A53] print:text-slate-900">{leftTitle}</div>
        <div className="text-[11px] text-slate-700 min-h-[18px]">
          ስም፡{' '}
          <span className="font-semibold text-slate-900">
            {teamLeaderName.trim() ? teamLeaderName : '_________________________'}
          </span>
        </div>
        <div className="pt-4 border-b border-slate-500 w-full max-w-[220px]" />
        <div className="text-[10px] text-slate-500">ፊርማ</div>
      </div>

      <div className="space-y-2">
        <div className="font-bold text-[#0E3A53] print:text-slate-900">{middleTitle}</div>
        <div className="text-[11px] text-slate-700 min-h-[18px]">
          ስም፡{' '}
          <span className="font-semibold text-slate-900">
            {specialistName.trim() ? specialistName : '_________________________'}
          </span>
        </div>
        <div className="pt-4 border-b border-slate-500 w-full max-w-[220px]" />
        <div className="text-[10px] text-slate-500">ፊርማ</div>
      </div>

      <div className="space-y-2">
        <div className="font-bold text-[#0E3A53] print:text-slate-900">{rightTitle}</div>
        <div className="text-[11px] text-slate-700 min-h-[18px]">
          ቀን፡{' '}
          <span className="font-semibold text-slate-900">
            {dateLabel.trim() ? dateLabel : '_________________________'}
          </span>
        </div>
        <div className="pt-4 border-b border-slate-500 w-full max-w-[200px]" />
        <div className="text-[10px] text-slate-500">ማህተም</div>
      </div>
    </div>
  );
}
