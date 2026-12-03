import { PublicHolidayEntry, SpecialistId, SpecialistLeaveEntry } from '../types/crrsa';
import {
  EthiopianDate,
  gregorianToJdn,
  isDateInEthiopianRange,
  jdnToEthiopian,
} from './ethiopianCalendar';

function julianToJdn(year: number, month: number, day: number): number {
  return (
    367 * year -
    Math.floor((7 * (year + 5001 + Math.floor((month - 9) / 7))) / 4) +
    Math.floor((275 * month) / 9) +
    day +
    1729777
  );
}

/**
 * Computes Ethiopian Orthodox Easter (Fasika/Tinsae) JDN for a given Ethiopian calendar year.
 * Easter falls in March/April of Gregorian year `ethYear + 8`.
 */
function getOrthodoxEasterJdnForEthYear(ethYear: number): number {
  const julianYear = ethYear + 8;
  const a = julianYear % 4;
  const b = julianYear % 7;
  const c = julianYear % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31); // 3 = March, 4 = April (Julian)
  const day = ((d + e + 114) % 31) + 1;
  return julianToJdn(julianYear, month, day);
}

// Known Ethiopian Islamic public holidays mapped by Ethiopian calendar year (astronomical/standard)
// Team Leaders can also add/disable/adjust any holiday in Settings.
const KNOWN_ISLAMIC_HOLIDAYS_BY_ETH_YEAR: Record<
  number,
  { name: string; month: number; day: number; key: string }[]
> = {
  2018: [
    { key: 'mawlid', name: 'መውሊድ (የነብዩ መሐመድ ልደት)', month: 12, day: 30 },
    { key: 'eid_fitr', name: 'ኢድ አል-ፈጥር', month: 7, day: 11 },
    { key: 'eid_adha', name: 'ኢድ አል-አድሃ (አረፋ)', month: 9, day: 19 },
  ],
  2019: [
    { key: 'mawlid', name: 'መውሊድ (የነብዩ መሐመድ ልደት)', month: 12, day: 20 },
    { key: 'eid_fitr', name: 'ኢድ አል-ፈጥር', month: 7, day: 1 },
    { key: 'eid_adha', name: 'ኢድ አል-አድሃ (አረፋ)', month: 9, day: 8 },
  ],
  2020: [
    { key: 'mawlid', name: 'መውሊድ (የነብዩ መሐመድ ልደት)', month: 12, day: 9 },
    { key: 'eid_fitr', name: 'ኢድ አል-ፈጥር', month: 6, day: 20 },
    { key: 'eid_adha', name: 'ኢድ አል-አድሃ (አረፋ)', month: 8, day: 27 },
  ],
  2021: [
    { key: 'mawlid', name: 'መውሊድ (የነብዩ መሐመድ ልደት)', month: 11, day: 28 },
    { key: 'eid_fitr', name: 'ኢድ አል-ፈጥር', month: 6, day: 9 },
    { key: 'eid_adha', name: 'ኢድ አል-አድሃ (አረፋ)', month: 8, day: 16 },
  ],
  2022: [
    { key: 'mawlid', name: 'መውሊድ (የነብዩ መሐመድ ልደት)', month: 11, day: 18 },
    { key: 'eid_fitr', name: 'ኢድ አል-ፈጥር', month: 5, day: 28 },
    { key: 'eid_adha', name: 'ኢድ አል-አድሃ (አረፋ)', month: 8, day: 6 },
  ],
  2023: [
    { key: 'mawlid', name: 'መውሊድ (የነብዩ መሐመድ ልደት)', month: 11, day: 7 },
    { key: 'eid_fitr', name: 'ኢድ አል-ፈጥር', month: 5, day: 18 },
    { key: 'eid_adha', name: 'ኢድ አል-አድሃ (አረፋ)', month: 7, day: 25 },
  ],
};

