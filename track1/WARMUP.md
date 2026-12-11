# WARMUP — Pharos Build Gasless Developer Challenge

**Wallet (Hạnh's own Atlantic wallet):**
`0x89b64d664546111BC3593b13eBCB34924a1483ee`
(The key is kept in a private file outside this repo — never printed or shared.)

## Funding

- ZAN faucet claim succeeded: **0.01 PHRS**
  - Faucet tx: [`0x1262ff28668113b2e99ee046b8f274a0b9af6e2f6f2c842ddc1643f945c90b80`](https://atlantic.pharosscan.xyz/tx/0x1262ff28668113b2e99ee046b8f274a0b9af6e2f6f2c842ddc1643f945c90b80)
  - Block 34256086, status 1.
- Note: ZAN allows one claim per account per 24h — the sponsor wallet C
  top-up failed (0 PHRS this round); retry only after ~21:04 +07 on Dec 10.
  The other faucets are unusable without connecting a wallet
  (port.pharos.xyz, max 0.05 PHRS/12h) or give the wrong token (Chainlink
  gives 25 LINK, not PHRS). No wallet was connected and no key was entered
  into any faucet page.

## Warmup transaction — DONE 2026-12-09 ~21:05 (+07)

- Type: self-transfer of **0.001 PHRS** (warmup: the wallet's first-ever
  on-chain transaction; nonce was 0).
- Tx: [`0x772bef41f1a9e8c7c169a5cebcddfde0b3b37ae46bdf734677ab48d2586aab25`](https://atlantic.pharosscan.xyz/tx/0x772bef41f1a9e8c7c169a5cebcddfde0b3b37ae46bdf734677ab48d2586aab25)
- Block **34256188**, status **1**, gas used 21,000 (~0.000021 PHRS at 1 gwei).
- Balance after: **0.009979 PHRS**.
- Receipt verified independently via the Atlantic RPC (status 0x1, from =
  to = warmup wallet).

## Still open (not blocking the warmup)

- The 20 PHRS water level for live native 0x53 sends remains blocked
  pending Code's "sponsorship ready" email (pack total ~0.045 PHRS; faucet
  gives 0.01/claim). Track 2's native 0x53 tx is built but NOT broadcast
  (see `deployments/tx53-track2.json`).
