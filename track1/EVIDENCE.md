# EVIDENCE — Track 1: EIP-7702-Style Time-Locked Fee Caps

**Challenge:** Build Gasless on Pharos · **Network:** Pharos Atlantic Testnet
(chain ID 688689) · **Date:** 2026-12-09 · **Contract:**
[`0xca90b4FDEf20e6B5b00430E3E365C7C39f22E9D6`](https://atlantic.pharosscan.xyz/address/0xca90b4FDEf20e6B5b00430E3E365C7C39f22E9D6)

**Roles** (pack cohort_53, verified genuine 2026-12-09):
- **A — sponsored user:** `0x22e5bB417f3294CaD520079D9bDa703D36D20ea6`
- **B — second user / boundary-B counterpart:** `0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD`
- **C — sponsor / contract owner & deployer:** `0xFe3f7C158B6BDC7b5c2394617DF1FE812a7a2ffF`
- **Sponsor account:** C / the FeeCapSponsor contract itself. **Sponsor quota:
  0.1 PHRS** (pool-wide). **Per-account daily cap: 0.01 PHRS** (UTC calendar
  day). Contract funded with **0.01 PHRS** at deploy.

**Explorer:** https://atlantic.pharosscan.xyz

---

## 1. Deployment

| Item | Value |
|---|---|
| Contract | FeeCapSponsor |
| Address | `0xca90b4FDEf20e6B5b00430E3E365C7C39f22E9D6` |
| Deploy tx | [`0x5a55752639876e77e97c67b514d7e3ff29df95fdd8ce4c171b39d5eabb681ce2`](https://atlantic.pharosscan.xyz/tx/0x5a55752639876e77e97c67b514d7e3ff29df95fdd8ce4c171b39d5eabb681ce2) |
| Block | 34254392 |
| Gas used | 702,460 @ 1 gwei = 0.00070246 PHRS |
| Funded with | 0.01 PHRS (from C) |
| defaultDailyCap | 0.01 PHRS |
| sponsorQuota | 0.1 PHRS |

## 2. Track 1 evidence flow (live, on-chain)

"0.005 PHRS tx" = a sponsored fee of 0.005 PHRS accounted by the sponsor
module (see §5 for the exact fee model and the 0x53 note).

| Step | Action | Tx | Block | Status | Result |
|---|---|---|---|---|---|
| 0 | `setDailyCap(A, 0.01 PHRS)` (sponsor sets A's cap) | [`0xa5f0a738c9d7b6b95a90882909961970c3961cdd23ee74f074f5ba30a6399c1d`](https://atlantic.pharosscan.xyz/tx/0xa5f0a738c9d7b6b95a90882909961970c3961cdd23ee74f074f5ba30a6399c1d) | 34254427 | 1 | cap set |
| 1 | `authorize(A, 0.005)` — Track 1 tx #1 | [`0x9dcafc8be5ee37d3ba79b0840df8c512d22eab050fdfd8710fdc40538459a2f0`](https://atlantic.pharosscan.xyz/tx/0x9dcafc8be5ee37d3ba79b0840df8c512d22eab050fdfd8710fdc40538459a2f0) | 34254431 | 1 | **PASS**, A spent 0.005 |
| 2 | `authorize(B, 0.005)` — boundary B, concurrent sponsored tx | [`0x2684a8f40a89402868f27222404e519ca5bc1f218c308242d194ba26a03272b3`](https://atlantic.pharosscan.xyz/tx/0x2684a8f40a89402868f27222404e519ca5bc1f218c308242d194ba26a03272b3) | 34254438 | 1 | **PASS**, B spent 0.005 |
| 3 | `authorize(A, 0.005)` — Track 1 tx #2 | [`0xca1cd174cbd39356194dd8a900d05c74d93639708476ebba5c0b0b4121fbcc86`](https://atlantic.pharosscan.xyz/tx/0xca1cd174cbd39356194dd8a900d05c74d93639708476ebba5c0b0b4121fbcc86) | 34254446 | 1 | **PASS**, A spent 0.01 (at cap) |
| 4 | `authorize(A, 0.005)` — Track 1 tx #3, **must be rejected** | [`0xbe9ab8f46290972c75d5877b565a34e95f1f13cd684361d0982d08d914649257`](https://atlantic.pharosscan.xyz/tx/0xbe9ab8f46290972c75d5877b565a34e95f1f13cd684361d0982d08d914649257) | 34254499 | **0 (reverted)** | **REJECTED** — `DailyCapExceeded` (also reproduced earlier at block 34254477, [`0x5b50929f35d988dea96f022bb737bfc64bfd7414c5f2453b1dd034798f3e492a`](https://atlantic.pharosscan.xyz/tx/0x5b50929f35d988dea96f022bb737bfc64bfd7414c5f2453b1dd034798f3e492a)) |
| 5 | `revoke()` by A (use case 1.2) | [`0x5b15bdb2e7d85ce62c17db4b911b3242aeb612f830a8e1fcbf38e53495cb805c`](https://atlantic.pharosscan.xyz/tx/0x5b15bdb2e7d85ce62c17db4b911b3242aeb612f830a8e1fcbf38e53495cb805c) | 34254509 | 1 | A revoked |
| 6 | `authorize(A, 0.005)` after revocation, **must be rejected** | [`0x9afa60b83d70123354ce926fafbde785bf6c221335f5349c959f25011bf76f8f`](https://atlantic.pharosscan.xyz/tx/0x9afa60b83d70123354ce926fafbde785bf6c221335f5349c959f25011bf76f8f) | 34254515 | **0 (reverted)** | **REJECTED** — `SponsorRevoked` |

### Snapshots (from `spentTodayOf` / `sponsorSpent` / `revoked` views)

| Snapshot | A spentToday | B spentToday | sponsorSpent | A revoked |
|---|---|---|---|---|
| Start | 0.0 | 0.0 | 0.0 | false |
| After step 1 (T1 tx #1) | 0.005 | 0.0 | 0.005 | false |
| After step 2 (B tx) | 0.005 | 0.005 | 0.01 | false |
| After step 3 (T1 tx #2, A at cap) | **0.01** | 0.005 | 0.015 | false |
| After step 4 (3rd tx rejected) | 0.01 | 0.005 | 0.015 | false |
| Final (after revoke + rejected post-revoke tx) | 0.01 | 0.005 | 0.015 | **true** |

**Cap never exceeded:** A's spend stopped exactly at 0.01 PHRS; the two
rejected txs consumed no allowance and no sponsor quota (sponsorSpent stayed
0.015). The rejected txs are on-chain as status-0 receipts — the sponsor did
not pay for them (only the submitter's gas, see §4).

**Revert reasons:** the Atlantic RPC returns a bare `execution reverted`
without the custom-error name over `eth_call`, so the exact reasons
(`DailyCapExceeded`, `SponsorRevoked`) are proven by the local Hardhat tests
(`npx hardhat test`, 10/10 passing), which assert the custom errors with
arguments. The on-chain receipts prove the rejections happened.

## 3. Boundary check A — sponsor quota 0.1 PHRS

**Status: VERIFIED LIVE 2026-12-10 (~11:43 +07), after Hạnh's second
faucet claim (C 0.0526 → 0.1026 PHRS).**

The literal Notion variant (two 0.05 PHRS txs pass, third rejected) is
impossible on THIS deployment, and the run below says so plainly:
`sponsorSpent` was already **0.015 PHRS** from the Dec 9 evidence, leaving
**0.085 PHRS** of quota headroom — two 0.05s (0.10) cannot fit. A is also
revoked on this deployment, so B is the test account. The run uses the
closest valid variant, structure-identical to the spec: **two txs pass,
third rejected, quota exactly 0.1 PHRS** — with per-tx amount **0.04 PHRS**
instead of 0.05. Daily caps for B and the warmup wallet were lifted to
1 PHRS by the owner (same as the local test) because a 0.04 call exceeds
the 0.01 default daily cap.

| Step | Action | Tx | Block | Status | Result |
|---|---|---|---|---|---|
| 0 | Fund contract +0.09 PHRS (C → contract, 0.01 → 0.1) | [`0xee79aadf8cde9547318b41a5f25cc0030e923ccd9c6e15936348afcbcae7e1e2`](https://atlantic.pharosscan.xyz/tx/0xee79aadf8cde9547318b41a5f25cc0030e923ccd9c6e15936348afcbcae7e1e2) | 34294857 | 1 | contract balance 0.1 PHRS |
| 1 | `setDailyCap(B, 1 PHRS)` | [`0xe85809663b977642007ae96ba4237c42ef76ae69a28dc8f8aac8d78c7777e2c8`](https://atlantic.pharosscan.xyz/tx/0xe85809663b977642007ae96ba4237c42ef76ae69a28dc8f8aac8d78c7777e2c8) | 34294867 | 1 | B cap 1 PHRS |
| 2 | `setDailyCap(warmup, 1 PHRS)` | [`0xbcc8e5813456c7f932d317edf96c9cc3aff7c3b43d2ea16dbce592e0d4014b4b`](https://atlantic.pharosscan.xyz/tx/0xbcc8e5813456c7f932d317edf96c9cc3aff7c3b43d2ea16dbce592e0d4014b4b) | 34294878 | 1 | warmup cap 1 PHRS |
| 3 | `authorize(B, 0.04)` — boundary-A tx #1 | [`0x637f4f3dbbf00fa0461c6500dfb92dfc18c82e815e16faf890fd2b4372a47fa6`](https://atlantic.pharosscan.xyz/tx/0x637f4f3dbbf00fa0461c6500dfb92dfc18c82e815e16faf890fd2b4372a47fa6) | 34294887 | 1 | **PASS**, sponsorSpent 0.015 → 0.055 |
| 4 | `authorize(B, 0.04)` — boundary-A tx #2 | [`0xf5abb0e2045b7b1bd28b021dab8ceb0a3a7fbf778bac0a5288b79c9659932480`](https://atlantic.pharosscan.xyz/tx/0xf5abb0e2045b7b1bd28b021dab8ceb0a3a7fbf778bac0a5288b79c9659932480) | 34294898 | 1 | **PASS**, sponsorSpent 0.055 → 0.095 |
| 5 | `authorize(warmup, 0.04)` — boundary-A tx #3, **must be rejected** | [`0x391cd9c6d3baebcaca364fa11b07c6a2dd332a9a6b88edb6f610be4bfcd650c1`](https://atlantic.pharosscan.xyz/tx/0x391cd9c6d3baebcaca364fa11b07c6a2dd332a9a6b88edb6f610be4bfcd650c1) | 34294955 | **0 (reverted)** | **REJECTED** — `SponsorQuotaExceeded` |

### Snapshots (boundary-A run, Dec 10)

| Snapshot | B spentToday | warmup spentToday | sponsorSpent | quota | contractBalance |
|---|---|---|---|---|---|
| Start (Dec 10) | 0.0 | 0.0 | 0.015 | 0.1 | 0.01 |
| After funding | 0.0 | 0.0 | 0.015 | 0.1 | **0.1** |
| After tx #1 (PASS) | 0.04 | 0.0 | 0.055 | 0.1 | 0.1 |
| After tx #2 (PASS) | **0.08** | 0.0 | **0.095** | 0.1 | 0.1 |
| After tx #3 (REJECTED) | 0.08 | 0.0 | 0.095 | 0.1 | 0.1 |

**Why the rejection is the quota, not anything else:** tx #3 came from a
*fresh* account (warmup wallet, 0 spent today, cap lifted to 1 PHRS, not
revoked) and the contract held 0.1 PHRS ≥ 0.04 — the daily cap, revocation,
and balance checks all pass, so the quota is the only binding check. The
revert reason is proven by raw `eth_call` revert data: selector
`0xa7e38bde` = `SponsorQuotaExceeded(spent=0.095, fee=0.04, quota=0.1)`.
(The `authorize.staticCall` wrapper prints only a bare "execution
reverted" — same RPC behaviour as §2 — so the reason was decoded from the
raw call data instead.) The rejected tx consumed no allowance and no quota
(sponsorSpent stayed 0.095). Full machine-readable record:
`deployments/evidence-track1-boundary-a.json`; run scripts:
`scripts/evidence-track1-boundary-a.js` (+ `-resume.js`, which landed the
step-5 rejection after the first script stopped on the bare revert string).

Local (`npx hardhat test`, test "boundary check A"): with A's daily cap
lifted to 1 PHRS so the quota is the binding constraint, two 0.05 PHRS
authorizations pass (sponsorSpent 0.1) and the third reverts with
`SponsorQuotaExceeded(0.1, 0.05, 0.1)` — the literal spec amounts, proven
locally; the live run above proves the same enforcement at the same 0.1
quota with the amounts the deployed contract's remaining headroom allows.

## 4. Fee attribution (boundary check B)

Who paid gas for each on-chain tx, and what the sponsor accounting charged.
Gas price was 1 gwei for all evidence txs (deploy: 1.000000001 gwei).

| Tx | Gas | Gas cost (PHRS) | Gas paid by | Sponsor accounting charged |
|---|---|---|---|---|
| Deploy | 702,460 | 0.00070246 | C (sponsor setup) | — |
| setDailyCap(A, 0.01) | 45,724 | 0.000045724 | C | — |
| authorize(A, 0.005) #1 | 98,018 | 0.000098018 | C (harness submitter) | 0.005 to A |
| authorize(B, 0.005) | 80,908 | 0.000080908 | C (harness submitter) | 0.005 to B |
| authorize(A, 0.005) #2 | 43,995 | 0.000043995 | C (harness submitter) | 0.005 to A |
| authorize(A, 0.005) #3 rejected | 31,247 | 0.000031247 | C (submitter's gas only) | **0 — rejected** |
| authorize(A, 0.005) #3 rejected (retry) | 31,247 | 0.000031247 | C (submitter's gas only) | **0 — rejected** |
| A revoke() | 44,562 | 0.000044562 | **A (own tx, not sponsored)** | — |
| authorize(A, 0.005) post-revoke rejected | 24,301 | 0.000024301 | C (submitter's gas only) | **0 — rejected** |
| **Total** | **1,102,462** | **0.001102462** | | **Sponsor accounting total: 0.015 PHRS** (A 0.01 + B 0.005) |

**Final balances (2026-12-09, after all evidence):** A 0.019934438 PHRS
(paid only its own revoke tx), B 0.019979 PHRS (untouched — B never paid
gas; its 0.005 was sponsor-accounted), C 0.0089211 PHRS, contract
0.01 PHRS (sponsor pool intact — accounting only, no PHRS left the pool
because `authorize` records the fee; in the native 0x53 flow the protocol
would debit the sponsor pool per tx).

**Sponsor-paid txs:** the two accepted authorizations for A (0.005 +
0.005 = 0.01 PHRS) and one for B (0.005 PHRS). **Not sponsor-paid:** the
two rejected 0.005 attempts and the post-revoke attempt (rejected, 0
charged), and A's own `revoke()` (paid by A).

### Boundary-A run (Dec 10) — gas and fee attribution

Gas price was 1 gwei for all boundary-A txs (network `eth_feeData`
suggested 10 gwei, actual receipts settled at 1 gwei).

| Tx | Gas | Gas cost (PHRS) | Gas paid by | Sponsor accounting charged |
|---|---|---|---|---|
| Fund contract +0.09 PHRS | 22,491 | 0.000022491 | C | — (pool top-up) |
| setDailyCap(B, 1 PHRS) | 45,736 | 0.000045736 | C | — |
| setDailyCap(warmup, 1 PHRS) | 45,736 | 0.000045736 | C | — |
| authorize(B, 0.04) #1 | 46,706 | 0.000046706 | C (harness submitter) | 0.04 to B |
| authorize(B, 0.04) #2 | 43,983 | 0.000043983 | C (harness submitter) | 0.04 to B |
| authorize(warmup, 0.04) rejected | 33,529 | 0.000033529 | C (submitter's gas only) | **0 — rejected** |
| **Total** | **238,181** | **0.000238181** | | **Sponsor accounting total: 0.08 PHRS** (B 0.08; cumulative sponsorSpent 0.015 + 0.08 = 0.095) |

**Balances after the boundary-A run (2026-12-10, verified via RPC):** A
0.010891 PHRS, B 0.002466 PHRS, C 0.012373911 PHRS, warmup 0.009979 PHRS,
contract 0.1 PHRS (sponsor pool intact — accounting only, no PHRS left the
pool because `authorize` records the fee; in the native 0x53 flow the
protocol would debit the sponsor pool per tx). Quota remaining: 0.005 PHRS.

## 5. Fee model + the 0x53 note (read this before judging)

- "0.005 PHRS tx" in this submission means a **sponsored fee of 0.005
  PHRS** accounted by `FeeCapSponsor.authorize(account, fee)`. The
  contract's `authorize` is the integration surface: the sponsorship path
  calls it before a sponsored tx executes, and `settle` corrects the books
  to the fee actually charged.
- The live evidence txs are `authorize` calls submitted by the sponsor
  (C) — that is why C paid their (small) gas. In the native flow, the
  **user's** tx (type 0x53) would trigger the sponsor check and the
  protocol would charge the sponsor pool; the cap/revocation logic is
  identical.
- **Update 2026-12-09 (spec found):** the type-0x53 / 8-field
  PaymentContext specification **has since been found and verified**
  from the primary source — PharosNetwork/pharos-proposal
  `proposals/sponsored_transaction.md` (status Draft), cross-checked
  against TriplePlayLabs/pharos-gasless `cli/lib/tx53.ts` and the
  proposal's own test vector. The shared sender is built and tested in
  `lib/tx53.cjs` (`test/tx53.test.js`, 18/18 passing, including the
  payer digest with the `0x00` magic byte). The router in Track 2
  already implements `willPay` on this spec; this contract does not
  (it predates the spec), so the re-run path for THIS deployment is the
  **EOA payer path** (no contract change, no redeploy): build the 0x53
  tx with `lib/tx53.cjs` (`signSponsoredTx` + `signAsEoaPayer`), name
  a funded EOA as `payer`, put the same calls as the relayer evidence
  in the body (`authorize` / `setDailyCap` / `revoke`), and broadcast
  with `eth_sendRawTransaction` once that payer's registry vault meets
  the water level (20 PHRS locked at P=1 gwei). The contract-payer path
  would need a thin `willPay` adapter deployed in front of this module;
  the module itself needs no change. See `track2/EVIDENCE.md §5` for
  the full spec summary and the worked 0x53 example.

## 6. Local tests

`npx hardhat test` — **10/10 passing** (2026-12-09):
deploy/cap/quota values; 2×0.005 pass + 3rd rejected (`DailyCapExceeded`);
rejected tx moves no accounting; post-revoke rejection (`SponsorRevoked`);
revoke isolation per account; daily reset on next UTC day; boundary A
(2×0.05 pass, 3rd `SponsorQuotaExceeded`); fee-attribution events; `settle`
releases over-estimated fees; insufficient sponsor balance guard.

## 7. Open items (not hidden)

1. **Boundary A live** — DONE 2026-12-10 (~11:43 +07), see §3: contract
   funded to 0.1 PHRS, two 0.04 authorizations passed, third rejected
   on-chain with `SponsorQuotaExceeded` (per-tx 0.04 instead of the spec's
   0.05 because 0.015 was already spent on Dec 9; structure identical).
2. **Native 0x53 re-run** — spec found and sender built (see §5 above).
   Re-run the evidence through a real 0x53 tx via the EOA payer path
   (no redeploy) once a payer vault meets the 20 PHRS water level.
3. **Warmup tx** — DONE 2026-12-09: the warmup wallet
   `0x89b64d664546111BC3593b13eBCB34924a1483ee` sent its first tx
   (self-transfer 0.001 PHRS, tx
   `0x772bef41f1a9e8c7c169a5cebcddfde0b3b37ae46bdf734677ab48d2586aab25`,
   block 34256188, status 1); balance 0.009979 PHRS. See `WARMUP.md`.
4. **Contract verification** — `hardhat verify` fails: neither
   `api.socialscan.io/.../command_api/contract` nor
   `pharos-testnet.socialscan.io/api` returns a compatible JSON API
   (HTML/redirect). Source is in the repo; verification can be retried if
   Pharos publishes a verifier endpoint.
5. **Daily reset live** — the UTC-day reset is proven locally
   (`evm_increaseTime`); a live next-day re-authorization was not run
   (would need a second day + fresh cap state; A is now revoked on this
   deployment — a fresh deployment can demonstrate it if reviewers ask).

## 8. Reproduce

See `README.md`. One command for the local suite: `npx hardhat test`.
Live re-run: `node scripts/run-atlantic.mjs evidence-track1.js`
(needs the pack env file; it replays the same steps on a fresh deployment —
note A is revoked on the current deployment, so re-run against a new deploy).
