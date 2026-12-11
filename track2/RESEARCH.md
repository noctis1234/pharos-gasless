# RESEARCH — Pharos Build Gasless Developer Challenge, Track 2
## "Gasless Swap Router"

**Researched:** 2026-12-09 (evening, +07) · **Research only — nothing built or deployed yet.**
**Challenge:** Build Gasless on Pharos · **Network:** Pharos Atlantic Testnet
(chain ID 688689) · **Campaign:** 7–17 Dec 2026 · **Reward pool:** 1,500 PROS
across top 5 submissions.

---

## 0. TL;DR — venue decision

**No usable liquid swap venue exists on Atlantic testnet (chain 688689).**
The two DEXes that exist in the Pharos ecosystem — **Zenith Finance** (AMM)
and **Faroswap** (PMM, Dodoex) — were deployed on the **old Pharos testnet
(chain 688688)**, and every one of their published pool/router/token
addresses returns **empty code (`0x`) on Atlantic**. The only token contract
that exists on Atlantic from the public record is the docs' test USDC
(`0xE0BE08c77f415F577A1B3A9aD7a1Df1479564ec8`, "USD Coin", 6 decimals), but
the A/B/C pack wallets hold **0 USDC** and there is no known mint/faucet for
it, so it cannot be the swap asset.

**Decision (explicit): deploy our own mock ERC20 + a simple constant-product
AMM pool, and route swaps through it.** The router + its pool are the
deliverable. All acceptance criteria are provable against our own pool:
sponsored swap in one tx, failed swap costs the sponsor nothing (atomic
revert), working swap interface with an estimated fee. The router is written
against a generic pool interface, so it can be pointed at a real venue later
without changing the sponsorship logic.

---

## 1. Venue check — on-chain verification (Atlantic RPC, 2026-12-09)

Every address below was checked with `eth_getCode` on
`https://atlantic.dplabs-internal.com` (chain 688689, `0xa8231`).

| Address | What the public record says it is | Code on Atlantic? |
|---|---|---|
| `0xf49FE9a0397b3bD750db14CD039201ac0429369e` | Zenith USDC/PHRS pool | **No (0x)** |
| `0x073EbD8F7E6C932CE50a570593666BA60e83Cce2` | Zenith USDT/PHRS pool | **No (0x)** |
| `0x5EB17047d15bb1f6D1B00f591B5F586E0378fe00` | Zenith USDC/USDT pool | **No (0x)** |
| `0x3541423f25a1ca5c98fdbcf478405d3f0aad1164` | Faroswap router | **No (0x)** |
| `0x72df0bcd7276f2dFbAc900D1CE63c272C4BCcCED` | USDC (old testnet) | **No (0x)** |
| `0xD4071393f8716661958F766DF660033b3d35fD29` | USDT (old testnet) | **No (0x)** |
| `0x76aaaDA469D23216bE5f7C596fA25F282Ff9b364` | WPHRS (old testnet) | **No (0x)** |
| `0xE0BE08c77f415F577A1B3A9aD7a1Df1479564ec8` | Test USDC (official x402 guide) | **Yes — "USD Coin", 6 decimals, totalSupply 1e27** |

