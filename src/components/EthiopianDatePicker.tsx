import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  ETHIOPIAN_CALENDAR_MONTHS,
  ETHIOPIAN_WEEKDAYS_SHORT,
  EthiopianDate,
  formatEthiopianDate,
  getDaysInEthiopianMonth,
  getMondayFirstWeekdayIndex,
  getNearestWorkdayEthiopian,
  getTodayEthiopian,
  isWeekendEthiopian,
} from '../utils/ethiopianCalendar';

interface EthiopianDatePickerProps {
  value: EthiopianDate;
  onChange: (date: EthiopianDate) => void;
}

export function EthiopianDatePicker({ value, onChange }: EthiopianDatePickerProps) {
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(value.year);
  const [viewMonth, setViewMonth] = useState(value.month);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setViewYear(value.year);
    setViewMonth(value.month);
  }, [value.year, value.month]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const daysInMonth = getDaysInEthiopianMonth(viewYear, viewMonth);
  const firstDayOffset = getMondayFirstWeekdayIndex({
    year: viewYear,
    month: viewMonth,
    day: 1,
  });

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(13);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 13) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectToday = () => {
    const today = getNearestWorkdayEthiopian(getTodayEthiopian());
    onChange(today);
    setViewYear(today.year);
    setViewMonth(today.month);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 hover:border-[#0E3A53] focus:border-[#0E3A53] focus:outline-none text-left"
      >
        <span className="truncate">{formatEthiopianDate(value)}</span>
        <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 sm:right-auto sm:w-80 z-40 mt-1.5 rounded-xl border border-slate-200 bg-white shadow-lg p-3.5 space-y-3">
          {/* Month / Year Controls */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              aria-label="ያለፈው ወር"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5">
              <select
                aria-label="የኢትዮጵያ ወር"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-900 focus:border-[#0E3A53] focus:outline-none"
              >
                {ETHIOPIAN_CALENDAR_MONTHS.map((m) => (
                  <option key={m.number} value={m.number}>
                    {m.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="የኢትዮጵያ ዓመት"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-mono font-semibold text-slate-900 focus:border-[#0E3A53] focus:outline-none"
              >
                {[viewYear - 2, viewYear - 1, viewYear, viewYear + 1, viewYear + 2]
                  .filter((v, i, arr) => arr.indexOf(v) === i)
                  .sort()
                  .map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              aria-label="ቀጣይ ወር"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold">
            {ETHIOPIAN_WEEKDAYS_SHORT.map((wd, idx) => (
              <div
                key={wd}
                className={`py-1 ${
                  idx >= 5 ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstDayOffset }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}

            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((dayNum) => {
              const candidate: EthiopianDate = {
                year: viewYear,
                month: viewMonth,
                day: dayNum,
              };
              const weekend = isWeekendEthiopian(candidate);
              const isSelected =
                value.year === viewYear &&
                value.month === viewMonth &&
                value.day === dayNum;

              return (
                <button
                  key={dayNum}
                  type="button"
                  disabled={weekend}
                  title={weekend ? 'ቅዳሜ እና እሁድ የስራ ቀን አይደሉም' : undefined}
                  onClick={() => {
                    onChange(candidate);
                    setOpen(false);
                  }}
                  className={`h-8 rounded-md text-xs font-mono tabular-nums transition-colors ${
                    weekend
                      ? 'text-slate-300 bg-slate-50/60 cursor-not-allowed line-through'
                      : isSelected
                        ? 'bg-[#0E3A53] text-white font-semibold'
                        : 'text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>

          {/* Footer helper */}
          <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px]">
            <span className="text-slate-500">ቅዳሜ እና እሁድ ተዘለዋል</span>
            <button
              type="button"
              onClick={handleSelectToday}
              className="font-medium text-[#0E3A53] hover:underline"
            >
              የዛሬ የስራ ቀን
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
