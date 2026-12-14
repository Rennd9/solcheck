// SolCheck core logic — pure functions, testable in Node and browser.
(function (global) {
  "use strict";

  var BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

  function isSolanaAddress(s) {
    return typeof s === "string" && BASE58_RE.test(s.trim());
  }

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    if (Math.abs(n) >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (Math.abs(n) >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
    if (Math.abs(n) >= 1e3) return "$" + (n / 1e3).toFixed(2) + "K";
    if (Math.abs(n) >= 1) return "$" + n.toFixed(2);
    if (n === 0) return "$0";
    return "$" + n.toPrecision(3);
  }

  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return (n >= 0 ? "+" : "") + n.toFixed(2) + "%";
  }

  // Transparent heuristic risk score 0 (safer) .. 100 (riskier).
  // Inputs are real observed fields; missing data adds uncertainty points
  // and is reported, never silently treated as safe.
  function riskScore(input) {
    var score = 0;
    var reasons = [];
    var i = input || {};

    if (i.onCoinGecko === false) {
      score += 30;
      reasons.push("Not listed on CoinGecko — no independent market data (+30)");
    }
    if (i.mintAuthorityActive === true) {
      score += 25;
      reasons.push("Mint authority still active — supply can be inflated (+25)");
    } else if (i.mintAuthorityActive === null || i.mintAuthorityActive === undefined) {
      score += 8;
      reasons.push("Mint authority unknown (+8)");
    }
    if (i.freezeAuthorityActive === true) {
      score += 15;
      reasons.push("Freeze authority still active — balances can be frozen (+15)");
    }
    if (typeof i.top10Pct === "number") {
      if (i.top10Pct > 80) { score += 20; reasons.push("Top 10 holders own >80% of supply (+20)"); }
      else if (i.top10Pct > 50) { score += 12; reasons.push("Top 10 holders own >50% of supply (+12)"); }
      else if (i.top10Pct > 30) { score += 5; reasons.push("Top 10 holders own >30% of supply (+5)"); }
    } else {
      score += 5;
      reasons.push("Holder concentration unknown (+5)");
    }
    if (typeof i.liquidityUsd === "number") {
      if (i.liquidityUsd < 10000) { score += 15; reasons.push("Very low reported liquidity (<$10K) (+15)"); }
      else if (i.liquidityUsd < 100000) { score += 7; reasons.push("Low reported liquidity (<$100K) (+7)"); }
    }
    if (typeof i.change24h === "number" && Math.abs(i.change24h) > 50) {
      score += 8;
      reasons.push("Extreme 24h price move (>50%) (+8)");
    }
    if (typeof i.marketCapRank === "number" && i.marketCapRank > 0 && i.marketCapRank <= 100) {
      score -= 10;
      reasons.push("Top-100 market cap on CoinGecko (−10)");
    }
    score = Math.max(0, Math.min(100, score));
    var label = score < 25 ? "Lower risk" : score < 50 ? "Moderate risk" : score < 75 ? "High risk" : "Very high risk";
    return { score: score, label: label, reasons: reasons };
  }

  // Parse SPL mint account (82 bytes, base64) -> authorities + decimals + supply.
  function parseMintAccount(base64) {
    var bin;
    if (typeof atob === "function") bin = atob(base64);
    else bin = Buffer.from(base64, "base64").toString("binary");
    if (bin.length < 82) return null;
    function u32le(off) {
      return (bin.charCodeAt(off) | (bin.charCodeAt(off + 1) << 8) |
        (bin.charCodeAt(off + 2) << 16) | (bin.charCodeAt(off + 3) << 24)) >>> 0;
    }
    function u64le(off) {
      var lo = u32le(off), hi = u32le(off + 4);
      return hi * 4294967296 + lo;
    }
    return {
      mintAuthorityOption: u32le(0),          // 0 = renounced
      supplyRaw: u64le(36),
      decimals: bin.charCodeAt(44),
      isInitialized: bin.charCodeAt(45) === 1,
      freezeAuthorityOption: u32le(46)         // 0 = renounced
    };
  }

  function topHolderPct(largestAccounts, totalSupplyUi) {
    if (!Array.isArray(largestAccounts) || !totalSupplyUi) return null;
    var sum = 0;
    largestAccounts.slice(0, 10).forEach(function (a) { sum += Number(a.uiAmount || 0); });
    return (sum / totalSupplyUi) * 100;
  }

  var api = { isSolanaAddress: isSolanaAddress, fmtUsd: fmtUsd, fmtPct: fmtPct,
    riskScore: riskScore, parseMintAccount: parseMintAccount, topHolderPct: topHolderPct };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.SolCheckCore = api;
})(typeof window !== "undefined" ? window : globalThis);
