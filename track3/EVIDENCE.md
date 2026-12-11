# EVIDENCE — Track 3: Gasless Onboarding + Replay Protection

**Challenge:** Build Gasless on Pharos · **Network:** Pharos Atlantic Testnet
(chain ID 688689) · **Date:** 2026-12-09 · **Contract:**
[`0xD93Db5BB7A42673843d677DEEA9eF56167B114ce`](https://atlantic.pharosscan.xyz/address/0xD93Db5BB7A42673843d677DEEA9eF56167B114ce)

**Roles** (pack cohort_53, verified genuine 2026-12-09):
- **New user — warmup wallet (Hạnh's own):**
  `0x89b64d664546111BC3593b13eBCB34924a1483ee` — a fresh wallet that had
  **never sent a transaction** (on-chain nonce 0, balance 0 PHRS). It only
  **signs off-chain**; it never submits anything.
- **Second user — A:** `0x22e5bB417f3294CaD520079D9bDa703D36D20ea6`
  (boundary-B counterpart).
- **Sponsor / relayer / contract owner — C:**
  `0xFe3f7C158B6BDC7b5c2394617DF1FE812a7a2ffF` — deploys the module, funds
  the sponsor pool, and submits every on-chain transaction.
- **Sponsor account:** C / the GaslessOnboarding contract itself.
  **Sponsor quota: 0.1 PHRS** (pool-wide). **Sponsored fee per action:
  0.005 PHRS.** Contract funded with **0.005 PHRS** at deploy.
- **B** (`0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD`) was not used in
  Track 3; its balance is untouched (0.019979 PHRS).

**Explorer:** https://atlantic.pharosscan.xyz

**Action signed:** EIP-712 `SignedAction(user, actionId, data, nonce,
deadline, fee)`; `actionId = keccak256("gasless-onboard-v1") =
0xf68c79f7ba917e14336e6183afe49c17804f003234d2570b86e413289e7fcd14`.
The new user's action payload `data = keccak256("Hoang Nguyen") =
0xfb77d2a3334e4b5c32abf94b69fe6eefeb7614775d5701ca775602e5e9cfd535`
(the hash of the chosen profile); A's payload `data =
keccak256("second user") =
0x90494a55c6959a501a23e2ea99cc397a1ffeb3afe7f4e4eddc5e9e04dcfbee19`.

---

## 1. Deployment

| Item | Value |
|---|---|
| Contract | GaslessOnboarding |
| Address | `0xD93Db5BB7A42673843d677DEEA9eF56167B114ce` |
| Deploy tx | [`0x59fd39cdb148ad7c2efc98368703633ea969b7e016790a4160ced6640b519009`](https://atlantic.pharosscan.xyz/tx/0x59fd39cdb148ad7c2efc98368703633ea969b7e016790a4160ced6640b519009) |
| Block | 34254986 |
| Gas used | 853,596 @ 1 gwei = 0.000853596 PHRS |
| Funded with | 0.005 PHRS (from C) |
| sponsorQuota | 0.1 PHRS |

## 2. Track 3 evidence flow (live, on-chain)

"0.005 PHRS" = a sponsored fee of 0.005 PHRS accounted by the onboarding
module (see §5 for the exact fee model and the 0x53 note).

| Step | Action | Tx | Block | Status | Result |
|---|---|---|---|---|---|
| 1 | `executeSignedAction(warmup, onboard, nonce 0)` — new user's first-use gasless action, signed off-chain, submitted by sponsor | [`0x4f9d1b19e70234526fbd45efca50d8a78e0d6ee248a80ad15d6e7600002c4fdf`](https://atlantic.pharosscan.xyz/tx/0x4f9d1b19e70234526fbd45efca50d8a78e0d6ee248a80ad15d6e7600002c4fdf) | 34255020 | 1 | **PASS** — warmup onboarded, nonce consumed (0→1), sponsor charged 0.005 |
| 2 | `executeSignedAction(A, onboard, nonce 0)` — boundary B, second concurrent sponsored action | [`0x5d00593730c38a0c0796ba5cf58533d0b21b199870bb8b7c06d9f0ec4ffef3a8`](https://atlantic.pharosscan.xyz/tx/0x5d00593730c38a0c0796ba5cf58533d0b21b199870bb8b7c06d9f0ec4ffef3a8) | 34255028 | 1 | **PASS** — A onboarded, sponsor charged 0.005 (total 0.01) |
| 3 | REPLAY of step 1's exact signed action (nonce 0), **must be rejected** | [`0x050db7215da10491db18031223ab0c4e4c1489028862b355f949abbbc9373414`](https://atlantic.pharosscan.xyz/tx/0x050db7215da10491db18031223ab0c4e4c1489028862b355f949abbbc9373414) | 34255123 | **0 (reverted)** | **REJECTED** — `NonceAlreadyUsed` (also reproduced in part 1 at block 34255037, [`0xde842584b44531f6b9f6914557808ce14ef6b48b6f62355d1a0e373862cfcab9`](https://atlantic.pharosscan.xyz/tx/0xde842584b44531f6b9f6914557808ce14ef6b48b6f62355d1a0e373862cfcab9)) |
| 4 | REPLAY of step 2's action (A, nonce 0), **must be rejected** | [`0x46f5053fd06a76f07f04e9a18cda9ed550deafe9a0febb224241fc2c96df9afe`](https://atlantic.pharosscan.xyz/tx/0x46f5053fd06a76f07f04e9a18cda9ed550deafe9a0febb224241fc2c96df9afe) | 34255134 | **0 (reverted)** | **REJECTED** — `NonceAlreadyUsed` |

### Snapshots (from `onboarded` / `nonces` / `sponsorSpent` views + on-chain tx count)

| Snapshot | Warmup onboarded | Warmup nonce | Warmup on-chain tx count | A onboarded | A nonce | sponsorSpent |
|---|---|---|---|---|---|---|
| Start | false | 0 | **0** | false | 0 | 0.0 |
| After step 1 (first-use action) | **true** | 1 | **0** | false | 0 | 0.005 |
| After step 2 (boundary B) | true | 1 | 0 | **true** | 1 | 0.01 |
| After step 3 (replay rejected) | true | 1 | 0 | true | 1 | 0.01 |
| Final (after step 4 replay rejected) | true | 1 | **0** | true | 1 | **0.01** |

**The new user never sent a transaction:** the warmup wallet's on-chain
transaction count stayed **0** from start to finish — its action was
completed entirely gaslessly (signed off-chain, submitted by the sponsor).
Its balance stayed 0 PHRS throughout.

**Replays were not charged:** sponsorSpent stayed 0.01 PHRS across both
rejected replays; the rejected txs are on-chain as status-0 receipts — the
sponsor paid nothing for them (only the submitter's gas, see §4).

**Revert reasons:** the Atlantic RPC returns a bare `execution reverted`
without the custom-error name over `eth_call`, so the exact reason
(`NonceAlreadyUsed`) is proven by the local Hardhat tests
(`npx hardhat test`, 16/16 passing), which assert the custom error with
arguments. The on-chain receipts prove the rejections happened.

**Note on part 1 / part 2:** the first evidence run
(`scripts/evidence-track3.js`) completed steps 1–2, then threw client-side
on the first reverted receipt — ethers v6 `tx.wait()` throws on status 0 —
*after* the step-3 replay tx had already landed on-chain (block 34255037,
[`0xde842584…fcab9`](https://atlantic.pharosscan.xyz/tx/0xde842584b44531f6b9f6914557808ce14ef6b48b6f62355d1a0e373862cfcab9),
status 0). Part 2 (`scripts/evidence-track3-part2.js`) recovered steps 1–2
from the `SponsoredAction` events and re-ran the replays with a receipt
poller; both replays are recorded above (steps 3–4). The part-1 script has
since been fixed to use the same poller.

## 3. Boundary check A — sponsor quota 0.1 PHRS

**Status: verified locally, BLOCKED live by funding (see below).**

Local (`npx hardhat test`, test "boundary check A"): two 0.05 PHRS
sponsored actions pass (sponsorSpent 0.1) and the third reverts with
`SponsorQuotaExceeded(0.1, 0.05, 0.1)`.

Live: the contract enforces the same check, but a live 0.05 PHRS fee needs
the sponsor pool to hold ≥ 0.05 PHRS per call and 0.1 PHRS total. The pack
wallets hold only ~0.02 PHRS each (total ~0.05 PHRS across all three
after Track 1; C had 0.0089 PHRS before this deployment), and the
deployed contract holds 0.005 PHRS. Running boundary A live needs the
sponsor pool topped up to ≥ 0.1 PHRS — either from a faucet claim or from
the "sponsorship ready" email Code said he would send. This is an open
item, not a design gap: the quota logic is identical to what the local
test proves, and it is the same blocker as Track 1's boundary A.

## 4. Fee attribution (boundary check B)

Who paid gas for each on-chain tx, and what the sponsor accounting charged.
Gas price was 1 gwei for all evidence txs.

| Tx | Gas | Gas cost (PHRS) | Gas paid by | Sponsor accounting charged |
|---|---|---|---|---|
| Deploy | 853,596 | 0.000853596 | C (sponsor setup) | — |
| executeSignedAction(warmup, nonce 0) #1 | 192,046 | 0.000192046 | C (harness submitter) | 0.005 to warmup user |
| executeSignedAction(A, nonce 0) | 174,926 | 0.000174926 | C (harness submitter) | 0.005 to A |
| REPLAY warmup (part 1) | 29,480 | 0.00002948 | C (submitter's gas only) | **0 — rejected** |
| REPLAY warmup (part 2) | 29,480 | 0.00002948 | C (submitter's gas only) | **0 — rejected** |
| REPLAY A | 29,480 | 0.00002948 | C (submitter's gas only) | **0 — rejected** |
| **Total** | **1,309,008** | **0.001309008** | | **Sponsor accounting total: 0.01 PHRS** (warmup 0.005 + A 0.005) |

**Final balances (2026-12-09, after all evidence):** warmup 0.0 PHRS
(untouched — never paid gas, never held funds), A 0.019934438 PHRS
(unchanged — A never paid gas; its 0.005 was sponsor-accounted), B
0.019979 PHRS (unused in Track 3), C 0.002612092 PHRS (started
0.0089211; spent 0.006309008 = deploy 0.000853596 + pool funding 0.005 +
evidence gas 0.000455412), contract 0.005 PHRS (sponsor pool intact —
accounting only, no PHRS left the pool because `executeSignedAction`
records the fee; in the native 0x53 flow the protocol would debit the
sponsor pool per tx).

**Sponsor-paid txs:** the two accepted onboarding actions (warmup 0.005
+ A 0.005). **Not sponsor-paid:** all three replay attempts (rejected, 0
charged).

## 5. Fee model + the 0x53 note (read this before judging)

- "0.005 PHRS" in this submission means a **sponsored fee of 0.005 PHRS**
  accounted by `GaslessOnboarding.executeSignedAction`. The fee is recorded
  against the sponsor quota and the user's daily attribution; the actual
  gas of the submitter's transaction is separate (see §4).
- The module is the **authorization + accounting layer** for Pharos native
  sponsorship. In the native flow, the protocol / relayer calls
  `executeSignedAction` with the user's EIP-712 signature carried in the
  type-0x53 PaymentContext, and the protocol debits the sponsor pool per
  executed action. **Update 2026-12-09 (spec found):** the 0x53 /
  PaymentContext field layout has since been found and verified from the
  primary source — PharosNetwork/pharos-proposal
  `proposals/sponsored_transaction.md` (Draft) — and the shared sender
  is built and tested in `lib/tx53.cjs` (`test/tx53.test.js`, 18/18
  passing). This contract does not implement `willPay` (it predates the
  spec), so its evidence can be re-run through a real 0x53 tx via the
  **EOA payer path** (no redeploy): build with `lib/tx53.cjs`, payer =
  a funded EOA, body = `executeSignedAction` with the same signed
  action, broadcast once that payer's registry vault meets the water
  level (20 PHRS locked at P=1 gwei). See `track2/EVIDENCE.md §5` for
  the full spec summary and the worked 0x53 example.
- Replay protection is **on-chain and signature-bound**: the nonce is
  consumed as part of execution (checked before signature verification,
  incremented before any other state change), so the same signed bytes can
  never execute twice — even if submitted by a different relayer, even in
  the same block. A fresh signature with a fresh nonce is a new action;
  a stale nonce is rejected before any gas-heavy work.
- Signature rules: EIP-712 domain `GaslessOnboarding` v1, chain ID and
  verifying contract bound into the domain separator (a signature for
  another chain or another deployment does not verify); `deadline` bounds
  the signature's lifetime; high-s (malleable) signatures are rejected.

## 6. Local tests

`npx hardhat test` — **26/26 passing** (10 Track 1 + 16 Track 3).
Track 3 suite (`test/GaslessOnboarding.test.js`, 16 tests): deploy values;
first-use gasless action executes and charges the sponsor; a fresh wallet
with nonce 0 can onboard; the user never sends a tx (on-chain tx count
stays 0); exact replay reverts `NonceAlreadyUsed` and charges nothing; a
fresh nonce succeeds (one-time per signature, not per user); skipped nonce
rejected; forged signature, tampered data, expired action, wrong-chain
signature, and malleable signature all revert; boundary A (2×0.05 pass,
3rd `SponsorQuotaExceeded`); fee-attribution events for two concurrent
sponsored actions; insufficient sponsor balance guard; `settle` releases
over-estimated fees; domain separator matches the signers' domain.

## 7. Open items

1. **Native 0x53 re-run** — spec found and sender built (see §5 above).
   Re-run the evidence through a real 0x53 tx via the EOA payer path
   (no redeploy) once a payer vault meets the 20 PHRS water level.
2. **Boundary A live** needs a ≥ 0.1 PHRS sponsor pool (see §3).
3. **On-chain contract verification** via `hardhat verify` was not
   attempted for this deployment — Track 1 found the explorers return HTML,
   not a compatible JSON API. Source is in this repo; verification can be
   retried if Pharos publishes a verifier endpoint.
4. **Demo video** not yet recorded — see `track3/VIDEO-SCRIPT.md`.
   Hạnh records it.
5. **GitHub repo** not yet created (no noctis1234 credentials in this
   environment) — the code is ready to push; see `track3/README.md`.
6. The warmup wallet still holds 0 PHRS — it needs no funding for Track 3
   (it only signs), but the challenge's warmup *transaction* step (a plain
   tx from the warmup wallet) still needs a faucet claim; that is a
   separate task and is not part of this submission.
