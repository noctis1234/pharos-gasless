# DEMO VIDEO SCRIPT — Track 3: GaslessOnboarding (1–2 minutes)

**Format:** screen recording, 1–2 minutes. Narration in Vietnamese or
English (if Vietnamese, add English captions — required by the challenge).
Show the terminal + the explorer (https://atlantic.pharosscan.xyz) + the
repo. No private keys on screen at any point — only public addresses and
tx hashes. The new user's wallet address (warmup wallet) is public and
safe to show; its private key must never appear.

**Total target:** ~90 seconds.

---

## 0:00–0:10 — What this is (10s)

**On screen:** README.md open, contract address visible.
**Say:** "Track 3 — GaslessOnboarding. A new user who has never sent a
transaction completes their first on-chain action gaslessly, and the same
signed action can never be replayed. On Pharos Atlantic Testnet. Contract:
0xD93D…14ce."

## 0:10–0:35 — The gasless first action (25s)

**On screen:** terminal, the evidence run (or the explorer page of the
first tx).
**Say:** "This wallet is brand new — zero balance, zero transactions. It
signs its onboarding action off-chain. The sponsor submits it and pays
the fee. The action executes, the user is onboarded, and the wallet still
has zero transactions — it never sent anything."
**Show:** tx `0x4f9d1b19…c4fdf` (block 34255020), status Success; snapshot
warmup onboarded = true, nonce 1, on-chain tx count 0, sponsor charged
0.005 PHRS.

## 0:35–0:55 — The replay is rejected (20s)

**On screen:** explorer page of the rejected replay tx, status Failed.
**Say:** "Now the exact same signed action is submitted again. The
contract rejects it on-chain — the nonce was already used. The sponsor is
charged nothing for the replay."
**Show:** tx `0x050db721…3414` (block 34255123), status Failed; snapshot
sponsorSpent still 0.01. (The second user's replay,
tx `0x46f5053f…fafe`, block 34255134, was rejected the same way.)

## 0:55–1:15 — Fee attribution + close (20s)

**On screen:** EVIDENCE.md §4 table (or the terminal fee table).
**Say:** "Fee attribution: the sponsor paid 0.005 PHRS for the new user
and 0.005 for the second user. The three replay attempts cost the sponsor
zero. Local tests: 16 out of 16 passing, including forged signatures,
expired actions, and the 0.1 PHRS quota boundary check. Code and
reproduction steps are in the repo."
**End card:** repo URL + contract address + explorer link.

---

## Recording checklist

- [ ] Terminal font large enough to read at 1080p.
- [ ] Explorer tabs pre-opened: contract page + the key txs (deploy,
      first-use action, second action, two replays).
- [ ] Never show `cohort_53.env`, `warmup-wallet.md`, private keys, or any
      `.env` file.
- [ ] Captions: if narrating in Vietnamese, add English captions.
- [ ] Keep it under 2:00. Cut pauses, not content.
- [ ] Upload (unlisted is fine) and put the link in the submission form.

## Key links (for the video description)

- Contract: https://atlantic.pharosscan.xyz/address/0xD93Db5BB7A42673843d677DEEA9eF56167B114ce
- Deploy tx: https://atlantic.pharosscan.xyz/tx/0x59fd39cdb148ad7c2efc98368703633ea969b7e016790a4160ced6640b519009
- First-use action: https://atlantic.pharosscan.xyz/tx/0x4f9d1b19e70234526fbd45efca50d8a78e0d6ee248a80ad15d6e7600002c4fdf
- Replay rejected: https://atlantic.pharosscan.xyz/tx/0x050db7215da10491db18031223ab0c4e4c1489028862b355f949abbbc9373414
- Evidence: track3/EVIDENCE.md in the repo (all tx hashes + snapshots + fee table)
