// Dates written in the document text with an explicit day. Used to drop model dates that the
// document does not contain, e.g. "wrzesień 2025" turned into 2025-09-01.

const POLISH_MONTHS = [
	'stycznia',
	'lutego',
	'marca',
	'kwietnia',
	'maja',
	'czerwca',
	'lipca',
	'sierpnia',
	'września',
	'października',
	'listopada',
	'grudnia',
];

const ENGLISH_MONTHS = [
	'january',
	'february',
	'march',
	'april',
	'may',
	'june',
	'july',
	'august',
	'september',
	'october',
	'november',
	'december',
];

const POLISH = POLISH_MONTHS.join('|');
const ENGLISH = ENGLISH_MONTHS.join('|');
const ORDINAL = '(?:st|nd|rd|th)?';

/** 01.09.2025, 1.9.2025, 01/09/2025, 01-09-2025 (same separator twice). */
const NUMERIC_DMY = /(?<!\d)(\d{1,2})([./-])(\d{1,2})\2(\d{4})(?!\d)/g;
/** 2025-09-01 */
const ISO = /(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g;
/** 1 września 2025 (optionally followed by "r.") */
const POLISH_DMY = new RegExp(`(?<!\\d)(\\d{1,2})\\s+(${POLISH})\\s+(\\d{4})(?!\\d)`, 'giu');
/** 1 September 2025, 1st September 2025 */
const ENGLISH_DMY = new RegExp(`(?<!\\d)(\\d{1,2})${ORDINAL}\\s+(${ENGLISH})\\s+(\\d{4})(?!\\d)`, 'gi');
/** September 1, 2025, September 1st 2025 */
const ENGLISH_MDY = new RegExp(`\\b(${ENGLISH})\\s+(\\d{1,2})${ORDINAL},?\\s+(\\d{4})(?!\\d)`, 'gi');

/** ISO date for a real calendar day, or null (31.02.2026, month 13). */
function toIsoDate(year: number, month: number, day: number): string | null {
	if (month < 1 || month > 12 || day < 1) return null;
	const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
	if (day > daysInMonth) return null;
	return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const monthIndex = (names: readonly string[], name: string): number => names.indexOf(name.toLocaleLowerCase('pl')) + 1;

/** ISO dates (YYYY-MM-DD) written in the text with an explicit day. Month-only dates are not included. */
export function extractTextDates(text: string): Set<string> {
	const dates = new Set<string>();
	const add = (year: number, month: number, day: number) => {
		const iso = toIsoDate(year, month, day);
		if (iso) dates.add(iso);
	};

	for (const m of text.matchAll(NUMERIC_DMY)) add(Number(m[4]), Number(m[3]), Number(m[1]));
	for (const m of text.matchAll(ISO)) add(Number(m[1]), Number(m[2]), Number(m[3]));
	for (const m of text.matchAll(POLISH_DMY)) add(Number(m[3]), monthIndex(POLISH_MONTHS, m[2]), Number(m[1]));
	for (const m of text.matchAll(ENGLISH_DMY)) add(Number(m[3]), monthIndex(ENGLISH_MONTHS, m[2]), Number(m[1]));
	for (const m of text.matchAll(ENGLISH_MDY)) add(Number(m[3]), monthIndex(ENGLISH_MONTHS, m[1]), Number(m[2]));

	return dates;
}
