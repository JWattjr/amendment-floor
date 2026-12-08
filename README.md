# Amendment Floor

Amendment Floor is a committee voting record for motions that change after voting begins. Voters choose whether their ballot may carry across editorial changes. GenLayer validators compare frozen motion versions; contract code applies voter identity, permission, deadlines, carry preferences, and tally rules.

The signed-out page opens to a fictional community equipment fund case. The sample is labeled **LOCAL PREVIEW** until the configured Studionet contract is read successfully. Historical tallies, latest contract reads, and browser-saved transaction submissions stay separate.

The current protected review deployment is [Amendment Floor](https://amendment-floor-preview-6l7cnmzd9-wattxs-projects.vercel.app). Vercel Authentication remains enabled; the deployment serves the stable Studionet configuration and does not use a shared domain alias.

## Requirements

- Node.js 20 or later and npm
- Python 3.12 or later with `genlayer-test==0.30.0rc2` and `genlayer-py==0.19.0rc2` for direct tests
- `genvm-linter==0.11.1rc2`
- GenLayer CLI 0.40.1 or later for Studio tooling; the live runner uses the pinned `genlayer-js` dependency directly

The contract pins `py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0` and uses the v0.6 API. The browser and deployment use `genlayer-js@2.2.0`.

## Install and build

```powershell
npm ci
npm run bundle:sdk
npm run build
npm run source:hash
npm run dev
```

Open `http://localhost:4173`. `npm run build` writes the static site to `dist/`. `npm run bundle:sdk` creates the local browser bundle from the pinned SDK.

## Contract checks

```powershell
genvm-lint check contracts/amendment_floor.py --json
$env:PYTHONPATH = (Resolve-Path .test-deps).Path
$env:GENVM_PREBUILT_DIR = (Resolve-Path .test-deps/genvm).Path
python -m pytest tests/direct/ -v
```

The direct suite passed 12 scenarios against the unmodified contract and pinned v0.6 runner. Model responses are mocked in direct mode; the Studio workflow below is the multi-validator proof.

## Target network: stable GenLayer Studionet

The application targets the hosted stable Studio environment, not Bradbury:

- GenLayer RPC and wallet endpoint: `https://studio.genlayer.com/api`
- Chain ID: `61999`
- Explorer: `https://explorer-studio.genlayer.com`
- Contract address path: `/address/<contract-address>`
- Transaction path: `/tx/<transaction-hash>`

The public endpoint currently reports the v0.6 fee configuration (`sim_getFeeConfig.enabled=true`). Studio's block-zero hash is all zeroes, so the application verifies chain ID and the configured Studio fee capability instead of treating that placeholder as a unique genesis identity. The SDK's `studionet` chain definition binds the canonical RPC and consensus deployment together.

## Studionet contracts

- Main committee motion: [0xA2991d9ce10601eE134D3C89b506F8dE8AdE551a](https://explorer-studio.genlayer.com/address/0xA2991d9ce10601eE134D3C89b506F8dE8AdE551a)
- Separate semantic-control motion: [0x64Dd06cAFe5B2aaeE9Ae2A02210a0450f222C1e0](https://explorer-studio.genlayer.com/address/0x64Dd06cAFe5B2aaeE9Ae2A02210a0450f222C1e0)

The first contract is the featured app motion; it closed as `NO_QUORUM` at 1 YES / 0 NO / 2 awaiting (quorum 2). The second is a separate test-only control used to verify a faithful permission paraphrase and a material permission-to-obligation change; it remains open. Both address links were opened on the Studionet Explorer. The complete transaction ledger and final latest-final reads are in `proof/manifest.json` and `proof/final-verification.json`.

Official references: [GenLayer networks](https://docs.genlayer.com/developers/networks), [GenLayerJS](https://docs.genlayer.com/api-references/genlayer-js), and [Studio limitations](https://docs.genlayer.com/developers/intelligent-contracts/tools/genlayer-studio/limitations).

## Run the live Studio proof

`scripts/studionet-demo.mjs` uses four new, dedicated demo signers. It does not modify the existing GenLayer CLI accounts. Private keys are kept in the ignored local path `.run-logs/studionet/demo-accounts.json` and are never printed.

First, provision one faucet GEN to each dedicated account and verify each balance:

```powershell
npm run live:studionet -- --fund-only
```

Then deploy the featured motion and semantic-control motion and run their transactions:

```powershell
npm run live:studionet
```

The runner checks the canonical chain ID and fee configuration, verifies faucet balances, estimates v0.6 fees, and saves each transaction hash before waiting for consensus finalization. It resumes from `.run-logs/studionet/run.json` and refuses to duplicate a submitted step. The main motion deadline is frozen at deployment; after the amendment scenarios finish, the runner waits for that deadline and closes voting. The two-hour window gives validator judgments time to finish without changing shared Studionet time.

Expected main-case checkpoints:

1. V01: 2 YES / 1 NO.
2. Editorial spelling correction: 1 YES / 1 NO / 1 awaiting; Tomi's reaffirmation restores 2 YES / 1 NO.
3. Material cap increase: 0 YES / 0 NO / 3 awaiting; Ada's fresh vote yields 1 YES / 0 NO / 2 awaiting.
4. After the frozen deadline, the final version closes and records `PASSED`, `DEFEATED`, or `NO_QUORUM` from its votes.

The semantic-control contract checks the faithful permission paraphrase as `EDITORIAL / surface_wording`, then changes `may` to `must` at the same cap and checks `MATERIAL / obligation`. Every contract address and transaction hash is recorded separately in the ignored run ledger before handoff.

## Configure the browser for the deployed contract

After a finalized successful main deployment, update `frontend/deployment.json` with the address from the saved receipt:

```json
{
  "mode": "deployed",
  "networkName": "GenLayer Studionet",
  "genlayerChain": "studionet",
  "genlayerRpc": "https://studio.genlayer.com/api",
  "chainId": 61999,
  "chainRpc": "https://studio.genlayer.com/api",
  "identityCheck": "chain-id-and-studio-fee-config",
  "contractAddress": "0xDEPLOYED_CONTRACT_ADDRESS",
  "contractExplorerBase": "https://explorer-studio.genlayer.com/address/",
  "transactionExplorerBase": "https://explorer-studio.genlayer.com/tx/"
}
```

Then rebuild and refresh the protected preview deployment. The UI performs a successful `get_state` read before replacing its local sample with chain data. Wallet actions require the connected wallet to use chain 61999; the contract enforces the frozen proposer and voter roster.

## Read-only verification

After deployment, run:

```powershell
$env:AMENDMENT_FLOOR_CONTRACT = '0xDEPLOYED_CONTRACT_ADDRESS'
npm run verify:state
```

The verifier checks the canonical Studionet chain ID and fee configuration, reads `get_state` with `latest-final`, recomputes every motion digest and tally, checks ballot attribution and editorial carry rules, and prints the finalized decisions. It sends no transaction.

## Scaling path

One contract per motion keeps committees and cases independent. The current contract supports up to 50 voters and 4,000 characters per motion, but stores version, ballot, and proposal history in one JSON document. Read/write cost and response size grow with that history. For larger committees or long-running motions, migrate to indexed snapshots and bounded page methods while retaining the same digest, voter, and judgment bindings. See [Scaling Amendment Floor](docs/SCALING.md).

## Review and submission artifacts

- [Product scope](PRODUCT.md)
- [Architecture and state transitions](docs/ARCHITECTURE.md)
- [Acceptance and proof plan](docs/ACCEPTANCE.md)
- [Scaling design](docs/SCALING.md)
- [Design direction](docs/DESIGN_DIRECTION.md)
- [Proof manifest](proof/manifest.json)
- [Builder → Projects draft](docs/submission/BUILDER_PROJECTS_DRAFT.md)
- [Continuation prompt](CONTINUE.md)

For each deployed contract, the reviewer handoff includes an opened direct GenLayer Explorer contract-address link as a separate **GenLayer Explorer Contract** evidence entry. Transaction evidence and source revision are separate entries. No Portal form is submitted and no repository visibility is changed.
