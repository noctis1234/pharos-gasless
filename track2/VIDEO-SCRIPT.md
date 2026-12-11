# DEMO VIDEO SCRIPT — Track 2: GaslessSwapRouter (1–2 minutes)

**Format:** screen recording, 1–2 minutes. Narration in Vietnamese or
English (if Vietnamese, add English captions — required by the challenge).
Show the swap interface + the terminal + the explorer
(https://atlantic.pharosscan.xyz) + the repo. No private keys on screen at
any point — only public addresses and tx hashes.

**Total target:** ~90 seconds.

---

## 0:00–0:10 — What this is (10s)

**On screen:** README.md open, router address visible.
**Say:** "Track 2 — GaslessSwapRouter. A swap router where the sponsor
pays the fee and the sponsorship and the swap happen in the same
transaction. On Pharos Atlantic Testnet. Router:
0xF0F6…51DA. The pool is a self-deployed constant-product AMM, because no
third-party DEX exists on Atlantic yet."
**Show:** router `0xF0F69Bc00fbC1CeCC6949F4bBA0e736e8A5D51DA`, pool
`0x4b529f49F2b877520E83345849ccb28dBD4F0e5f`, token pUSD
`0x20Ddc876673BCd3C15e084c6B271abde9855162a`.

## 0:10–0:35 — Estimate, then the sponsored swap (25s)

**On screen:** `track2/interface.html` open in the browser.
**Say:** "The interface shows the estimated fee before anything is
executed. One click quotes the swap: 0.001 PHRS in, about 0.89 pUSD out,
sponsored fee 0.005 PHRS — paid by the sponsor, not by the user."
**Show:** estimate for 0.001 PHRS → 0.886517 pUSD out, fee 0.005 PHRS.
Then the swap itself: tx `0x730e97a1…9b61b` (block 34256031), status
Success; B received 0.886517 pUSD, sponsor charged 0.005 PHRS.
**Then:** "A second user swapped right after — boundary check B, two
concurrent sponsored swaps." tx `0x00f2400c…7a754` (block 34256040),
A received 0.709427 pUSD, sponsor charged 0.005.

## 0:35–0:55 — The failed swap costs the sponsor nothing (20s)

**On screen:** explorer page of the reverted tx, status Failed.
**Say:** "Now a swap with an impossible slippage floor — the minimum
output is one unit above what the pool can pay. The whole transaction
reverts on-chain, fee authorization included, so the sponsor is charged
zero for the failed swap."
**Show:** tx `0xaa7c929a…84e4` (block 34256633), status Failed;
sponsorSpent stayed 0.025 PHRS and pool reserves unchanged at 0.013 PHRS
/ 4.929912 pUSD.

## 0:55–1:15 — Fee attribution + close (20s)

**On screen:** EVIDENCE.md §4 table (or the terminal fee table).
**Say:** "Fee attribution: five sponsored swaps, sponsor paid 0.015 for B
and 0.01 for A — 0.025 PHRS total. The failed swap cost the sponsor
nothing. Local tests: 24 out of 24 for the router, plus 18 for the native
0x53 sender — including the official proposal test vector. The native
0x53 transaction is built and ready to broadcast once the sponsor vault
meets the 20 PHRS water level. Code and reproduction steps are in the
repo."
**End card:** repo URL + router address + explorer link.

---

## Recording checklist

- [ ] Terminal font large enough to read at 1080p.
- [ ] Explorer tabs pre-opened: router page + the key txs (deploy, B
      swap, A swap, failed swap).
- [ ] Interface tab pre-opened (`track2/interface.html`) with the
      0.001 PHRS estimate already loaded.
- [ ] Never show `cohort_53.env`, `warmup-wallet.md`, private keys, or any
      `.env` file.
- [ ] Captions: if narrating in Vietnamese, add English captions.
- [ ] Keep it under 2:00. Cut pauses, not content.
- [ ] Upload (unlisted is fine) and put the link in the submission form.

## Key links (for the video description)

- Router: https://atlantic.pharosscan.xyz/address/0xF0F69Bc00fbC1CeCC6949F4bBA0e736e8A5D51DA
- Pool: https://atlantic.pharosscan.xyz/address/0x4b529f49F2b877520E83345849ccb28dBD4F0e5f
- Deploy tx: https://atlantic.pharosscan.xyz/tx/0x23b0392c6a8f09b17a4ab723957ae2ee1e7209952a1e7626a8201a5b73f05b06
- B swap: https://atlantic.pharosscan.xyz/tx/0x730e97a1e62695c0ef99092061fabb16198757d325d37246ab3520153059b61b
- A swap: https://atlantic.pharosscan.xyz/tx/0x00f2400c7c482072eb580ba34370a97e0a4146cac5cc50082a1d918753f7a754
- Failed swap: https://atlantic.pharosscan.xyz/tx/0xaa7c929a04c64c26b7b62f9af3158cd78888f8ea6f6af62ecef7e74b019c84e4
- Evidence: track2/EVIDENCE.md in the repo (all tx hashes + snapshots + fee table)
