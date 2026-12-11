import { describe, expect, it } from 'vitest';
import { extractTextDates } from '../src/dates';

const dates = (text: string) => [...extractTextDates(text)].sort();

describe('extractTextDates', () => {
	it('reads DD.MM.YYYY and D.M.YYYY', () => {
		expect(dates('Zawarta 01.09.2025 i aneks 1.9.2026.')).toEqual(['2025-09-01', '2026-09-01']);
	});

	it('reads / and - as separators', () => {
		expect(dates('Termin: 15/03/2026, odbiór 31-12-2026.')).toEqual(['2026-03-15', '2026-12-31']);
	});

	it('does not mix separators in one date', () => {
		expect(dates('Nr 01.09/2025')).toEqual([]);
	});

	it('reads YYYY-MM-DD', () => {
		expect(dates('Data: 2026-03-12')).toEqual(['2026-03-12']);
	});

	it('reads a Polish date with the month in genitive, with or without "r."', () => {
		expect(dates('Warszawa, 12 marca 2026 r. Płatność do 1 września 2026.')).toEqual(['2026-03-12', '2026-09-01']);
	});

	it('reads every Polish month and ignores case', () => {
		const months = [
			'stycznia',
			'lutego',
			'marca',
			'kwietnia',
			'maja',
			'czerwca',
			'lipca',
			'sierpnia',
			'WRZEŚNIA',
			'października',
			'listopada',
			'grudnia',
		];
		const text = months.map((month) => `5 ${month} 2026`).join(', ');
		expect(extractTextDates(text).size).toBe(12);
		expect(extractTextDates(text).has('2026-10-05')).toBe(true);
	});

	it('reads English "D Month YYYY" and "Month D, YYYY"', () => {
		expect(dates('Signed on 3 March 2026, valid until June 30, 2027.')).toEqual(['2026-03-03', '2027-06-30']);
	});

	it('reads English ordinals', () => {
		expect(dates('1st April 2026 and May 2nd, 2026')).toEqual(['2026-04-01', '2026-05-02']);
	});

	it('gives no date for a month without a day', () => {
		expect(dates('Dostępność: wrzesień 2025, październik 2025, September 2025, 09.2025')).toEqual([]);
	});

	it('ignores dates that do not exist in the calendar', () => {
		expect(dates('31.02.2026, 2026-13-01, 30 lutego 2026, 29.02.2027')).toEqual([]);
	});

	it('accepts 29 February in a leap year', () => {
		expect(dates('29.02.2028')).toEqual(['2028-02-29']);
	});

	it('does not read digits that are part of a longer number', () => {
		expect(dates('Konto 112.03.20261')).toEqual([]);
	});
});
