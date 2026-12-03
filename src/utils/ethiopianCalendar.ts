import { EthiopianMonthId } from '../types/crrsa';

export interface EthiopianDate {
  year: number;
  month: number; // 1 = Meskerem ... 12 = Nehase, 13 = Pagume
  day: number;
}

export const ETHIOPIAN_CALENDAR_MONTHS: {
  number: number;
  name: string;
  monthId: EthiopianMonthId | null;
}[] = [
  { number: 1, name: 'መስከረም', monthId: 'meskerem' },
  { number: 2, name: 'ጥቅምት', monthId: 'tikimt' },
  { number: 3, name: 'ህዳር', monthId: 'hidar' },
  { number: 4, name: 'ታህሳስ', monthId: 'tahsas' },
  { number: 5, name: 'ጥር', monthId: 'tir' },
  { number: 6, name: 'የካቲት', monthId: 'yekatit' },
  { number: 7, name: 'መጋቢት', monthId: 'megabit' },
  { number: 8, name: 'ሚያዝያ', monthId: 'miyazya' },
  { number: 9, name: 'ግንቦት', monthId: 'ginbot' },
  { number: 10, name: 'ሰኔ', monthId: 'sene' },
  { number: 11, name: 'ሐምሌ', monthId: 'hamle' },
  { number: 12, name: 'ነሐሴ', monthId: 'nehase' },
  { number: 13, name: 'ጳጉሜን', monthId: null },
];

// Monday-first weekday labels (index 0 = Mon ... 4 = Fri, 5 = Sat, 6 = Sun)
export const ETHIOPIAN_WEEKDAYS_SHORT = ['ሰኞ', 'ማክ', 'ረቡ', 'ሐሙ', 'ዓር', 'ቅዳ', 'እሁ'];
export const ETHIOPIAN_WEEKDAYS_FULL = [
  'ሰኞ',
  'ማክሰኞ',
  'ረቡዕ',
  'ሐሙስ',
  'ዓርብ',
  'ቅዳሜ',
  'እሁድ',
];

export function isEthiopianLeapYear(year: number): boolean {
  return ((year % 4) + 4) % 4 === 3;
}

export function getDaysInEthiopianMonth(year: number, month: number): number {
  if (month === 13) {
    return isEthiopianLeapYear(year) ? 6 : 5;
  }
  return 30;
}

export function ethiopianToJdn(year: number, month: number, day: number): number {
  return (
    1724221 +
    365 * (year - 1) +
    Math.floor(year / 4) +
    30 * (month - 1) +
    (day - 1)
  );
}

export function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

export function jdnToEthiopian(jdn: number): EthiopianDate {
  const r = (jdn - 1723856) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year =
    4 * Math.floor((jdn - 1723856) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;
  return { year, month, day };
}

export function getTodayEthiopian(): EthiopianDate {
  const now = new Date();
  const jdn = gregorianToJdn(
    now.getFullYear(),
    now.getMonth() + 1,
    now.getDate()
  );
  return jdnToEthiopian(jdn);
}

/**
 * Returns 0 for Monday, 1 for Tuesday, ..., 4 for Friday, 5 for Saturday, 6 for Sunday
 */
export function getMondayFirstWeekdayIndex(date: EthiopianDate): number {
  const jdn = ethiopianToJdn(date.year, date.month, date.day);
  // (jdn + 1) % 7 -> 0 = Sun, 1 = Mon, ..., 6 = Sat
  const sunFirst = ((jdn + 1) % 7 + 7) % 7;
  return sunFirst === 0 ? 6 : sunFirst - 1;
}

export function isWeekendEthiopian(date: EthiopianDate): boolean {
  const idx = getMondayFirstWeekdayIndex(date);
  return idx === 5 || idx === 6; // Saturday or Sunday
}

/**
 * If the given date falls on Saturday or Sunday, advance (or step back) to nearest workday.
 */
export function getNearestWorkdayEthiopian(date: EthiopianDate): EthiopianDate {
  let jdn = ethiopianToJdn(date.year, date.month, date.day);
  let candidate = jdnToEthiopian(jdn);
  while (isWeekendEthiopian(candidate)) {
    jdn += 1;
    candidate = jdnToEthiopian(jdn);
  }
  return candidate;
}

export function formatEthiopianDate(date: EthiopianDate): string {
  const mName =
    ETHIOPIAN_CALENDAR_MONTHS.find((m) => m.number === date.month)?.name ?? '';
  const weekday = ETHIOPIAN_WEEKDAYS_FULL[getMondayFirstWeekdayIndex(date)];
  return `${weekday}፣ ${mName} ${date.day} ቀን ${date.year} ዓ.ም`;
}

export function formatEthiopianDateCompact(date: EthiopianDate): string {
  const mName =
    ETHIOPIAN_CALENDAR_MONTHS.find((m) => m.number === date.month)?.name ?? '';
  return `${mName} ${date.day}፣ ${date.year}`;
}

export function getCalendarMonthFromMonthId(
  monthId: EthiopianMonthId,
  fiscalYear: number
): { year: number; month: number } {
  const found = ETHIOPIAN_CALENDAR_MONTHS.find((m) => m.monthId === monthId);
  const monthNum = found ? found.number : 1;
  // In Ethiopian budget year (e.g. 2019), Hamle (11) and Nehase (12) occur in fiscalYear - 1 (2018)
  const year = monthNum >= 11 ? fiscalYear - 1 : fiscalYear;
  return { year, month: monthNum };
}

export function getMonthIdFromCalendarMonth(monthNum: number): EthiopianMonthId {
  const found = ETHIOPIAN_CALENDAR_MONTHS.find((m) => m.number === monthNum);
  return found?.monthId ?? 'nehase';
}

export const WORKDAY_WEEKDAYS: { index: number; label: string }[] = [
  { index: 0, label: 'ሰኞ' },
  { index: 1, label: 'ማክሰኞ' },
  { index: 2, label: 'ረቡዕ' },
  { index: 3, label: 'ሐሙስ' },
  { index: 4, label: 'ዓርብ' },
];

export function parseEthiopianDateCompact(dateStr: string): EthiopianDate | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  // Match e.g. "ህዳር 15፣ 2019" or "ህዳር 15 ቀን 2019 ዓ.ም"
  for (const m of ETHIOPIAN_CALENDAR_MONTHS) {
    if (trimmed.includes(m.name)) {
      const nums = trimmed.match(/\d+/g);
      if (nums && nums.length >= 2) {
        const day = Number.parseInt(nums[0], 10);
        const year = Number.parseInt(nums[1], 10);
        if (day >= 1 && day <= 30 && year >= 1900 && year <= 2200) {
          return { year, month: m.number, day };
        }
      }
    }
  }
  return null;
}

