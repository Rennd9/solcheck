const assert = require("assert");
const C = require("../core.js");

assert.strictEqual(C.isSolanaAddress("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"), true);
assert.strictEqual(C.isSolanaAddress("0x1234"), false);
assert.strictEqual(C.isSolanaAddress(""), false);
assert.strictEqual(C.fmtUsd(1234567), "$1.23M");
assert.strictEqual(C.fmtUsd(null), "—");
assert.strictEqual(C.fmtPct(-2.5), "-2.50%");

// Established token: listed, authorities renounced, dispersed holders.
let r = C.riskScore({ onCoinGecko: true, mintAuthorityActive: false, freezeAuthorityActive: false,
  top10Pct: 20, liquidityUsd: 5e6, change24h: 2, marketCapRank: 5 });
assert.strictEqual(r.score, 0, JSON.stringify(r));

// Sketchy token: unlisted, mint+freeze active, concentrated.
r = C.riskScore({ onCoinGecko: false, mintAuthorityActive: true, freezeAuthorityActive: true,
  top10Pct: 90, liquidityUsd: 500, change24h: 120 });
assert.ok(r.score >= 75, JSON.stringify(r));
assert.strictEqual(r.label, "Very high risk");

// Unknown data must add uncertainty, not read as safe.
r = C.riskScore({});
assert.ok(r.score > 0);

// Mint account parsing: build an 82-byte fixture, mint renounced, freeze active.
const buf = Buffer.alloc(82);
buf.writeUInt32LE(0, 0);            // mint authority: none
buf.writeBigUInt64LE(1000000n, 36); // supply raw
buf[44] = 6;                        // decimals
buf[45] = 1;                        // initialized
buf.writeUInt32LE(1, 46);           // freeze authority: present
const m = C.parseMintAccount(buf.toString("base64"));
assert.strictEqual(m.mintAuthorityOption, 0);
assert.strictEqual(m.freezeAuthorityOption, 1);
assert.strictEqual(m.decimals, 6);
assert.strictEqual(m.supplyRaw, 1000000);

assert.strictEqual(C.topHolderPct([{ uiAmount: 30 }, { uiAmount: 20 }], 100), 50);
assert.strictEqual(C.topHolderPct([], 0), null);

console.log("All SolCheck core tests passed.");
