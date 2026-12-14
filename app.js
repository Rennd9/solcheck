"use strict";
const C = window.SolCheckCore;
const CFG = window.SOLCHECK_CONFIG || {};
const RPC = CFG.solanaRpcUrl || "https://api.mainnet-beta.solana.com";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function cg(path) {
  const headers = {};
  if (CFG.coingeckoApiKey) {
    headers[CFG.coingeckoKeyType === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key"] = CFG.coingeckoApiKey;
  }
  const base = CFG.coingeckoKeyType === "pro" && CFG.coingeckoApiKey
    ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";
  const r = await fetch(base + path, { headers });
  if (r.status === 429) throw new Error("CoinGecko rate limit hit (HTTP 429). Wait a minute and retry, or add a free Demo API key in config.js.");
  if (r.status === 404) { const e = new Error("Not found on CoinGecko (HTTP 404)"); e.notFound = true; throw e; }
  if (!r.ok) throw new Error("CoinGecko HTTP " + r.status + ": " + (await r.text()).slice(0, 200));
  return r.json();
}

async function rpc(method, params) {
  const r = await fetch(RPC, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params })
  });
  if (!r.ok) throw new Error("Solana RPC HTTP " + r.status);
  const j = await r.json();
  if (j.error) throw new Error("Solana RPC error: " + JSON.stringify(j.error).slice(0, 200));
  return j.result;
}

function stat(label, value, cls) {
  return `<div class="stat"><span>${esc(label)}</span><b class="${cls || ""}">${esc(value)}</b></div>`;
}

async function checkToken(mint) {
  const out = $("result");
  mint = (mint || "").trim();
  if (!C.isSolanaAddress(mint)) {
    out.innerHTML = `<div class="err">That doesn't look like a Solana address (base58, 32–44 chars). Paste the token's mint address.</div>`;
    return;
  }
  out.innerHTML = "<p>Checking CoinGecko + Solana…</p>";
  const [cgRes, acctRes, supplyRes, largestRes] = await Promise.allSettled([
    cg("/coins/solana/contract/" + mint),
    rpc("getAccountInfo", [mint, { encoding: "base64" }]),
    rpc("getTokenSupply", [mint]),
    rpc("getTokenLargestAccounts", [mint])
  ]);

  let coin = null, cgNote = "";
  if (cgRes.status === "fulfilled") coin = cgRes.value;
  else if (cgRes.reason.notFound) cgNote = "This mint is not listed on CoinGecko. That alone doesn't prove it's a scam — many new tokens aren't listed yet — but you get no independent price/liquidity data.";
  else cgNote = "CoinGecko lookup failed: " + cgRes.reason.message;

  let mintInfo = null, chainNote = "";
  if (acctRes.status === "fulfilled" && acctRes.value && acctRes.value.value) {
    const [b64] = acctRes.value.value.data;
    mintInfo = C.parseMintAccount(b64);
    if (!mintInfo) chainNote = "On-chain account exists but is not a standard SPL mint layout.";
  } else if (acctRes.status === "fulfilled") chainNote = "No on-chain account found for this address on Solana mainnet.";
  else chainNote = "Solana RPC lookup failed: " + acctRes.reason.message;

  const supplyUi = supplyRes.status === "fulfilled" ? supplyRes.value.value.uiAmount : null;
  const top10 = largestRes.status === "fulfilled" ? C.topHolderPct(largestRes.value.value, supplyUi) : null;

  const md = coin && coin.market_data ? coin.market_data : {};
  const tickers = coin && Array.isArray(coin.tickers) ? coin.tickers : [];
  const liquidity = tickers.reduce((s, t) => s + (Number(t.converted_volume && t.converted_volume.usd) || 0), 0) || null;
  const risk = C.riskScore({
    onCoinGecko: !!coin,
    mintAuthorityActive: mintInfo ? mintInfo.mintAuthorityOption === 1 : null,
    freezeAuthorityActive: mintInfo ? mintInfo.freezeAuthorityOption === 1 : null,
    top10Pct: top10,
    liquidityUsd: liquidity,
    change24h: md.price_change_percentage_24h,
    marketCapRank: coin ? coin.market_cap_rank : null
  });

  const change = md.price_change_percentage_24h;
  out.innerHTML = `
    <div class="coinhead">
      ${coin && coin.image ? `<img src="${esc(coin.image.small)}" width="48" height="48" alt="">` : ""}
      <div><h3 style="margin:0">${coin ? esc(coin.name) + " (" + esc((coin.symbol || "").toUpperCase()) + ")" : "Unlisted token"}</h3>
      <span class="note">${esc(mint)}</span></div>
    </div>
    ${cgNote ? `<p class="note">⚠️ ${esc(cgNote)}</p>` : ""}
    ${chainNote ? `<p class="note">⚠️ ${esc(chainNote)}</p>` : ""}
    <div class="grid">
      ${stat("Price (CoinGecko)", C.fmtUsd(md.current_price && md.current_price.usd))}
      ${stat("24h change", C.fmtPct(change), change >= 0 ? "pos" : "neg")}
      ${stat("Market cap", C.fmtUsd(md.market_cap && md.market_cap.usd))}
      ${stat("24h volume", C.fmtUsd(md.total_volume && md.total_volume.usd))}
      ${stat("Market cap rank", coin && coin.market_cap_rank ? "#" + coin.market_cap_rank : "—")}
      ${stat("On-chain supply", supplyUi !== null ? supplyUi.toLocaleString() : "—")}
      ${stat("Decimals", mintInfo ? mintInfo.decimals : "—")}
      ${stat("Mint authority", mintInfo ? (mintInfo.mintAuthorityOption === 1 ? "⚠️ Active" : "✅ Renounced") : "Unknown")}
      ${stat("Freeze authority", mintInfo ? (mintInfo.freezeAuthorityOption === 1 ? "⚠️ Active" : "✅ Renounced") : "Unknown")}
      ${stat("Top-10 holder share", top10 !== null ? top10.toFixed(1) + "%" : "Unknown")}
    </div>
    <p><span class="score">${risk.score}</span> / 100 — <b>${esc(risk.label)}</b></p>
    <div class="bar"><i style="width:${risk.score}%"></i></div>
    <ul>${risk.reasons.map((r) => `<li>${esc(r)}</li>`).join("") || "<li>No risk flags from the checks above.</li>"}</ul>
    <p class="note">Heuristic only, not financial advice. Data: CoinGecko + Solana RPC, fetched live just now.</p>`;
}

