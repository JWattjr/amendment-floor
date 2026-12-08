# Acceptance and proof plan

## Contract behavior

- A, B, and C vote YES, YES, and NO. A and C opt into editorial carry-forward; B stays exact-version-only. Version 1 tallies 2 YES, 1 NO.
- Fixing only “equipmnt” to “equipment” is EDITORIAL. A and C carry; B awaits: 1 YES, 1 NO, 1 awaiting. B's own reaffirmation restores 2 YES, 1 NO.
- Raising 10,000 to 100,000 credits is MATERIAL. All voters await. A's fresh YES yields 1 YES, 0 NO, 2 awaiting.
- Changing “may purchase” to “must purchase” is MATERIAL under obligation. A faithful paraphrase of permission to purchase with the same cap is EDITORIAL.
- INSUFFICIENT and unfinalized judgments carry no ballots.

## Adversarial and boundary checks

- Unauthorized proposal, vote, adoption, or close behavior is rejected.
- Exact-only ballots never carry; an opted-in ballot carries only for EDITORIAL.
- A duplicate vote or duplicate reaffirmation cannot increase the tally.
- A reaffirmation replaces one carried ballot and retains its superseded event in history.
- Stale base version, base digest, proposal ID, or proposed digest prevents judgment adoption.
- Only one proposal can be pending. Expiry at the exact cutoff is rejected; expiry after it leaves motion and ballot state unchanged.
- Voting at the exact deadline succeeds; voting after it fails; closing at the deadline fails and closing after it succeeds.
- Prior version tallies and ballot provenance remain unchanged after adoption.
- Quorum, strict passage, tie, defeat, and no-quorum outcomes are computed from final-version eligible ballots.

## Network proof

- Deploy the pinned v0.6 contract to stable GenLayer Studionet using dedicated faucet-funded demo accounts.
- Verify the canonical `https://studio.genlayer.com/api` endpoint reports chain ID 61999 and `sim_getFeeConfig.enabled=true`. Studio returns an all-zero block-zero hash; verify its chain ID and fee configuration rather than using that placeholder as a unique genesis.
- Save each transaction hash before polling. Require a finalized receipt with successful execution; transaction lifecycle finality alone is insufficient.
- Verify each deployed contract address, network, source, and read state through a separate direct GenLayer Explorer contract URL at `https://explorer-studio.genlayer.com/address/<address>`.
- Submit and finalize the spelling and numeric-cap judgments, then verify votes, adoption, tally history, and close after the frozen deadline.
- Record the semantic obligation case and paraphrase control separately, identifying whether each is live or local-only.

## Browser proof

- Open the local app signed out and verify the featured change, affected voters, current and historical tallies, and permanent inspection link. Separately confirm the protected hosted preview still requires Vercel authentication.
- Inspect the desktop and 390px mobile layouts.
- Confirm wallet actions remain gated until a supported wallet is connected and the active network matches the deployed contract.
- Confirm pending, finalized success, and failed receipts have distinct labels.
