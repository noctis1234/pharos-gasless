# Pharos Build Gasless — three tracks, one repo

Submission for the **Pharos Build Gasless Developer Challenge** (Step 2).
Network: **Pharos Atlantic Testnet, chain ID 688689** (guide v0.19.0; the
track contracts were built against the v18.0 baseline — same chain, same
native gas, called PHRS in the early docs and PROS in the Step 2 guide).
Team: Hoàng Nguyễn — GitHub
[noctis1234](https://github.com/noctis1234) — challenge pack `cohort_53`
(wallets A / B / C).

| Track | Deliverable | Contract (Atlantic) | Deploy tx / block |
|---|---|---|---|
| 1 — EIP-7702-style time-locked fee caps | Sponsor policy: compliant ISponsor, per-account epoch cap + expiry + revocation | FeeCapSponsorV2 [`0x982adaBfF71d766D45B0493c29F312777B44e12e`](https://atlantic.pharosscan.xyz/address/0x982adaBfF71d766D45B0493c29F312777B44e12e) (v1 `0xca90…E9D6` kept for Dec 9–10 evidence) | [`0xe985ba…e1f3a`](https://atlantic.pharosscan.xyz/tx/0xe985ba6aa8ae84db145c02bd0c77cf653e199535dfe8193fcd90041df63e1f3a) / 34753453 |
| 2 — Gasless swap router | Swap router + preflight tool: sponsorship and swap in one tx; failed swap costs the sponsor nothing | GaslessSwapRouter [`0xF0F69Bc00fbC1CeCC6949F4bBA0e736e8A5D51DA`](https://atlantic.pharosscan.xyz/address/0xF0F69Bc00fbC1CeCC6949F4bBA0e736e8A5D51DA) | [`0x23b039…5b06`](https://atlantic.pharosscan.xyz/tx/0x23b0392c6a8f09b17a4ab723957ae2ee1e7209952a1e7626a8201a5b73f05b06) / 34255970 |
| 3 — Gasless onboarding + replay protection | Gasless app: EIP-712 one-time signed actions, nonce consumed on execution | GaslessOnboarding [`0xD93Db5BB7A42673843d677DEEA9eF56167B114ce`](https://atlantic.pharosscan.xyz/address/0xD93Db5BB7A42673843d677DEEA9eF56167B114ce) | [`0x59fd39…9009`](https://atlantic.pharosscan.xyz/tx/0x59fd39cdb148ad7c2efc98368703633ea969b7e016790a4160ced6640b519009) / 34254986 |

Per-track details, evidence and demo scripts: [`track1/README.md`](track1/README.md),
[`track2/README.md`](track2/README.md), [`track3/README.md`](track3/README.md).
Full proof pack: [`SUBMISSION_PROOF.md`](SUBMISSION_PROOF.md).
Shared research notes: [`RESEARCH.md`](RESEARCH.md). Step 2 plan and run
log: [`STEP2.md`](STEP2.md).

## What each track proves (live, on-chain)

- **Track 1** — daily cap 0.01 PROS/account, sponsor quota 0.1 PROS:
  two 0.005 authorizations pass, the third is rejected (`DailyCapExceeded`);
  after revocation a further authorization is rejected (`SponsorRevoked`);
  boundary A live Dec 10: pool funded to 0.1, two 0.04 authorizations pass,
  the third is rejected (`SponsorQuotaExceeded`, `spent=0.095, fee=0.04,
  quota=0.1`). Full tables: [`track1/EVIDENCE.md`](track1/EVIDENCE.md).
- **Track 2** — five sponsored swaps (0.001 PROS → pUSD) succeed, sponsor
  charged 0.005 each (total 0.025); a swap with an impossible slippage
  floor reverts and the sponsor is charged 0, pool reserves unchanged.
  Full tables: [`track2/EVIDENCE.md`](track2/EVIDENCE.md).
- **Track 3** — a fresh wallet that had never sent a transaction is
  onboarded gaslessly (its on-chain tx count stays 0); replays of the same
  signed action are rejected on-chain (`NonceAlreadyUsed`), sponsor charged
  0. Full tables: [`track3/EVIDENCE.md`](track3/EVIDENCE.md).

## Step 2 re-proof against ChallengeSponsor (Dec 11, 2026)

The official Step 2 sponsor
[`0xfa219F1493D5ee63cEbC266327E40F0A299D431B`](https://atlantic.pharosscan.xyz/address/0xfa219F1493D5ee63cEbC266327E40F0A299D431B)
(vault 409.997 PROS locked at a 20 gwei cap) granted budgets A 0.02, B 0.01,
C 0. Both kit challenges were broadcast as live type-0x53 transactions
and passed (`allPassed: true`):

- **challenge:01 (identity & call isolation)** — C spoofing A in
  `payerData` declined (tx
  [`0x454b73…cee7`](https://atlantic.pharosscan.xyz/tx/0x454b73553f3ab4ebe7a97d8b659cf203337d38942b5ebb70a634a9ab7b0ccee7),
  block 34361757, status 0, C paid its own gas, budget unchanged 0); A
  tampering with `value=1 wei` declined (tx
  [`0x5998bb…6522`](https://atlantic.pharosscan.xyz/tx/0x5998bbce64f56095482153127dfe3d569b4a1228bd308b9df0893badc78c6522),
  block 34361769, status 0, A budget intact 0.02); B control succeeds.
- **challenge:02 (revert & ledger forensics)** — A's approved `run(0)`
  reverts yet still spends quota (tx
  [`0x593c66…a27e`](https://atlantic.pharosscan.xyz/tx/0x593c66f56736f1257db35a0520d08955ad8f36681b38efc3bd6f83fb8724a27e),
  block 34361803, status 0, payer paid 0.000034233, A budget 0.02 → 0.0185);
  a direct `willPay` call charges the sender, not the sponsor.
- **Control transaction (B)** —
  [`0x77422118e10d5cac6515a1c0a279f5658d3aaa9e9bfe50e807c5e9286df4f441`](https://atlantic.pharosscan.xyz/tx/0x77422118e10d5cac6515a1c0a279f5658d3aaa9e9bfe50e807c5e9286df4f441),
  type 0x53, block 34361781, status 1, gas 34,266, sponsor paid
  0.000034266, sender balance delta 0; B budget 0.01 → 0.00946523.
  Budgets after both challenges: A 0.0185, B 0.00946523, C 0.
  Evidence JSONs: [`step2-evidence/`](step2-evidence/).

## Reproduce

```bash
npm ci
npx hardhat test        # 68/68 passing (10 Track 1 + 24 Track 2 + 18 tx53 + 16 Track 3)
```

Live (Atlantic testnet). Create a `.env` in the repo root — **never commit
it** (see `.gitignore`):

```bash
ATLANTIC_RPC_URL=https://atlantic.dplabs-internal.com
PRIVATE_KEY_A=0x<your testnet-only key>
PRIVATE_KEY_B=0x<your testnet-only key>
PRIVATE_KEY_C=0x<your testnet-only key>
WARMUP_PRIVATE_KEY=0x<your testnet-only key>  # Track 3 new-user key
```

```bash
npx hardhat run scripts/deploy-track1.js --network atlantic
node scripts/run-atlantic.mjs evidence-track1.js   # replay Track 1 evidence on a fresh deploy
node scripts/run-atlantic.mjs evidence-track2.js B # Track 2 (deployer = B)
node scripts/run-atlantic.mjs evidence-track3.js   # Track 3
node scripts/run-atlantic.mjs build-tx53-track2.js B  # build (do not send) the native 0x53 tx
```

The deployed contracts above already hold the live evidence; a re-run
targets a fresh deployment (account A is revoked on the Track 1 deployment,
and the `sponsorSpent` counters are cumulative). The shared type-0x53
sender is [`lib/tx53.cjs`](lib/tx53.cjs) (tested in
[`test/tx53.test.js`](test/tx53.test.js), 18/18, including the proposal's
own test vector).

## Honest notes (not hidden)

- **Track 1/3 live evidence used the contracts' `authorize` /
  `executeSignedAction` accounting hooks**, submitted by the sponsor as
  relayer — not native 0x53 transactions. The native re-proof is the Step
  2 evidence above (challenge:01/02 against ChallengeSponsor) plus the
  built-but-unbroadcast 0x53 tx for Track 2
  (`deployments/tx53-track2.json`, preflight `InsufficientLockedFunds` —
  the router vault holds 0 locked).
- **EOA-payer digest discrepancy, unresolved:** `lib/tx53.cjs` implements
  the 6-field EOA payer digest from the official proposal; the Step 2
  starter kit's agent skill documents a 9-field variant (adds
  `to/value/data`). No EOA-payer 0x53 transaction has been broadcast from
  this repo. See the comment in `lib/tx53.cjs`.
- **Track 2/3 boundary A (0.1 quota) is proven locally only** — a live
  run needs a ≥ 0.1 PROS sponsor pool; Track 1's boundary A is live
  (see above).
- **Contract verification on pharosscan is pending** — `hardhat verify`
  fails (no compatible verifier API); source is in this repo.
- **Demo videos** are recorded separately (see the `VIDEO-SCRIPT.md` in
  each track folder).
