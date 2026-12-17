# MyWebpage

Source for [alinaeem.com](https://alinaeem.com): a personal portfolio plus a movie and TV tracker, built with Angular 21.

## What's in here

| Path | What it is |
| --- | --- |
| `src/app/` | Angular app (standalone components, lazy-loaded routes) |
| `src/app/config/` | API and Firebase config (real file is gitignored) |
| `src/environments/` | Dev and prod settings |
| `tools/generate_resume.py` | Builds `src/assets/resume.pdf` |
| `AGENTS.md` | Release and deploy rules |
| `SECURITY_REVIEW.md` | Dependency security review notes |

### Portfolio

Pages: home, projects, employment, education and contact.

### Movie and TV app

- Search, browse popular titles and view details, using TMDB, OMDb and RapidAPI (IMDb data).
- Sign in with Firebase Auth. Watchlist, lovelist and settings are saved in Firestore and need a signed-in user.

## Setup

Needs Node.js 20.19+, 22.12+ or 24 (the versions Angular 21 supports) and npm.

```bash
npm ci
cp src/app/config/api.config.example.ts src/app/config/api.config.ts
```

Then fill in `src/app/config/api.config.ts`. It is gitignored, so never commit it. The build fails without it.

```ts
export const apiConfig = {
    tmdbApiKey: 'YOUR_TMDB_API_KEY',
    omdbApiKey: 'YOUR_OMDB_API_KEY',
    rapidApiKey: 'YOUR_RAPIDAPI_KEY',
    rapidApiHosts: {
        imdb232: 'imdb232.p.rapidapi.com',
        moviesDatabase: 'moviesdatabase.p.rapidapi.com'
    }
};

export const firebaseProjectConfig = {
    apiKey: 'YOUR_FIREBASE_API_KEY',
    authDomain: 'YOUR_FIREBASE_AUTH_DOMAIN',
    databaseURL: 'YOUR_FIREBASE_DATABASE_URL',
    projectId: 'YOUR_FIREBASE_PROJECT_ID',
    storageBucket: 'YOUR_FIREBASE_STORAGE_BUCKET',
    messagingSenderId: 'YOUR_FIREBASE_MESSAGING_SENDER_ID',
    appId: 'YOUR_FIREBASE_APP_ID',
    measurementId: 'YOUR_FIREBASE_MEASUREMENT_ID'
};
```

## Develop, test and build

| Command | What it does |
| --- | --- |
| `npm start` | Dev server at http://localhost:4200, opens a browser |
| `npm test` | Angular unit tests |
| `npm run build` | Production build to `dist/MyWebpage` |
| `npm run build:dev` | Development build |

## Deploy

Deploys are manual over SSH to the host alias `berry`. There is no CI deploy. Full rules are in [AGENTS.md](AGENTS.md).

1. `npm run build` and confirm `dist/MyWebpage/index.html` exists.
2. Copy `dist/MyWebpage` to a staging folder on `berry`.
3. Empty `/var/www/html` (keep the folder), then copy the staging contents in. This drops old hashed bundles.
4. Set folders to `755` and files to `644` under `/var/www/html`.
5. Check that the deployed asset names match the build, and that https://alinaeem.com/ and https://www.alinaeem.com/ return `200`.

Stop at the first failed step and leave the live site as it is.

## License

[MIT](LICENSE)