USDC balances on Atlantic (via `balanceOf`): A **0**, B **0**, C **0**.
Sources: DeepWiki "DEX Protocols | winsnip/pharos-network"
(https://deepwiki.com/winsnip/pharos-network/3.1-dex-protocols,
https://deepwiki.com/winsnip/pharos-network/3.1.1-faroswap-integration),
Gate Learn Pharos guide (Zenith faucet + swap tasks,
https://www.gate.com/learn/articles/pharos-a-modular-l1-focused-on-high-performance--rwa-on-chaining/9164),
official docs x402 Atlantic guide for the test-USDC address
(https://docs.pharos.xyz/developer-guide/x402/x402-atlantic-testnet.md).

**Why the old addresses are dead:** the DeepWiki automation repo
(`winsnip/pharos-network`) is ~406 days old and targets chain **688688**
(Faroswap config states `Chain ID: 688688` explicitly). Atlantic is a
different chain (688689) with a fresh state; the old testnet's contracts were
never redeployed there. Zenith's own site (`https://testnet.zenithswap.xyz`)
was not probed by a live browser in this session — if it has since moved to
Atlantic with new addresses, that would be the only remaining venue lead
(see §5, open lead L1).

### Why the self-deployed pool is acceptable (not a shortcut)
- The challenge asks for "a swap router that uses Pharos native sponsorship
  to cover fees for a sponsored swap" — the **router + sponsorship** are the
  judged deliverable; it does not require routing through a third-party DEX.
- The acceptance criteria are all about the sponsorship mechanics (one tx,
  failed swap not sponsored, interface with estimated fee), not about which
  pool provides the price.
- The pool is a real on-chain constant-product AMM with real reserves, not a
  stub: the swap price is determined by the pool, slippage is real, and a
  failed swap reverts atomically.
- The router calls the pool through a minimal interface (`swapExactPHRSForTokens`
  / `getAmountOut`), so swapping the pool for a real venue later is a
  one-line address change.

---

## 2. Track 2 requirements (from the parent brief / Notion re-read)

- **Track 2: "Gasless Swap Router"** — build a swap router using Pharos
  native sponsorship to cover fees for a sponsored swap, sponsorship + swap
  in the same transaction.
- Use cases: 2.1 user swaps **0.001 PHRS** for a supported asset, fee
  sponsor-paid; 2.2 sponsor pays the swap fee; 2.3 a failed swap costs the
  sponsor **nothing**.
- Deliverable: deploy a smart contract router + a script / public repo /
  public dApp demonstrating all three flows.
- Evidence: Account B swaps 0.001 PHRS and completes the sponsored swap;
  sponsor must NOT pay for a failed swap; snapshot the swap.
- Acceptance: must use native sponsorship; must sponsor at least one swap
  with the swap and sponsorship in the same transaction; must not sponsor a
  failed swap; **must have a working swap interface that shows the estimated
  fee**.
- Mandatory boundary verification (all tracks): (A) sponsor quota **0.1
  PHRS**, two 0.05 PHRS txs pass, third rejected — **live blocked by funding**
  (see §4); verify locally and note honestly. (B) fee attribution, two
  concurrent sponsored txs, snapshot. (C) optional identity bypass.
- Common submission requirements: public GitHub repo/PR + README; demo video
  1–2 min (EN or VN with EN captions); fee attribution; usable by anyone with
  a sponsor account holding at least 10 PHRS; usable without direct access to
  the team. Submission includes: project name + track, team + wallet
  addresses, public repo, deployed contract addresses + tx hashes, demo video,
  README with reproduction steps, sponsor account + quota, log of
  sponsor-paid txs. Judging: Correctness 40%, Completeness 20%, Clarity 15%,
  Utility 15%, Innovation 10%.

---

## 3. Sponsored transactions — same gap as Tracks 1/3 (do not guess)

See `../RESEARCH.md` §§0, 3, 6 (Track 1 research). Summary: the type-0x53 /
8-field PaymentContext specification is **not published anywhere public**
we could reach; no library supports tx type 0x53; no sponsor example exists
in the official examples repo. Track 1 and Track 3 handle this by exposing
`authorize`/`settle` as the documented hook the native flow calls, without
guessing the field layout. **Track 2 does the same:** the router exposes
`sponsoredSwap` (which authorizes the fee, then executes the swap atomically
in the same call) and `settle` — the exact hook the native flow calls. The
honest note goes in README.md and EVIDENCE.md. A separate task is chasing
the spec from the Notion Quickstart links and from Code (`@code_pharos`); if
it arrives before the submission cutoff, the real 0x53 sender is wired in
and the evidence re-run through it.

Fee model (same as Tracks 1/3, stated explicitly): a "0.005 PHRS swap" means
a swap whose **sponsored fee is 0.005 PHRS**, accounted by the router — not
the swap's value (the swap value is 0.001 PHRS). The harness controls the
fee exactly; the router's `sponsorSpent` is the accounting the sponsor is
charged. The actual gas of the evidence txs is paid by the submitting account
(the sponsor/relayer), as in Tracks 1/3.

---

## 4. Funding state at research time (2026-12-09 evening, Atlantic RPC)

| Wallet | PHRS |
|---|---|
| A `0x22e5bB417f3294CaD520079D9bDa703D36D20ea6` | 0.019934438 |
| B `0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD` | 0.019979 |
| C `0xFe3f7C158B6BDC7b5c2394617DF1FE812a7a2ffF` | **0.002612092** |
| Warmup `0x89b64d664546111BC3593b13eBCB34924a1483ee` | 0.0 |
| **Pack total** | **~0.045** |

A faucet claim is in progress via a browser task (ZAN signup in flight;
ZAN faucet gives 0.2 PHRS / 24h per the Gate guide). Live deployment needs:
3 contract deploys (~0.0007 PHRS gas each) + pool seeding (PHRS reserve) +
router sponsor funding. **Build and test locally first; deploy only when
funding allows; if funding never arrives, finish everything else and record
the live-deployment blocker precisely.**

---

## 5. Open leads / gaps

- **L1 — Zenith on Atlantic?** `https://testnet.zenithswap.xyz` was not
  probed by a live browser in this session. If Zenith has redeployed on
  Atlantic with new pool addresses, the router could point at it instead.
  Low priority: the self-deployed pool already satisfies the criteria, and
  a third-party venue adds a dependency (unknown liquidity, unknown router
  ABI) days before the deadline.
- **G2–G4 — 0x53 / PaymentContext / sponsor registration** (see §3 and
  Track 1 RESEARCH.md): spec unpublished; do not guess.
- **G5 — Live funding** (see §4): deploy blocked until the faucet claim
  lands or the "sponsorship ready" email arrives.
- **G6 — Contract verification:** `hardhat verify` failed for Track 1
  (no compatible verifier API); expect the same for Track 2. Source is in
  the repo.

*No private key or credential appears anywhere in this file. The A/B/C pack
wallet addresses and keys are NOT recorded here (keys live only in the
goal's hidden_files).*
