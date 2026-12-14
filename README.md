# SolCheck — Solana Pre-Swap Token Checker

![SolCheck logo](assets/logo.png)

Paste a Solana token mint **before you swap** and get, in one screen:

- **CoinGecko market data** — price, 24h change, market cap, volume, rank
- **On-chain safety data from Solana** — mint authority, freeze authority,
  supply, decimals, top-10 holder concentration
- **A transparent risk score (0–100)** with every reason spelled out
- **Wallet digest** — SOL balance valued with the live CoinGecko SOL price,
  plus token-account count (read-only, any public address)
- **Trending coins** live from CoinGecko

Built for the Superteam **Long Tail Consumer Apps** track. Long-tail Solana
tokens are where retail users get hurt: copycat mints, active mint authority,
frozen balances, and five wallets owning the whole supply. SolCheck puts the
checks a careful trader does manually into one paste-and-read screen.

## Live demo

<!-- TODO (owner): replace with the deployed URL, e.g. GitHub Pages / Vercel / Netlify -->
**Demo:** _add deployed URL here_

## Run locally

No build step, no dependencies. Any static server works:

```bash
git clone <your-repo-url>
cd long-tail-consumer-app
python3 -m http.server 8000
# open http://localhost:8000
```

Tests (Node, no install needed):

```bash
node tests/core.test.js
```

## Configuration

The app works **keyless** out of the box against CoinGecko's public API and
the public Solana RPC. Both are rate-limited, and the UI shows rate-limit and
other API errors honestly instead of inventing data.

Optional: copy `config.example.js` to `config.js` (git-ignored) and add a
free CoinGecko Demo API key and/or your own Solana RPC URL for higher limits.
`.env.example` documents the same values for server-wrapped deployments.
Never commit a real key.

Note: the public Solana RPC frequently rate-limits
`getTokenLargestAccounts` (HTTP 429). When that happens SolCheck shows holder
concentration as **Unknown** and adds uncertainty points to the score rather
than pretending the token is dispersed. A dedicated RPC URL in `config.js`
fixes this.

## How CoinGecko API is used

CoinGecko is the core market-data source; every price/market figure in the
app comes from it, fetched live in the browser:

| Endpoint | Where it's used |
|---|---|
| `GET /coins/solana/contract/{mint}` | Token checker: resolves a pasted Solana mint to the CoinGecko coin, price, 24h change, market cap, volume, rank, tickers (liquidity proxy). A 404 is surfaced as "not listed on CoinGecko" and feeds the risk score. |
| `GET /search?query=` | Search by name/symbol when the user doesn't have the mint. |
| `GET /coins/{id}` | Resolves a search result to its Solana platform mint address, then runs the full check. |
| `GET /simple/price?ids=solana` | Wallet digest: values the on-chain SOL balance in USD. |
| `GET /search/trending` | Trending-coins panel on the home screen. |

Optional Demo/Pro API keys are sent as `x-cg-demo-api-key` /
`x-cg-pro-api-key` headers when configured. HTTP 429 and other errors are
shown to the user verbatim.

**Attribution:** Market data by [CoinGecko](https://www.coingecko.com) —
shown in the app footer and here, per CoinGecko API terms.

## Solana integration

Read-only JSON-RPC against Solana mainnet (no wallet connection, no signing,
no seed phrase ever requested):

- `getAccountInfo` — parses the SPL mint account layout directly
  (mint/freeze authority options, supply, decimals)
- `getTokenSupply` — on-chain supply
- `getTokenLargestAccounts` — top-10 holder concentration
- `getBalance` + `getTokenAccountsByOwner` — wallet digest

## Risk score

Transparent heuristic, not financial advice: not on CoinGecko +30 · mint
authority active +25 · freeze authority active +15 · top-10 holders >80% +20
(>50% +12, >30% +5) · liquidity <$10K +15 (<$100K +7) · extreme 24h move +8 ·
top-100 market cap −10. Unknown data adds uncertainty points and is labeled
unknown. Every point is listed under the score in the UI.

## Project structure

```
index.html          single-page app shell
styles.css          styling
app.js              CoinGecko + Solana RPC calls, rendering
core.js             pure logic (address validation, risk score, mint parsing)
config.example.js   optional API key / RPC config template
assets/logo.png     project logo (1024×1024)
tests/core.test.js  Node unit tests, no dependencies
DEMO_VIDEO.md       demo video script/storyboard (≤3 min)
```

## Roadmap

- Token-2022 mint parsing and extension flags (transfer fees, hooks)
- LP lock / pool-age checks via DEX data
- Shareable check links and a Telegram/Discord bot wrapper
- Watchlist with CoinGecko price alerts

## License

MIT
