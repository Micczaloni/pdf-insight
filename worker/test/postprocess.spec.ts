import { describe, expect, it } from 'vitest';
import { dedupeOrganizations } from '../src/postprocess';

describe('dedupeOrganizations', () => {
	it('drops a short name that is a prefix of the full legal name', () => {
		expect(dedupeOrganizations(['Nordwave Logistics', 'Nordwave Logistics sp. z o.o.'])).toEqual([
			'Nordwave Logistics sp. z o.o.',
		]);
	});

	it('matches case-insensitively and in any order', () => {
		expect(dedupeOrganizations(['NORDWAVE LOGISTICS SP. Z O.O.', 'nordwave logistics'])).toEqual([
			'NORDWAVE LOGISTICS SP. Z O.O.',
		]);
	});

	it('ignores extra whitespace when comparing', () => {
		expect(dedupeOrganizations(['  Nordwave  Logistics ', 'Nordwave Logistics sp. z o.o.'])).toEqual([
			'Nordwave Logistics sp. z o.o.',
		]);
	});

	it('keeps the first of exact case-insensitive duplicates', () => {
		expect(dedupeOrganizations(['Acme S.A.', 'ACME S.A.', 'Beta sp. z o.o.'])).toEqual(['Acme S.A.', 'Beta sp. z o.o.']);
	});

	it('does not treat a partial word as a prefix', () => {
		expect(dedupeOrganizations(['Nord', 'Nordwave Logistics sp. z o.o.'])).toEqual(['Nord', 'Nordwave Logistics sp. z o.o.']);
	});

	it('keeps unrelated organizations and their order', () => {
		const list = ['Beta sp. z o.o.', 'Acme S.A.', 'Gamma GmbH'];
		expect(dedupeOrganizations(list)).toEqual(list);
	});

	it('handles an empty list', () => {
		expect(dedupeOrganizations([])).toEqual([]);
	});
});