export function getCurrentEthiopianFiscalYear(
  date: EthiopianDate = getTodayEthiopian()
): number {
  return date.month >= 11 ? date.year + 1 : date.year;
}

export function compareEthiopianDates(a: EthiopianDate, b: EthiopianDate): number {
  return ethiopianToJdn(a.year, a.month, a.day) - ethiopianToJdn(b.year, b.month, b.day);
}

export function isDateInEthiopianRange(
  target: EthiopianDate,
  start: EthiopianDate,
  end: EthiopianDate
): boolean {
  const t = ethiopianToJdn(target.year, target.month, target.day);
  const s = ethiopianToJdn(start.year, start.month, start.day);
  const e = ethiopianToJdn(end.year, end.month, end.day);
  const min = Math.min(s, e);
  const max = Math.max(s, e);
  return t >= min && t <= max;
}

export function countWorkdaysInEthiopianRange(
  start: EthiopianDate,
  end: EthiopianDate,
  isHolidayFn?: (d: EthiopianDate) => boolean
): number {
  const s = ethiopianToJdn(start.year, start.month, start.day);
  const e = ethiopianToJdn(end.year, end.month, end.day);
  const min = Math.min(s, e);
  const max = Math.max(s, e);
  let count = 0;
  for (let j = min; j <= max; j++) {
    const candidate = jdnToEthiopian(j);
    if (!isWeekendEthiopian(candidate) && !(isHolidayFn && isHolidayFn(candidate))) {
      count++;
    }
  }
  return count;
}

export function getWorkdaysCountInMonth(
  year: number,
  month: number,
  isHolidayFn?: (d: EthiopianDate) => boolean
): number {
  const days = getDaysInEthiopianMonth(year, month);
  let workdays = 0;
  for (let d = 1; d <= days; d++) {
    const candidate = { year, month, day: d };
    if (!isWeekendEthiopian(candidate) && !(isHolidayFn && isHolidayFn(candidate))) {
      workdays++;
    }
  }
  return workdays;
}

export function getWorkWeekFromEthiopianDate(date: EthiopianDate): {
  monday: EthiopianDate;
  friday: EthiopianDate;
  days: { weekdayIndex: number; weekdayLabel: string; date: EthiopianDate; compact: string }[];
} {
  const idx = getMondayFirstWeekdayIndex(date);
  const mondayJdn = ethiopianToJdn(date.year, date.month, date.day) - idx;
  const days = WORKDAY_WEEKDAYS.map((wd) => {
    const d = jdnToEthiopian(mondayJdn + wd.index);
    return {
      weekdayIndex: wd.index,
      weekdayLabel: wd.label,
      date: d,
      compact: formatEthiopianDateCompact(d),
    };
  });
  return {
    monday: days[0].date,
    friday: days[4].date,
    days,
  };
}

export function shiftEthiopianDateByDays(date: EthiopianDate, deltaDays: number): EthiopianDate {
  const jdn = ethiopianToJdn(date.year, date.month, date.day) + deltaDays;
  return jdnToEthiopian(jdn);
}

/**
 * Returns the 0-based workday index (Mon-Fri) of `date` within its Ethiopian month,
 * along with the total count of workdays in that month.
 */
export function getWorkdayIndexInMonth(
  date: EthiopianDate,
  isHolidayFn?: (d: EthiopianDate) => boolean
): {
  index: number;
  totalWorkdays: number;
} {
  const days = getDaysInEthiopianMonth(date.year, date.month);
  let totalWorkdays = 0;
  let index = 0;
  for (let d = 1; d <= days; d++) {
    const candidate: EthiopianDate = { year: date.year, month: date.month, day: d };
    if (!isWeekendEthiopian(candidate) && !(isHolidayFn && isHolidayFn(candidate))) {
      if (d === date.day) {
        index = totalWorkdays;
      }
      totalWorkdays++;
    }
  }
  return {
    index: Math.min(index, Math.max(0, totalWorkdays - 1)),
    totalWorkdays: Math.max(1, totalWorkdays),
  };
}
