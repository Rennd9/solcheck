// Copy to config.js and fill in if you have keys. Both are optional:
// the app works keyless against CoinGecko's public API (rate-limited)
// and the public Solana RPC. Never commit a real key to a public repo.
window.SOLCHECK_CONFIG = {
  coingeckoApiKey: "", // optional CoinGecko Demo/Pro key
  coingeckoKeyType: "demo", // "demo" (x-cg-demo-api-key) or "pro" (x-cg-pro-api-key)
  solanaRpcUrl: "https://api.mainnet-beta.solana.com"
};
