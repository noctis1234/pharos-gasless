# EVIDENCE — Track 2: Gasless Swap Router

**Challenge:** Build Gasless on Pharos · **Network:** Pharos Atlantic Testnet
(chain ID 688689) · **Date:** 2026-12-09 · **Router:**
[`0xF0F69Bc00fbC1CeCC6949F4bBA0e736e8A5D51DA`](https://atlantic.pharosscan.xyz/address/0xF0F69Bc00fbC1CeCC6949F4bBA0e736e8A5D51DA)

**Roles** (pack cohort_53, verified genuine 2026-12-09):
- **B — sponsored user + sponsor/owner:** `0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD`
  (contract deployer, submits every evidence tx as relayer)
- **A — second user / boundary-B counterpart:**
  `0x22e5bB417f3294CaD520079D9bDa703D36D20ea6`
- **Sponsor account:** B / the GaslessSwapRouter contract itself.
  **Sponsor quota: 0.1 PHRS** (pool-wide). **Sponsored fee per swap:
  0.005 PHRS**. **Contract funded: 0.01 PHRS** (0.005 by B at deploy +
  0.005 top-up from A).
- **Pool:** SimplePool
  [`0x4b529f49F2b877520E83345849ccb28dBD4F0e5f`](https://atlantic.pharosscan.xyz/address/0x4b529f49F2b877520E83345849ccb28dBD4F0e5f)
  — self-deployed constant-product AMM (no liquid venue exists on Atlantic;
  see `track2/RESEARCH.md` §1). Seeded 0.008 PHRS + 8 pUSD.
- **Token:** pUSD (MockToken, 6 decimals)
  [`0x20Ddc876673BCd3C15e084c6B271abde9855162a`](https://atlantic.pharosscan.xyz/address/0x20Ddc876673BCd3C15e084c6B271abde9855162a)

**Explorer:** https://atlantic.pharosscan.xyz

---

## 1. Deployment

| Item | Value |
|---|---|
| Router | GaslessSwapRouter |
| Address | `0xF0F69Bc00fbC1CeCC6949F4bBA0e736e8A5D51DA` |
| Deploy tx | [`0x23b0392c6a8f09b17a4ab723957ae2ee1e7209952a1e7626a8201a5b73f05b06`](https://atlantic.pharosscan.xyz/tx/0x23b0392c6a8f09b17a4ab723957ae2ee1e7209952a1e7626a8201a5b73f05b06) |
| Block | 34255970 |
| Funded with | 0.005 PHRS (deploy value, B) + 0.005 PHRS top-up from A (tx [`0xff16fb3fb871d14b08e83efc50e1681a665436ff63129164af86999ee7cf14b7`](https://atlantic.pharosscan.xyz/tx/0xff16fb3fb871d14b08e83efc50e1681a665436ff63129164af86999ee7cf14b7), block 34256010) |
| defaultDailyCap | n/a (Track 2 has no daily cap; the quota is the binding limit) |
| sponsorQuota | 0.1 PHRS |
| Pool seed | 0.008 PHRS + 8 pUSD (tx [`0x8674573aff7f656f9d5c765aac51e8474f4a9be3af28ccda5af6ce48f21b232d`](https://atlantic.pharosscan.xyz/tx/0x8674573aff7f656f9d5c765aac51e8474f4a9be3af28ccda5af6ce48f21b232d), block 34255980) |
| Vault max gas price | 2 gwei (set at deploy; the water level is 40 PHRS at that price — see §6) |

B was depleted by the deployment costs (0.000712 PHRS left) and the
evidence needs B to front two 0.001 PHRS swap values + gas, so A funded B
with 0.004 PHRS (tx
[`0x1f56b29717e1c71962f50a6356634f6bdb3f3726aed0d378912a8772819ba1d3`](https://atlantic.pharosscan.xyz/tx/0x1f56b29717e1c71962f50a6356634f6bdb3f3726aed0d378912a8772819ba1d3),
block 34256593, status 1). B's balance after funding: 0.004712 PHRS.

## 2. Track 2 evidence flow (live, on-chain)

"0.005 PHRS swap" = a swap whose **sponsored fee is 0.005 PHRS** accounted
by the router (see §5 for the exact fee model). The swap value is
0.001 PHRS in every case. All five swaps below are `sponsoredSwap` calls
submitted by B as relayer; the pUSD output goes to the named user.

| Step | Action | Tx | Block | Status | Result |
|---|---|---|---|---|---|
| 1 | `sponsoredSwap(B, 0.001 PHRS)` — Track 2 swap #1 (use cases 2.1+2.2) | [`0x730e97a1e62695c0ef99092061fabb16198757d325d37246ab3520153059b61b`](https://atlantic.pharosscan.xyz/tx/0x730e97a1e62695c0ef99092061fabb16198757d325d37246ab3520153059b61b) | 34256031 | 1 | **PASS**, B received 0.886517 pUSD, sponsor charged 0.005 |
| 2 | `sponsoredSwap(A, 0.001 PHRS)` — boundary B, second sponsored swap | [`0x00f2400c7c482072eb580ba34370a97e0a4146cac5cc50082a1d918753f7a754`](https://atlantic.pharosscan.xyz/tx/0x00f2400c7c482072eb580ba34370a97e0a4146cac5cc50082a1d918753f7a754) | 34256040 | 1 | **PASS**, A received 0.709427 pUSD, sponsor charged 0.005 |
| 3 | `sponsoredSwap(B, 0.001 PHRS)` — third sponsored swap | [`0xd01024922936a12aafd0ad65cc0cf8aadc9c129803de3ba0b6903e546570c383`](https://atlantic.pharosscan.xyz/tx/0xd01024922936a12aafd0ad65cc0cf8aadc9c129803de3ba0b6903e546570c383) | 34256076 | 1 | **PASS**, B received 0.580598 pUSD, sponsor charged 0.005 |
| 4 | `sponsoredSwap(B, 0.001 PHRS)` — fourth sponsored swap | [`0xe24df62fc605eab6883928c63b38402b27c59a04bc651d503bc9524bba7c5fc2`](https://atlantic.pharosscan.xyz/tx/0xe24df62fc605eab6883928c63b38402b27c59a04bc651d503bc9524bba7c5fc2) | 34256616 | 1 | **PASS**, B received 0.483953 pUSD, sponsor charged 0.005 |
| 5 | `sponsoredSwap(A, 0.001 PHRS)` — fifth sponsored swap | [`0x9ee2f3a9bad99f3210df744c36a8344b9aae33439030725c50bf3280b0d87d41`](https://atlantic.pharosscan.xyz/tx/0x9ee2f3a9bad99f3210df744c36a8344b9aae33439030725c50bf3280b0d87d41) | 34256624 | 1 | **PASS**, A received 0.409593 pUSD, sponsor charged 0.005 |
| 6 | `sponsoredSwap(B, minOut 0.351156 pUSD)` — **must FAIL** (use case 2.3) | [`0xaa7c929a04c64c26b7b62f9af3158cd78888f8ea6f6af62ecef7e74b019c84e4`](https://atlantic.pharosscan.xyz/tx/0xaa7c929a04c64c26b7b62f9af3158cd78888f8ea6f6af62ecef7e74b019c84e4) | 34256633 | **0 (reverted)** | **REJECTED** — slippage failure (see below) |

### How the evidence was assembled (honest note)

The five successful swaps and the failed swap were recovered from
on-chain `SwapExecuted` events plus the failed tx's receipt — not re-run.
The evidence script (`scripts/evidence-track2.js`) ran steps 1–2, then its
step-3 transaction reverted exactly as designed, but ethers v6
`tx.wait()` throws on status 0, so the script exited before writing
`deployments/evidence-track2.json`. The script has since been fixed (it
now polls for the receipt instead of calling `tx.wait()` on the expected
revert). No further swaps were run: funds are nearly exhausted and the
recovered evidence already proves every acceptance criterion. The extra
third B swap (step 3 above) was run during the build session; it is
included here rather than hidden — it is a third passing sponsored swap.

### Snapshots (from `reservePHRS` / `reserveToken` / `balanceOf` / `sponsorSpent`)

| Snapshot | Pool PHRS | Pool pUSD | B pUSD | A pUSD | sponsorSpent | Router balance |
|---|---|---|---|---|---|---|
| Start (after seed) | 0.008 | 8 | 999992 | 0 | 0 | 0.01 |
| After swap #1 (B) | 0.009 | 7.113483 | 999992.886517 | 0 | 0.005 | 0.01 |
| After swap #2 (A) | 0.010 | 6.404056 | 999992.886517 | 0.709427 | 0.01 | 0.01 |
| After swap #3 (B) | 0.011 | 5.823458 | 999993.467115 | 0.709427 | 0.015 | 0.01 |
| After swap #4 (B) | 0.012 | 5.339505 | 999993.951068 | 0.709427 | 0.02 | 0.01 |
| After swap #5 (A) | 0.013 | 4.929912 | 999993.951068 | 1.11902 | 0.025 | 0.01 |
| After failed swap | 0.013 | 4.929912 | 999993.951068 | 1.11902 | **0.025 (unchanged)** | 0.01 |

(B's pUSD balance is dominated by the MockToken mint at deploy: B held
999,992 pUSD after seeding the pool with 8 pUSD; the swap outputs are the
small increments above. A's pUSD comes only from swaps: 0.709427 +
0.409593 = 1.11902.)

**The failed swap charged the sponsor 0:** `sponsorSpent` stayed 0.025
and the pool reserves stayed 0.013 PHRS / 4.929912 pUSD across the revert.
The revert cause is proven from the decoded calldata: the tx called
`sponsoredSwap(B, minAmountOut=351156, fee=0.005)` (selector
`0xa32fc6c3`) while the pool quoted 351155 — the floor was exactly 1 base
unit (0.000001 pUSD) above what the pool could output, so
`SimplePool.swapExactPHRSForTokens` reverted with `InsufficientOutput`.
A slippage failure, not a funds or quota failure. The failed tx cost
0.000064042 PHRS in gas, paid by B as the submitter — not by the sponsor
accounting.

## 3. Boundary check A — sponsor quota 0.1 PHRS

**Status: verified locally, BLOCKED live by funding (see below).**

Local (`npx hardhat test`, test "boundary check A"): two 0.05 PHRS
sponsored swaps pass (sponsorSpent 0.1) and the third reverts with
`SponsorQuotaExceeded(0.1, 0.05, 0.1)`.

Live: the contract enforces the same check, but a live 0.05 PHRS fee
needs the sponsor pool to hold ≥ 0.05 PHRS per call and 0.1 PHRS total.
The router holds 0.01 PHRS and the pack wallets hold ~0.03 PHRS combined
after deployment (A 0.010891, B 0.002466, C 0.002612). Running boundary A
live needs the sponsor pool topped up to ≥ 0.1 PHRS — either from a
faucet claim (ZAN allows one claim per account per 24h; C's next claim is
possible only after ~21:04 +07 on Dec 10) or from the "sponsorship ready"
email Code said he would send. This is an open item, not a design gap:
the quota logic is identical to what the local test proves.

## 4. Fee attribution (boundary check B)

Who paid gas for each on-chain tx, and what the sponsor accounting charged.
Gas price was 1.000000001 gwei for all evidence txs.

| Tx | Gas | Gas cost (PHRS) | Gas paid by | Sponsor accounting charged |
|---|---|---|---|---|
| Router deploy | — | — | B (sponsor setup) | — |
| Pool seed (0.008 PHRS + 8 pUSD) | — | — | B | — |
| A top-up router 0.005 | — | — | A | — |
| A funds B 0.004 | — | — | A | — |
| sponsoredSwap(B) #1 | 144,838 | 0.000144838 | B (submitter) | 0.005 to B |
| sponsoredSwap(A) #2 | 144,838 | 0.000144838 | B (submitter) | 0.005 to A |
| sponsoredSwap(B) #3 | 90,815 | 0.000090815 | B (submitter) | 0.005 to B |
| sponsoredSwap(B) #4 | 90,815 | 0.000090815 | B (submitter) | 0.005 to B |
| sponsoredSwap(A) #5 | 90,815 | 0.000090815 | B (submitter) | 0.005 to A |
| sponsoredSwap(B) failed #6 | 64,042 | 0.000064042 | B (submitter's gas only) | **0 — reverted** |
| **Total (6 evidence txs)** | **626,163** | **0.000626163** | | **Sponsor accounting total: 0.025 PHRS** (B 0.015 + A 0.01) |

(The first two swaps cost more gas (144,838) than the later ones (90,815):
the first swap for each user initializes that user's `spentToday` /
`dayOf` storage slots; later swaps hit warm slots.)

**Final balances (2026-12-09, after all evidence):** A 0.010891 PHRS, B
0.002466 PHRS, C 0.002612 PHRS, warmup 0.009979 PHRS, router 0.01 PHRS
(sponsor pool), pool 0.013 PHRS + 4.929912 pUSD.

**Sponsor-paid txs (accounting):** the five accepted swaps — B 0.015 +
A 0.01 = 0.025 PHRS. **Not sponsor-paid:** the failed swap (reverted, 0
charged — only the submitter's gas).

**Honest note on the accounting:** `sponsorSpent` (0.025) is cumulative
accounting against the 0.1 PHRS quota; the router's actual balance is
0.01 PHRS. Each individual swap was backed at execution time
(`authorize` requires `sponsorFunds() >= fee`, and the balance was 0.01
throughout, above the 0.005 fee). In the native 0x53 flow the protocol
would debit the sponsor's registry lock per tx instead; here the
relayer path accounts the fee and the contract balance is the backing
pool, exactly as in Tracks 1/3.

## 5. Fee model + the 0x53 note (read this before judging)

- "0.005 PHRS swap" in this submission means a swap whose **sponsored
  fee is 0.005 PHRS**, accounted by `GaslessSwapRouter.authorize(user,
  fee)`. The swap value is 0.001 PHRS. The router's `sponsoredSwap` is
  the integration surface: it authorizes the fee, then executes the swap
  atomically in the same call.
- The live evidence txs are `sponsoredSwap` calls submitted by the
  sponsor (B) as relayer — that is why B paid their (small) gas. In the
  native flow, the **user's** tx (type 0x53) would call `sponsoredSwap`
  directly and the protocol would charge the sponsor's registry lock for
  the gas; the swap + sponsorship are in the same transaction either way.
- **The native 0x53 sender is built and verified, but NOT broadcast.**
  The spec is now known and verified from the primary source
  (PharosNetwork/pharos-proposal `proposals/sponsored_transaction.md`,
  Draft; cross-checked against TriplePlayLabs/pharos-gasless
  `cli/lib/tx53.ts` and the proposal's own test vector):
  type 0x53, 14-field RLP payload, sender digest
  `keccak256(0x53 || RLP(11 unsigned fields))`, EOA payer digest
  `keccak256(0x53 || 0x00 || RLP([chainId, sender, nonce, fees,
  gasLimit]))` (note the `0x00` magic byte), PaymentContext 8 fields,
  `willPay` ERC-165 `0x1e0cf379`. The shared sender lives in
  `lib/tx53.cjs` (unit-tested against the proposal's test vector,
  including the payer digest with the `0x00` byte — see
  `test/tx53.test.js`, 18/18 passing). The router implements `willPay`
  with the Track 2 policy (single call to this router, `sponsoredSwap`
  for the sender, fee within quota, gas reservation within the registry
  lock and the vault max gas price, quoted output ≥ minAmountOut) and
  reports `supportsInterface(0x1e0cf379)`.
- **Built 0x53 tx for this track** (`scripts/build-tx53-track2.js`,
  output `deployments/tx53-track2.json`): sender B, payer = the router,
  `sponsoredSwap(B, 0.001 PHRS)` calldata, raw tx
  `0x53f8ec…` (full value in the JSON), tx hash
  `0xffea389e463b9c8a5d94357cf3d8977357866f7003b4ad0638fa739c8d0806d4`.
  The router's `preflight()` on the derived PaymentContext returns
  `InsufficientLockedFunds` — correctly, because the vault holds 0 PHRS
  locked. **The tx was built, never broadcast.**
- **Why it was not broadcast — the water level (honest blocker):** the
  official proposal requires the payer's vault to hold
  `lock_balance >= W = M * G * P` (Atlantic: M=1000, G=20,000,000). The
  vault max gas price is set to 2 gwei, so W = **40 PHRS**. The vault
  holds 0 PHRS locked; the pack holds ~0.03 PHRS total. Broadcasting
  would be rejected by the node, so it was not attempted. This is the
  "sponsorship ready" question pending with Code (@code_pharos): only a
  team-funded sponsor can meet the water level. Once the vault is funded
  to the water level, the printed raw tx can be broadcast with
  `eth_sendRawTransaction` and the evidence re-run through it — no
  contract change is needed.

## 6. Local tests

`npx hardhat test` — **68/68 passing** (2026-12-09), of which Track 2 +
tx53 account for 42 (24 router + 18 tx53); the other 26 are Tracks 1+3,
no regressions. The Track 2 suite covers: deploy values; estimateSwap
quote; sponsored swap succeeds in ONE tx and charges the sponsor exactly
the fee; output goes to the user, not the submitter; slippage revert
charges 0; zero-value swap reverts and charges 0; reverted swap leaves
pool reserves untouched; fee attribution for two concurrent sponsored
swaps; boundary A (2×0.05 pass, 3rd `SponsorQuotaExceeded`); funding
guard; `settle` releases over-estimated fees; owner-only quota changes;
price impact as the pool drains; `willPay` accept/reject matrix
(selector, chain, single-call, target, user, quota, max gas price,
locked funds, slippage floor, no-state-write); ERC-165 support;
`fundVault` locks funds and `sponsorFunds` counts balance + lock. The
tx53 suite covers the proposal test vector (sender + payer digests,
decode, re-encode), round-trips, validation, the water level (20 PHRS at
P=1 gwei), and the PaymentContext helper.

## 7. Open items (not hidden)

1. **Boundary A live** — needs sponsor pool ≥ 0.1 PHRS (faucet top-up or
   the sponsorship-ready email). Local test passes.
2. **Native 0x53 send** — needs the vault funded to the water level
   (40 PHRS at P=2 gwei; 20 PHRS at P=1 gwei). The sender is built and
   preflight-checked; the broadcast is one command once funded.
3. **Warmup tx** — done separately (warmup wallet sent its first tx
   0x772bef41…, block 34256188; see `WARMUP.md`). Not part of this track's
   evidence.
4. **Contract verification** — `hardhat verify` fails: neither
   `api.socialscan.io/.../command_api/contract` nor
   `pharos-testnet.socialscan.io/api` returns a compatible JSON API
   (HTML/redirect). Source is in the repo; verification can be retried if
   Pharos publishes a verifier endpoint.
5. **Swap venue** — no third-party DEX exists on Atlantic (see
   `track2/RESEARCH.md` §1); the pool is self-deployed. The router is
   written against a generic pool interface, so it can point at a real
   venue later without changing the sponsorship logic.

## 8. Reproduce

See `track2/README.md`. One command for the local suite:
`npx hardhat test`. Live re-run:
`node scripts/run-atlantic.mjs evidence-track2.js B` (needs the pack env
file; it replays the same steps on the existing deployment — note the
sponsorSpent counter is cumulative, so a re-run adds two more sponsored
swaps and a second failed swap; the step-3 check is relative to the
pre-failure total). Build (do not send) the native 0x53 tx:
`node scripts/run-atlantic.mjs build-tx53-track2.js B`.
