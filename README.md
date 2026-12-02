# TPMDB — The Pedro's Movie Database

A personal, cinematic app to decide what to watch, pick series back up and keep a diary of finished movies and shows.

Both the container and the interface are called **TPMDB**, short for **The Pedro's Movie Database**.

## Run with Docker

1. Copy `.env.example` to `.env` in the project root.
2. Add your TMDB read token to that file: `TMDB_API_TOKEN=your_token`. Without a token, manual entry still works.
3. Start the app:

   ```sh
   docker compose up --build
   ```

4. Open `http://localhost:3000`.

The SQLite database lives in the `tpmdb_data` volume, so it survives recreating the container.

The first run includes a small demo collection. To start empty, set `SEED_DEMO_DATA=false` before the volume is created.

## Monitoring

`docker compose up` also starts Prometheus, Loki, Promtail and Grafana. Open `http://localhost:3001` (user `admin`, password `admin` or whatever you set in `GRAFANA_ADMIN_PASSWORD`) and go to the **TPMDB — Overview** dashboard: requests/sec, p50/p95 latency, 5xx error rate, process memory and live logs from the `tpmdb` container.

## MVP features

- Separate tabs for series and movies.
- Visual watchlist, in-progress series stage and chronological diary.
- Search and import from TMDB, with a manual fallback.
- Progress by season and episode.
- Per-episode ratings and an overall five-star rating.
- Personal notes and dates.
- Drag and drop on desktop and an accessible status picker on mobile.

## Development

```sh
npm install
npm run dev
```

The frontend runs at `http://localhost:5173` and proxies API requests to the server on port 3000.

Checks:

```sh
npm run typecheck
npm test
npm run build
```

## License

[MIT](LICENSE)