async function searchCoins(q) {
  const out = $("searchResults");
  if (!q.trim()) return;
  out.innerHTML = "<p>Searching CoinGecko…</p>";
  try {
    const j = await cg("/search?query=" + encodeURIComponent(q.trim()));
    const coins = (j.coins || []).slice(0, 8);
    if (!coins.length) { out.innerHTML = "<p class='note'>No CoinGecko matches.</p>"; return; }
    out.innerHTML = "<table><tr><th>Coin</th><th>Symbol</th><th>Rank</th><th></th></tr>" +
      coins.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc((c.symbol || "").toUpperCase())}</td>
        <td>${c.market_cap_rank ? "#" + c.market_cap_rank : "—"}</td>
        <td><button class="chip" data-coin="${esc(c.id)}">Solana mint?</button></td></tr>`).join("") + "</table>";
    out.querySelectorAll("[data-coin]").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true; b.textContent = "…";
      try {
        const d = await cg("/coins/" + b.dataset.coin + "?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false");
        const mint = d.platforms && d.platforms.solana;
        if (mint) { $("mint").value = mint; checkToken(mint); }
        else b.textContent = "No Solana mint";
      } catch (e) { b.textContent = "Error"; out.insertAdjacentHTML("beforeend", `<div class="err">${esc(e.message)}</div>`); }
    }));
  } catch (e) { out.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
}

async function walletDigest(addr) {
  const out = $("walletResult");
  addr = (addr || "").trim();
  if (!C.isSolanaAddress(addr)) { out.innerHTML = `<div class="err">That doesn't look like a Solana wallet address.</div>`; return; }
  out.innerHTML = "<p>Reading wallet + SOL price…</p>";
  try {
    const [bal, tokens, price] = await Promise.allSettled([
      rpc("getBalance", [addr]),
      rpc("getTokenAccountsByOwner", [addr, { programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" }, { encoding: "jsonParsed" }]),
      cg("/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true")
    ]);
    if (bal.status === "rejected") throw bal.reason;
    const sol = bal.value.value / 1e9;
    const solUsd = price.status === "fulfilled" ? price.value.solana.usd : null;
    const tokenCount = tokens.status === "fulfilled" ? tokens.value.value.length : null;
    const nonzero = tokens.status === "fulfilled"
      ? tokens.value.value.filter((t) => Number(t.account.data.parsed.info.tokenAmount.uiAmount) > 0).length : null;
    out.innerHTML = `<div class="grid">
      ${stat("SOL balance", sol.toFixed(4) + " SOL")}
      ${stat("SOL value (CoinGecko)", solUsd ? C.fmtUsd(sol * solUsd) : "unavailable")}
      ${stat("SOL price", solUsd ? C.fmtUsd(solUsd) : "unavailable")}
      ${stat("Token accounts", tokenCount === null ? "unavailable" : tokenCount + " (" + nonzero + " non-zero)")}
    </div>
    ${price.status === "rejected" ? `<p class="note">⚠️ ${esc(price.reason.message)}</p>` : ""}
    <p class="note">Read-only digest. Paste any token mint above to check it before swapping.</p>`;
  } catch (e) { out.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
}

async function loadTrending() {
  const out = $("trending");
  try {
    const j = await cg("/search/trending");
    const coins = (j.coins || []).slice(0, 7);
    out.innerHTML = "<table><tr><th>#</th><th>Coin</th><th>Price</th><th>24h</th></tr>" +
      coins.map((c, i) => {
        const it = c.item, ch = it.data && it.data.price_change_percentage_24h && it.data.price_change_percentage_24h.usd;
        return `<tr><td>${i + 1}</td><td>${esc(it.name)} (${esc((it.symbol || "").toUpperCase())})</td>
          <td>${C.fmtUsd(it.data && it.data.price)}</td>
          <td class="${ch >= 0 ? "pos" : "neg"}">${C.fmtPct(ch)}</td></tr>`;
      }).join("") + "</table><p class='note'>Live from CoinGecko /search/trending.</p>";
  } catch (e) { out.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
}

$("checkBtn").addEventListener("click", () => checkToken($("mint").value));
$("mint").addEventListener("keydown", (e) => { if (e.key === "Enter") checkToken($("mint").value); });
$("searchBtn").addEventListener("click", () => searchCoins($("search").value));
$("walletBtn").addEventListener("click", () => walletDigest($("wallet").value));
document.querySelectorAll("[data-mint]").forEach((b) =>
  b.addEventListener("click", () => { $("mint").value = b.dataset.mint; checkToken(b.dataset.mint); }));
loadTrending();
