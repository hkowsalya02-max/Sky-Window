# Sky Window

An original **Find the Leak** mission project. It combines NASA EPIC's latest available Earth imagery metadata with Open-Meteo's forecast for six Indian cities. The app highlights the evening hour with the lowest combined cloud cover and rain probability.

## Run locally

Use Node.js 22 or newer. There are no third-party dependencies.

```bash
npm install
npm run build
npm test
npm start
```

Open http://localhost:3000. The default uses NASA's shared public demo credential from the **server only**, which has strict shared rate limits. For reliable live access, obtain your own free developer key at https://api.nasa.gov/ and create `.env.local` from `.env.example`. Set `NASA_API_KEY` in that private file; never commit or share it.

## Deploy on Vercel

1. Sign in at https://vercel.com/new and import the Sky-Window GitHub repository.
2. Choose the **Other** framework preset. Root directory: repository root. The checked-in Vercel configuration sets the build command and static output directory; the serverless function lives in `api/sky.js`.
3. In Environment Variables add `NASA_API_KEY` privately (without a public prefix). Open-Meteo's free noncommercial API requires no key.
4. Deploy. Open the production URL and confirm both sources return data. Click **Request Inspector → Run leak check**. Open DevTools Network and inspect the same-origin `/api/sky` response.

## Secure request flow

Browser → own Vercel function → NASA EPIC and Open-Meteo → allowlisted JSON fields → browser.

- Real API metadata includes status, measured response latency, upstream JSON size and selected browser data size (excluding inspector overhead).
- NASA credentials exist only in the server environment or the server's limited demo fallback. Open-Meteo does not require a key. The public NASA archive image has no credential.
- No raw API error, header, upstream URL with credential, or full upstream JSON is sent to the browser.
- All inputs are allowlisted; redirects are rejected, requests time out, and responses are filtered. Short per-process caching and concurrent request deduplication reduce provider traffic.
- The backend rejects any projected response that contains the exact configured key. The browser checks response text, HTML, JavaScript and CSS for common credential patterns and observes direct API calls. This is a diagnostic, not a comprehensive security audit.
- NASA imagery may be historical. The capture timestamp is displayed. Evening estimates are heuristics rather than guarantees of visibility.

## Validation

`npm test` runs eight deterministic tests with mocked upstream responses, including simulated credential leakage, malformed payloads, network failures, partial outages, invalid city input and public asset scanning. Live provider availability and production deployment must be verified separately.

API documentation: [NASA EPIC](https://epic.gsfc.nasa.gov/about/api), [NASA developer keys](https://api.nasa.gov/), [Open-Meteo](https://open-meteo.com/en/docs), [Vercel functions](https://vercel.com/docs/functions).
