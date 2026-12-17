import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {TitleService} from './title.service';

describe('MovieServiceService', () => {
    beforeEach(() => TestBed.configureTestingModule({
        providers: [provideHttpClient()]
    }));

    it('should be created', () => {
        const service: TitleService = TestBed.inject(TitleService);
        expect(service).toBeTruthy();
    });

    it('prefers a real trailer over game crossover videos', () => {
        const service: TitleService = TestBed.inject(TitleService);
        const trailerUrl = service.getTrailer({
            title: 'Shelter',
            videos: {
                results: [
                    {
                        name: 'Become The Shelter Fortnite Gameplay Trailer',
                        key: 'game123',
                        site: 'YouTube',
                        type: 'Featurette',
                        official: true
                    },
                    {
                        name: 'Official Trailer',
                        key: 'movie456',
                        site: 'YouTube',
                        type: 'Trailer',
                        official: true
                    }
                ]
            }
        }, 'movie');

        expect(trailerUrl).toBe('https://www.youtube.com/watch?v=movie456');
    });

    it('falls back to a media-specific YouTube search when no videos are available', () => {
        const service: TitleService = TestBed.inject(TitleService);
        const trailerUrl = service.getTrailer({
            title: 'Some Title',
            videos: {
                results: []
            }
        }, 'movie');

        expect(trailerUrl).toBe('https://www.youtube.com/results?search_query=Some%20Title%20movie%20official%20trailer');
    });

    it('picks a non-empty US movie certification when early US entries are blank', () => {
        const service: TitleService = TestBed.inject(TitleService);
        const certification = service.getCertification({
            release_dates: {
                results: [
                    {
                        iso_3166_1: 'US',
                        release_dates: [
                            {certification: '', type: 1},
                            {certification: 'PG-13', type: 3}
                        ]
                    }
                ]
            }
        }, 'movie');

        expect(certification).toBe('PG-13');
    });

    it('picks a non-empty US TV rating when US entry has whitespace or empty values', () => {
        const service: TitleService = TestBed.inject(TitleService);
        const certification = service.getCertification({
            content_ratings: {
                results: [
                    {iso_3166_1: 'US', rating: '   '},
                    {iso_3166_1: 'US', rating: 'TV-MA'}
                ]
            }
        }, 'tv');

        expect(certification).toBe('TV-MA');
    });

    it('falls back to preferred non-US movie certification and marks country when US is unavailable', () => {
        const service: TitleService = TestBed.inject(TitleService);
        const certification = service.getCertification({
            release_dates: {
                results: [
                    {
                        iso_3166_1: 'GB',
                        release_dates: [
                            {certification: '15', type: 3}
                        ]
                    },
                    {
                        iso_3166_1: 'CA',
                        release_dates: [
                            {certification: '14A', type: 3}
                        ]
                    }
                ]
            }
        }, 'movie');

        expect(certification).toBe('14A (CA)');
    });

    it('falls back to non-US TV rating and marks country when US is unavailable', () => {
        const service: TitleService = TestBed.inject(TitleService);
        const certification = service.getCertification({
            content_ratings: {
                results: [
                    {iso_3166_1: 'GB', rating: '15'},
                    {iso_3166_1: 'KR', rating: '18'}
                ]
            }
        }, 'tv');

        expect(certification).toBe('15 (GB)');
    });

    it('uses episode runtime when tv runtime is unavailable', () => {
        const service: TitleService = TestBed.inject(TitleService);
        const runtimeText = service.getRuntime({
            episode_run_time: [48]
        });

        expect(runtimeText).toBe('48min');
    });

    it('returns an empty runtime string when runtime is missing', () => {
        const service: TitleService = TestBed.inject(TitleService);
        const runtimeText = service.getRuntime({});

        expect(runtimeText).toBe('');
    });

    describe('forgiving search', () => {
        let service: TitleService;
        let httpMock: HttpTestingController;

        const flushTick = () => new Promise(resolve => setTimeout(resolve));

        const respondTo = (respond: (path: string, query: string) => any[]) => {
            httpMock.match(() => true).forEach(request => {
                const url = new URL(request.request.urlWithParams);
                request.flush({results: respond(url.pathname, url.searchParams.get('query') || '')});
            });
        };

        const drain = async (respond: (path: string, query: string) => any[]) => {
            for (let i = 0; i < 20; i++) {
                await flushTick();
                respondTo(respond);
            }
        };

        beforeEach(() => {
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({
                providers: [provideHttpClient(), provideHttpClientTesting()]
            });
            service = TestBed.inject(TitleService);
            httpMock = TestBed.inject(HttpTestingController);
        });

        it('finds Clayface when the user types "clay face" and keeps loading until done', async () => {
            const clayface = {id: 1, title: 'Clayface', media_type: 'movie', vote_count: 50, release_date: '2026-09-11'};
            service.title = 'clay face';
            const done = service.multiSearch();

            await flushTick();
            respondTo(() => []);
            expect(service.searchResultsLoading).toBeTrue();
            expect(service.searchResultsError).toBeFalse();

            await drain((path, query) => path.endsWith('/search/multi') && query === 'clayface' ? [clayface] : []);
            await done;

            expect(service.searchResultsLoading).toBeFalse();
            expect(service.searchResultsError).toBeFalse();
            expect(service.searchMovieResults.map(item => item.title)).toEqual(['Clayface']);
            expect(service.searchResultsCorrectedQuery).toBe('clayface');
            expect(service.searchResultsType).toBe('movie');
        });

        it('only reports no results after every fallback has come back empty', async () => {
            service.title = 'zzqxv qqzzv';
            const done = service.multiSearch();
            await drain(() => []);
            await done;

            expect(service.searchResultsLoading).toBeFalse();
            expect(service.searchResultsError).toBeTrue();
            expect(service.searchResultsCorrectedQuery).toBe('');
        });

        it('does not run fallbacks when the original search already works', async () => {
            service.title = 'breaking bad';
            const done = service.multiSearch();
            await flushTick();
            const requests = httpMock.match(() => true);
            expect(requests.length).toBe(3);
            requests.forEach(request => {
                const isTv = request.request.urlWithParams.includes('/search/tv');
                request.flush({results: isTv ? [{id: 2, name: 'Breaking Bad', vote_count: 15000}] : []});
            });
            await done;
            await flushTick();
            httpMock.expectNone(() => true);

            expect(service.searchTvResults.map(item => item.name)).toEqual(['Breaking Bad']);
            expect(service.searchResultsCorrectedQuery).toBe('');
        });

        it('ignores a slower earlier search once a newer one has started', async () => {
            service.title = 'clay face';
            const first = service.multiSearch();
            service.clearSearchResults();
            await drain((path, query) => query === 'clayface' ? [{id: 1, title: 'Clayface', media_type: 'movie'}] : []);
            await first;

            expect(service.searchMovieResults).toEqual([]);
            expect(service.searchResultsActive).toBeFalse();
        });
    });
});

