/**
 * Helpers that make title search forgiving.
 *
 * TMDB's API search has no typo tolerance: "clay face", "intersteller" or
 * "braking bad" return nothing. It does match word prefixes, so we retry with
 * rewritten queries (joined words, trimmed words, single words) and re-rank
 * whatever comes back by how close each title is to what the user typed.
 */

const STOP_WORDS = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'on', 'to', 'for', 'at', 'by', 'with']);
const YEAR_PATTERN = /^(19|20)\d{2}$/;

export const MAX_FALLBACK_QUERIES = 6;
export const GOOD_MATCH_SIMILARITY = 0.75;
export const WEAK_MATCH_SIMILARITY = 0.5;

export interface ParsedSearchQuery {
    /** Lowercased, punctuation removed, year removed. */
    normalized: string;
    words: string[];
    year: number | null;
}

export function normalizeSearchText(value: string): string {
    return (value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/['\u2019]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim()
        .replace(/\s+/g, ' ');
}

export function parseSearchQuery(query: string): ParsedSearchQuery {
    let words = normalizeSearchText(query).split(' ').filter(Boolean);
    let year: number | null = null;

    // A trailing year ("Clayface 2026") is a hint, not part of the title.
    if (words.length > 1 && YEAR_PATTERN.test(words[words.length - 1])) {
        year = Number(words[words.length - 1]);
        words = words.slice(0, -1);
    }

    return {normalized: words.join(' '), words, year};
}

function truncateWord(word: string): string {
    if (word.length <= 4) {
        return word;
    }
    return word.slice(0, Math.max(4, Math.ceil(word.length * 0.55)));
}

/**
 * Rewritten queries to try, in order, when the original returns nothing useful.
 * Never includes the original query itself.
 */
export function buildFallbackQueries(query: string, max = MAX_FALLBACK_QUERIES): string[] {
    const original = (query || '').trim().toLowerCase();
    const {normalized, words} = parseSearchQuery(query);
    const candidates: string[] = [];

    const add = (candidate: string) => {
        const value = candidate.trim();
        if (value.length >= 2 && value !== original && !candidates.includes(value)) {
            candidates.push(value);
        }
    };

    if (!normalized) {
        return [];
    }

    // 1. Punctuation and year removed: "Clayface (2026)" -> "clayface", "clay-face" -> "clay face".
    add(normalized);

    // 2. Words joined: "clay face" -> "clayface".
    if (words.length > 1) {
        add(words.join(''));
    }

    // 3. Every word cut to its start, since TMDB matches prefixes: "intersteller" -> "interst".
    add(words.map(truncateWord).join(' '));

    // 4. Joined then cut: "clay fase" -> "clayf".
    if (words.length > 1) {
        add(truncateWord(words.join('')));
    }

    // 5. Single words, longest first: "braking bad" -> "braking", "bad".
    const singleWords = words
        .filter(word => word.length >= 3 && !STOP_WORDS.has(word))
        .sort((a, b) => b.length - a.length);
    if (singleWords.length > 1) {
        singleWords.forEach(word => add(word));
    }

    // 6. A single word cut further down, as a last resort.
    if (words.length === 1 && words[0].length > 5) {
        add(words[0].slice(0, Math.ceil(words[0].length / 2)));
    }

    return candidates.slice(0, max);
}

function bigrams(value: string): Map<string, number> {
    const grams = new Map<string, number>();
    for (let i = 0; i < value.length - 1; i++) {
        const gram = value.slice(i, i + 2);
        grams.set(gram, (grams.get(gram) || 0) + 1);
    }
    return grams;
}

function diceCoefficient(a: string, b: string): number {
    if (!a || !b) {
        return 0;
    }
    if (a === b) {
        return 1;
    }
    if (a.length < 2 || b.length < 2) {
        return 0;
    }
    const gramsA = bigrams(a);
    const gramsB = bigrams(b);
    let overlap = 0;
    gramsA.forEach((count, gram) => {
        overlap += Math.min(count, gramsB.get(gram) || 0);
    });
    return (2 * overlap) / (a.length - 1 + b.length - 1);
}

/**
 * 0..1 closeness of a title to the query, ignoring case, punctuation and spacing.
 * Also compares against the start of the title so "godfather" scores well
 * against "The Godfather Part II".
 */
export function titleSimilarity(query: string, title: string): number {
    const q = parseSearchQuery(query).normalized.replace(/ /g, '');
    const normalizedTitle = normalizeSearchText(title);
    const t = normalizedTitle.replace(/ /g, '');
    if (!q || !t) {
        return 0;
    }

    const withoutArticle = normalizedTitle.replace(/^(the|a|an) /, '').replace(/ /g, '');
    const prefixLength = q.length + 2;
    return Math.max(
        diceCoefficient(q, t),
        diceCoefficient(q, withoutArticle),
        diceCoefficient(q, t.slice(0, prefixLength)),
        diceCoefficient(q, withoutArticle.slice(0, prefixLength))
    );
}

export interface RankableResult {
    title?: string;
    name?: string;
    release_date?: string;
    first_air_date?: string;
    vote_count?: number;
}

export function rankScore(query: string, result: RankableResult): number {
    const {year} = parseSearchQuery(query);
    const similarity = titleSimilarity(query, result.title || result.name || '');
    const votes = Number(result.vote_count) || 0;
    const popularity = Math.min(Math.log10(votes + 1) / 4, 1);
    const date = result.release_date || result.first_air_date || '';
    const yearBonus = year && date.startsWith(String(year)) ? 0.15 : 0;
    return similarity + popularity * 0.25 + yearBonus;
}

export function rankResults<T extends RankableResult>(query: string, results: T[]): T[] {
    return results
        .map((result, index) => ({result, index, score: rankScore(query, result)}))
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .map(entry => entry.result);
}

export function bestSimilarity(query: string, results: RankableResult[]): number {
    return results.reduce(
        (best, result) => Math.max(best, titleSimilarity(query, result.title || result.name || '')),
        0
    );
}