export function getDefaultHolidaysForEthiopianYear(ethYear: number): PublicHolidayEntry[] {
  // Genna (Jan 7 Gregorian -> Tahsas 29, or Tahsas 28 right after Ethiopian leap year)
  const gennaDate = jdnToEthiopian(gregorianToJdn(ethYear + 8, 1, 7));
  const easterJdn = getOrthodoxEasterJdnForEthYear(ethYear);
  const easterDate = jdnToEthiopian(easterJdn);
  const sikletDate = jdnToEthiopian(easterJdn - 2);

  const list: PublicHolidayEntry[] = [
    {
      id: `sys_${ethYear}_enkutatash`,
      name: 'እንቁጣጣሽ (አዲስ ዓመት)',
      date: { year: ethYear, month: 1, day: 1 },
    },
    {
      id: `sys_${ethYear}_meskel`,
      name: 'መስቀል (የመስቀል በዓል)',
      date: { year: ethYear, month: 1, day: 17 },
    },
    {
      id: `sys_${ethYear}_genna`,
      name: 'ገና (የኢየሱስ ክርስቶስ ልደት)',
      date: { year: gennaDate.year, month: gennaDate.month, day: gennaDate.day },
    },
    {
      id: `sys_${ethYear}_timket`,
      name: 'ጥምቀት',
      date: { year: ethYear, month: 5, day: 11 },
    },
    {
      id: `sys_${ethYear}_adwa`,
      name: 'የአድዋ ድል በዓል',
      date: { year: ethYear, month: 6, day: 23 },
    },
    {
      id: `sys_${ethYear}_siklet`,
      name: 'ስቅለት',
      date: { year: sikletDate.year, month: sikletDate.month, day: sikletDate.day },
    },
    {
      id: `sys_${ethYear}_tinsae`,
      name: 'ትንሳኤ (ፋሲካ)',
      date: { year: easterDate.year, month: easterDate.month, day: easterDate.day },
    },
    {
      id: `sys_${ethYear}_labour`,
      name: 'ዓለም አቀፍ የሰራተኞች ቀን',
      date: { year: ethYear, month: 8, day: 23 },
    },
    {
      id: `sys_${ethYear}_patriots`,
      name: 'የአርበኞች ቀን',
      date: { year: ethYear, month: 8, day: 27 },
    },
    {
      id: `sys_${ethYear}_ginbot20`,
      name: 'የግንቦት 20 በዓል',
      date: { year: ethYear, month: 9, day: 20 },
    },
  ];

  const islamic = KNOWN_ISLAMIC_HOLIDAYS_BY_ETH_YEAR[ethYear] ?? [];
  for (const item of islamic) {
    list.push({
      id: `sys_${ethYear}_${item.key}`,
      name: item.name,
      date: { year: ethYear, month: item.month, day: item.day },
    });
  }

  return list;
}

export function getAllHolidaysForEthiopianYear(
  ethYear: number,
  customHolidays: PublicHolidayEntry[] = [],
  disabledHolidayIds: string[] = []
): PublicHolidayEntry[] {
  const disabledSet = new Set(disabledHolidayIds);
  const sys = getDefaultHolidaysForEthiopianYear(ethYear).filter(
    (h) => !disabledSet.has(h.id)
  );
  const custom = customHolidays.filter((h) => h.date.year === ethYear);
  return [...sys, ...custom].sort((a, b) => {
    if (a.date.month !== b.date.month) return a.date.month - b.date.month;
    return a.date.day - b.date.day;
  });
}

export function getHolidayForDate(
  date: EthiopianDate,
  customHolidays: PublicHolidayEntry[] = [],
  disabledHolidayIds: string[] = []
): PublicHolidayEntry | null {
  const disabledSet = new Set(disabledHolidayIds);
  const customMatch = customHolidays.find(
    (h) =>
      h.date.year === date.year &&
      h.date.month === date.month &&
      h.date.day === date.day
  );
  if (customMatch) return customMatch;

  const sysMatch = getDefaultHolidaysForEthiopianYear(date.year).find(
    (h) =>
      !disabledSet.has(h.id) &&
      h.date.year === date.year &&
      h.date.month === date.month &&
      h.date.day === date.day
  );
  return sysMatch ?? null;
}

export function isHolidayEthiopian(
  date: EthiopianDate,
  customHolidays: PublicHolidayEntry[] = [],
  disabledHolidayIds: string[] = []
): boolean {
  return Boolean(getHolidayForDate(date, customHolidays, disabledHolidayIds));
}

export function getSpecialistLeaveForDate(
  leaves: SpecialistLeaveEntry[] = [],
  specialistId: SpecialistId,
  date: EthiopianDate
): SpecialistLeaveEntry | null {
  return (
    leaves.find(
      (leave) =>
        leave.specialistId === specialistId &&
        isDateInEthiopianRange(date, leave.startDate, leave.endDate)
    ) ?? null
  );
}
