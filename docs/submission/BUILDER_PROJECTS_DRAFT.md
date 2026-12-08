# Builder → Projects submission draft

Submission readiness: pending a GitHub repository evidence link and a website reviewers can open. The current internal preview requires Vercel Authentication. See the [Portal Projects form](https://portal.genlayer.foundation/submit-contribution).

## Project fields

- **Name:** Amendment Floor
- **Primary tag:** Governance. Optional focus: Quorum Enforcement.
- **One-liner (180 character maximum):** Track which committee ballots carry across editorial amendments and which require fresh consent when a motion changes materially.
- **Description (1,000 character maximum):** Amendment Floor helps committees preserve voter consent when a motion changes after voting begins. GenLayer validators compare the frozen versions and classify the change. The contract applies each voter's recorded preference, links carried ballots to their original version, and resets every ballot after a material amendment. The live Studionet case follows a library equipment motion from a spelling correction to a tenfold increase in the spending cap. A separate live control shows that changing permission into an obligation also clears prior ballots. The completed case gives stewards a way to inspect the rulings, each version's tally, and the provenance of the votes.
- **Network:** GenLayer Studionet (chain 61999; canonical RPC `https://studio.genlayer.com/api`)
- **Website (required):** Pending a stable reviewer-accessible URL. [Internal Vercel preview](https://amendment-floor-preview-6l7cnmzd9-wattxs-projects.vercel.app) redirects signed-out visitors to SSO.
- **GitHub:** [Amendment Floor source](https://github.com/JWattjr/amendment-floor).
- **Source revision:** `sha256:d92f6eca0cb8d29f303423dd75a066a9bb261de24ed6e47d4990b11df479f9b4` (SHA-256 of the pinned contract source and generated `dist/` files; refresh after any code or deployment-config change)
- **Main contract:** [`0xA2991d9ce10601eE134D3C89b506F8dE8AdE551a`](https://explorer-studio.genlayer.com/address/0xA2991d9ce10601eE134D3C89b506F8dE8AdE551a) (CLOSED / `NO_QUORUM`; final tally 1 YES / 0 NO / 2 awaiting, quorum 2)
- **Semantic-control contract:** [`0x64Dd06cAFe5B2aaeE9Ae2A02210a0450f222C1e0`](https://explorer-studio.genlayer.com/address/0x64Dd06cAFe5B2aaeE9Ae2A02210a0450f222C1e0) (separate open test-only record)

## How to review

1. Open Amendment Floor and select **Inspect this amendment**. Compare the two motions and check the ballot list under the material ruling.
2. Select **Inspect the spelling correction** to see the editorial ruling. Compare V01 and V02 and look for carried ballots and Tomi's reaffirmation.
3. Select **Refresh contract read**. Confirm the latest read is from Studionet, then follow **Open GenLayer Explorer contract**. The separate semantic-control contract is linked in the evidence below.

**Expected verification outcome (500 character maximum):** The spelling correction is EDITORIAL. Ada and Kemi carry their votes, and Tomi reaffirms. Raising the cap from 10,000 to 100,000 credits is MATERIAL. Only Ada's fresh YES counts in V03, which closes as NO_QUORUM with 1 YES, 0 NO, and 2 awaiting (quorum 2). The semantic control shows an EDITORIAL paraphrase and a MATERIAL change from permission to obligation.

## Evidence entries

Add each item as a separate evidence entry; the Explorer links below were opened and matched to these exact Studionet addresses:

- **GitHub Repository (required):** [Amendment Floor repository](https://github.com/JWattjr/amendment-floor).

1. **GenLayer Explorer Contract — main motion** — [direct Studionet contract page](https://explorer-studio.genlayer.com/address/0xA2991d9ce10601eE134D3C89b506F8dE8AdE551a).
2. **GenLayer Explorer Contract — semantic controls** — [direct Studionet contract page](https://explorer-studio.genlayer.com/address/0x64Dd06cAFe5B2aaeE9Ae2A02210a0450f222C1e0).
3. **Decisive transaction — editorial spelling correction** — [validator judgment](https://explorer-studio.genlayer.com/tx/0x3007bc26cc4aabdbd6055d71483a1f53ded401cf246a1204d083b42e050ffc1b) and [adoption](https://explorer-studio.genlayer.com/tx/0x2a188b18319768a36536ca632ee29d65b39218394cb364d2cf562556bcf092ea), both finalized successfully.
4. **Decisive transaction — material amount change** — [validator judgment](https://explorer-studio.genlayer.com/tx/0x574e2b18a87ae18b8f3c6245d1f38bd13104eecafdad7e4ca928a8594c23e71c) and [adoption](https://explorer-studio.genlayer.com/tx/0xf23de3aa6e826b54f5e51c55246ff269e37d4e25c827c1f0dce3b5bb4e43132b), both finalized successfully.
5. **Semantic permission paraphrase** — [validator judgment](https://explorer-studio.genlayer.com/tx/0xd130b4218e9196aecf7d518fa4c43cb1cdd1874ca114ad89f827a298a6c11d9b) and [adoption](https://explorer-studio.genlayer.com/tx/0x5424a20e46f989c1d2bddbd1b242762067427f38c0774f1f92b06355ce0446b0), finalized as EDITORIAL / `surface_wording`.
6. **Semantic permission-to-obligation change** — [validator judgment](https://explorer-studio.genlayer.com/tx/0xca026bc749a14af99a745a158d949d7dc0f4ca503439cf7efb82b76e035160de) and [adoption](https://explorer-studio.genlayer.com/tx/0x2797aaaffa712e632a15e74c216955dacb876ef40d1675d624ef6eacb9c01ee6), finalized as MATERIAL / `obligation`.
7. **Final close transaction — NO_QUORUM** — [finalized on the Studionet Explorer](https://explorer-studio.genlayer.com/tx/0x16aa104a52d56e74e8a74b9f520b34441d5636396e871219ad24da264e4713b9).
8. **Source revision** — `sha256:d92f6eca0cb8d29f303423dd75a066a9bb261de24ed6e47d4990b11df479f9b4`.
9. **Read-only verification output** — [`proof/final-verification.json`](../../proof/final-verification.json) contains the closed main state and the separate semantic-control state; both historical digests and tallies recomputed successfully. The pre-close snapshot remains in [`proof/pre-close-verification.json`](../../proof/pre-close-verification.json).

The main motion has closed as `NO_QUORUM`; the separate semantic-control contract remains open as a test-only record. The Explorer contract address links are separate required evidence entries and cannot be replaced by transaction or source links. This remains a draft: no Portal form is submitted and repository visibility is unchanged.
