// Deterministic clean-up of model output, applied in the Worker after the model output is parsed.

const normalise = (name: string): string => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pl');

/** True when `short` is a case-insensitive prefix of `long` that ends at a word boundary. */
function isNamePrefix(short: string, long: string): boolean {
	if (short.length === 0 || short.length >= long.length || !long.startsWith(short)) {
		return false;
	}
	return !/[\p{L}\p{N}]/u.test(long.charAt(short.length));
}

/**
 * Drops an organization whose name is a case-insensitive prefix of another one in the list
 * ("Nordwave Logistics" next to "Nordwave Logistics sp. z o.o."), and exact case-insensitive duplicates.
 * The prefix must end at a word boundary, so "Nord" is not swallowed by "Nordwave". Order is kept.
 */
export function dedupeOrganizations(organizations: readonly string[]): string[] {
	const normalised = organizations.map(normalise);
	const seen = new Set<string>();
	const result: string[] = [];
	organizations.forEach((name, index) => {
		const key = normalised[index];
		if (seen.has(key) || normalised.some((other) => isNamePrefix(key, other))) {
			return;
		}
		seen.add(key);
		result.push(name);
	});
	return result;
}
