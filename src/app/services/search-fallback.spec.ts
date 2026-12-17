import {buildFallbackQueries, parseSearchQuery, rankResults, titleSimilarity} from './search-fallback';

describe('search-fallback', () => {
    it('joins split words so "clay face" can find Clayface', () => {
        expect(buildFallbackQueries('clay face')).toContain('clayface');
    });

    it('treats hyphens and punctuation as spaces', () => {
        const queries = buildFallbackQueries('Clay-Face');
        expect(queries[0]).toBe('clay face');
        expect(queries).toContain('clayface');
    });

    it('drops a trailing year from the query but keeps it as a hint', () => {
        expect(parseSearchQuery('Clayface 2026')).toEqual({normalized: 'clayface', words: ['clayface'], year: 2026});
        expect(buildFallbackQueries('Clayface 2026')[0]).toBe('clayface');
    });

    it('does not treat a title that is only a year as a year hint', () => {
        expect(parseSearchQuery('1917').year).toBeNull();
    });

    it('cuts misspelled words down to their start', () => {
        expect(buildFallbackQueries('intersteller')).toContain('interst');
        expect(buildFallbackQueries('the godfathr')).toContain('the godfa');
    });

    it('tries single words, skipping stop words', () => {
        const queries = buildFallbackQueries('the braking bad');
        expect(queries).toContain('bad');
        expect(queries).toContain('braking');
        expect(queries).not.toContain('the');
    });

    it('never repeats the original query and caps the number of retries', () => {
        const queries = buildFallbackQueries('a very long misspelled movie title here', 6);
        expect(queries.length).toBeLessThanOrEqual(6);
        expect(new Set(queries).size).toBe(queries.length);
        expect(queries).not.toContain('a very long misspelled movie title here');
    });

    it('returns nothing for an empty query', () => {
        expect(buildFallbackQueries('   ')).toEqual([]);
    });

    it('scores spacing and typo variants as close matches', () => {
        expect(titleSimilarity('clay face', 'Clayface')).toBe(1);
        expect(titleSimilarity('braking bad', 'Breaking Bad')).toBeGreaterThan(0.75);
        expect(titleSimilarity('intersteller', 'Interstellar')).toBeGreaterThan(0.75);
        expect(titleSimilarity('godfathr', 'The Godfather Part II')).toBeGreaterThanOrEqual(0.75);
        expect(titleSimilarity('braking bad', 'Bad Monkey')).toBeLessThan(0.5);
    });

    it('ranks the closest title first, ahead of more popular weak matches', () => {
        const ranked = rankResults('braking bad', [
            {name: 'Bad Monkey', vote_count: 9000},
            {name: 'Bad Day', vote_count: 500},
            {name: 'Breaking Bad', vote_count: 15000}
        ]);
        expect(ranked[0].name).toBe('Breaking Bad');
    });

    it('prefers the release from the year the user typed', () => {
        const ranked = rankResults('dune 2021', [
            {title: 'Dune', release_date: '1984-12-14', vote_count: 3000},
            {title: 'Dune', release_date: '2021-09-15', vote_count: 3000}
        ]);
        expect(ranked[0].release_date).toBe('2021-09-15');
    });
});
