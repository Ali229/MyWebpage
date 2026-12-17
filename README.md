# MyWebpage

Source for [alinaeem.com](https://alinaeem.com): a personal portfolio plus a movie and TV tracker, built with Angular 21. The `reqarr/` folder holds a small Node service that sends download requests from the site to a self-hosted media stack.

## What's in here

| Path | What it is |
| --- | --- |
| `src/app/` | Angular app (standalone components, lazy-loaded routes) |
| `src/app/config/` | API and Firebase config (real file is gitignored) |
| `src/environments/` | Dev and prod settings, including the Reqarr base URL |
| `reqarr/` | Reqarr, a Node/Express service for admin download requests |
| `tools/generate_resume.py` | Builds `src/assets/resume.pdf` |
| `AGENTS.md` | Release and deploy rules |
| `SECURITY_REVIEW.md` | Dependency security review notes |

### Portfolio

Pages: home, projects, employment, education and contact.

### Movie and TV app

- Search, browse popular titles and view details, using TMDB, OMDb and RapidAPI (IMDb data).
- Sign in with Firebase Auth. Watchlist, lovelist and settings are saved in Firestore and need a signed-in user.
- An admin-only commands page and download buttons call Reqarr.

### Reqarr

An Express service (`reqarr/server.js`) that:

- Accepts `POST /download/movie`, `/download/tv` and `/download/status` (also under a `/reqarr/` prefix).
- Checks a Firebase ID token and allows only the admin email in `DOWNLOAD_ADMIN_EMAIL`.
- Adds titles to Radarr or Sonarr and reports download progress. Requests are rate limited.
- Serves `GET /health`, plus a status dashboard (`/`, `/status`) that answers only local requests.

It reads its settings from environment variables:

| Variable | Purpose |
| --- | --- |
| `PORT` | Listen port (default `3001`) |
| `FIREBASE_PROJECT_ID` | Firebase project used to verify ID tokens |
| `DOWNLOAD_ADMIN_EMAIL` | The only account allowed to request downloads |
| `RADARR_URL`, `RADARR_API_KEY` | Radarr (movies) |
| `SONARR_URL`, `SONARR_API_KEY` | Sonarr (TV) |
| `PROWLARR_URL`, `PROWLARR_API_KEY` | Prowlarr (status only) |
| `QBITTORRENT_URL` | qBittorrent (status only) |
| `PLEX_URL`, `GLUETUN_URL`, `HOME_ASSISTANT_URL`, `WEBSITE_URL` | Optional, for the status dashboard |

Run its tests with `cd reqarr && npm ci && npm test`.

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

The Reqarr URL comes from `src/environments/`: the prod build uses `/reqarr` (proxied by nginx), and dev points to a LAN address.

## Develop, test and build

| Command | What it does |
| --- | --- |
| `npm start` | Dev server at http://localhost:4200, opens a browser |
| `npm test` | Angular unit tests |
| `npm run build` | Production build to `dist/MyWebpage` |
| `npm run build:dev` | Development build |

## Deploy

Deploys are manual over SSH to the host alias `berry`. There is no CI deploy. Full rules are in [AGENTS.md](AGENTS.md).

### Frontend

1. `npm run build` and confirm `dist/MyWebpage/index.html` exists.
2. Copy `dist/MyWebpage` to a staging folder on `berry`.
3. Empty `/var/www/html` (keep the folder), then copy the staging contents in. This drops old hashed bundles.
4. Set folders to `755` and files to `644` under `/var/www/html`.
5. Check that the deployed asset names match the build, and that https://alinaeem.com/ and https://www.alinaeem.com/ return `200`.

### Reqarr

1. Copy the repo's `reqarr/` files through a staging folder to `/opt/media-stack/reqarr` on `berry`. Keep deploy-only files such as its `Dockerfile`.
2. Run `cd /opt/media-stack && docker compose up -d --build reqarr`.
3. Check `docker compose ps reqarr` and recent logs for startup errors.

Stop at the first failed step and leave the live site as it is.

## License

[MIT](LICENSE)
