import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAccount, createClient, isSuccessful } from 'genlayer-js';
import { studionet } from 'genlayer-js/chains';
import { generatePrivateKey } from 'viem/accounts';
import { getAddress } from 'viem';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runDir = path.join(root, '.run-logs', 'studionet');
const secretPath = path.join(runDir, 'demo-accounts.json');
const runPath = path.join(runDir, 'run.json');
const rpcUrl = 'https://studio.genlayer.com/api';
const chainId = 61999;
const minBalance = 1_000_000_000_000_000_000n;
const now = () => Math.floor(Date.now() / 1000);
const hashText = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
let rpcId = 0;
let run;

async function persist(file, value, mode) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, mode ? { mode } : undefined);
  await rename(temporary, file);
}

async function readJson(file) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function rpc(method, params = []) {
  const response = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`${method} returned HTTP ${response.status}`);
  const payload = await response.json();
  if (payload.error) throw new Error(`${method} failed (${payload.error.code}): ${payload.error.message}`);
  return payload.result;
}

async function verifyNetwork() {
  const rawChainId = await rpc('eth_chainId');
  if (Number.parseInt(rawChainId, 16) !== chainId) {
    throw new Error(`Studionet RPC returned chain ID ${rawChainId}; expected ${chainId}.`);
  }
  const fees = await rpc('sim_getFeeConfig');
  if (fees?.enabled !== true) throw new Error('Studionet does not report the v0.6 fee lifecycle required by this build.');
  const genesis = await rpc('eth_getBlockByNumber', ['0x0', false]);
  if (genesis?.hash !== `0x${'0'.repeat(64)}`) {
    throw new Error(`Unexpected Studionet genesis response: ${genesis?.hash || 'missing hash'}`);
  }
  return { chainId, rpc: rpcUrl, genesisHash: genesis.hash, feePolicyEnabled: fees.enabled };
}

async function loadAccounts() {
  let bundle = await readJson(secretPath);
  if (!bundle) {
    const labels = ['proposer', 'ada', 'tomi', 'kemi'];
    bundle = {
      network: 'studionet',
      accounts: Object.fromEntries(labels.map((label) => {
        const privateKey = generatePrivateKey();
        const account = createAccount(privateKey);
        return [label, { address: getAddress(account.address), privateKey }];
      })),
    };
    await persist(secretPath, bundle, 0o600);
    console.log('Created four dedicated Studionet demo signers in the ignored local run directory. Private keys are not printed.');
  }
  if (bundle.network !== 'studionet') throw new Error('The saved demo signer file belongs to another network.');
  for (const [label, value] of Object.entries(bundle.accounts || {})) {
    if (!value?.privateKey || !/^0x[0-9a-f]{64}$/i.test(value.privateKey)) throw new Error(`Missing local private key for ${label}.`);
    const account = createAccount(value.privateKey);
    if (getAddress(account.address) !== getAddress(value.address)) throw new Error(`The saved address for ${label} does not match its local key.`);
    value.address = getAddress(account.address);
  }
  if (Object.keys(bundle.accounts).length !== 4) throw new Error('The demo requires one proposer and three dedicated voter signers.');
  return bundle;
}

async function fundAccounts(bundle) {
  for (const [label, value] of Object.entries(bundle.accounts)) {
    const address = getAddress(value.address);
    let balance = BigInt(await rpc('eth_getBalance', [address, 'latest']));
    if (balance < minBalance) {
      console.log(`Requesting 1 faucet GEN for the dedicated ${label} signer.`);
      await rpc('sim_fundAccount', [address, Number(minBalance)]);
      balance = BigInt(await rpc('eth_getBalance', [address, 'latest']));
    }
    if (balance < minBalance) throw new Error(`Studionet faucet balance check failed for ${label} (${address}).`);
    console.log(`${label}: funded by Studio faucet; verified balance ${balance} wei.`);
  }
}

async function loadRun(network, bundle) {
  run = await readJson(runPath);
  if (run) {
    if (run.network?.chainId !== chainId || run.network?.rpc !== rpcUrl) {
      throw new Error('The saved run belongs to another GenLayer network; refusing to reuse it.');
    }
    if (JSON.stringify(run.accounts) !== JSON.stringify(Object.fromEntries(
      Object.entries(bundle.accounts).map(([label, item]) => [label, item.address]),
    ))) throw new Error('The saved run does not match the local demo signers.');
    return;
  }
  const deadline = now() + 2 * 60 * 60;
  run = {
    application: 'Amendment Floor',
    network,
    accounts: Object.fromEntries(Object.entries(bundle.accounts).map(([label, item]) => [label, item.address])),
    votingDeadline: deadline,
    reviewWindowSeconds: 2 * 60 * 60,
    contracts: { main: null, semanticControl: null },
    updatedAt: new Date().toISOString(),
  };
  await saveRun();
}

async function saveRun() {
  run.updatedAt = new Date().toISOString();
  await persist(runPath, run);
}

const makeClient = (account) => createClient({ chain: studionet, account });
const roster = (bundle) => JSON.stringify([
  { name: 'Ada Okafor', address: bundle.accounts.ada.address },
  { name: 'Tomi Bello', address: bundle.accounts.tomi.address },
  { name: 'Kemi Danjuma', address: bundle.accounts.kemi.address },
]);

function attachHashCapture(client, onHash) {
  const sendRaw = client.sendRawTransaction.bind(client);
  client.sendRawTransaction = async (request) => {
    const hash = await sendRaw(request);
    await onHash(hash);
    return hash;
  };
}

async function waitForSuccess(client, hash, label) {
  console.log(`Waiting for ${label} to finalize: ${hash}`);
  const receipt = await client.waitForFinalization({
    hash,
    interval: 5_000,
    retries: 1_440,
    fullTransaction: true,
  });
  if (!isSuccessful(receipt)) {
    const outcome = `${receipt.statusName || receipt.status || 'UNKNOWN'} / ${receipt.txExecutionResultName || receipt.txExecutionResult || 'UNKNOWN'}`;
    throw new Error(`${label} reached ${outcome}; the contract action is not counted as successful.`);
  }
  return receipt;
}

async function deploy(contractKey, motionText, bundle) {
  let contract = run.contracts[contractKey];
  if (!contract) {
    contract = {
      address: '',
      deploymentHash: '',
      deploymentEnvelopeHash: '',
      deployment: null,
      actions: {},
      motionText,
      motionDigest: hashText(motionText),
    };
    run.contracts[contractKey] = contract;
    await saveRun();
  }
  if (contract.motionText !== motionText || contract.motionDigest !== hashText(motionText)) {
    throw new Error(`Saved ${contractKey} motion does not match the requested source text.`);
  }
  const proposer = createAccount(bundle.accounts.proposer.privateKey);
  const client = makeClient(proposer);
  if (!contract.address && !contract.deploymentHash) {
    const code = await readFile(path.join(root, 'contracts', 'amendment_floor.py'));
    const estimate = await client.estimateTransactionFees();
    attachHashCapture(client, async (hash) => {
      contract.deploymentEnvelopeHash = hash;
      contract.deploymentHash = hash;
      contract.deploymentStatus = 'SUBMITTED';
      await saveRun();
      console.log(`${contractKey} deployment hash saved: ${hash}`);
    });
    const hash = await client.deployContract({
      account: proposer,
      code: new Uint8Array(code),
      args: [motionText, roster(bundle), BigInt(run.votingDeadline), BigInt(run.reviewWindowSeconds)],
      fees: { distribution: estimate.distribution, feeValue: estimate.feeValue },
    });
    contract.deploymentHash = hash;
    await saveRun();
  }
  if (!contract.address) {
    const receipt = await waitForSuccess(client, contract.deploymentHash, `${contractKey} deployment`);
    const address = receipt.txDataDecoded?.contractAddress
      || receipt.contractAddress
      || receipt.data?.contractAddress
      || receipt.data?.contract_address
      || receipt.tx_data?.contract_address;
    if (!/^0x[0-9a-f]{40}$/i.test(address || '')) {
      contract.deploymentStatus = 'FINALIZED_ADDRESS_UNRESOLVED';
      contract.deploymentReceipt = {
        transactionHash: contract.deploymentHash,
        statusName: receipt.statusName,
        executionResult: receipt.txExecutionResultName,
      };
      await saveRun();
      throw new Error(`The ${contractKey} deployment succeeded but the SDK did not return its contract address. The hash and receipt are saved; resume lookup without redeploying.`);
    }
    contract.address = getAddress(address);
    contract.deploymentStatus = 'FINALIZED_SUCCESS';
    contract.deploymentReceipt = {
      transactionHash: contract.deploymentHash,
      statusName: receipt.statusName,
      executionResult: receipt.txExecutionResultName,
    };
    await saveRun();
    console.log(`${contractKey} deployed successfully at ${contract.address}.`);
  }
  return { contract, client };
}

async function readState(client, contract) {
  const raw = await client.readContract({
    address: contract.address,
    functionName: 'get_state',
    args: [],
    transactionHashVariant: 'latest-final',
  });
  const state = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (state?.schema !== 'org.genlayer.amendment-floor.state') throw new Error(`Unexpected contract state at ${contract.address}.`);
  return state;
}

async function action(contractKey, actionKey, functionName, args, actor, label) {
  const contract = run.contracts[contractKey];
  if (!contract?.address) throw new Error(`The ${contractKey} contract is not deployed.`);
  const account = createAccount(actor.privateKey);
  const client = makeClient(account);
  contract.actions ||= {};
  let entry = contract.actions[actionKey] || null;
  if (!entry?.transactionHash) {
    console.log(`Estimating the Studionet fee for ${label}.`);
    const estimate = await client.estimateTransactionFeesForWrite({
      account,
      address: contract.address,
      functionName,
      args,
    });
    entry = { label, functionName, statusName: 'PREPARED' };
    contract.actions[actionKey] = entry;
    await saveRun();
    attachHashCapture(client, async (hash) => {
      entry.envelopeHash = hash;
      entry.transactionHash = hash;
      entry.statusName = 'SUBMITTED';
      entry.submittedAt = new Date().toISOString();
      await saveRun();
      console.log(`${label} transaction hash saved: ${hash}`);
    });
    const hash = await client.writeContract({
      account,
      address: contract.address,
      functionName,
      args,
      fees: {
        distribution: estimate.distribution,
        feeValue: estimate.feeValue,
        ...(estimate.messageAllocations ? { messageAllocations: estimate.messageAllocations } : {}),
      },
    });
    entry.transactionHash = hash;
    await saveRun();
  }
  const receipt = await waitForSuccess(client, entry.transactionHash, label);
  entry.statusName = receipt.statusName;
  entry.executionResult = receipt.txExecutionResultName;
  entry.finalizedAt = new Date().toISOString();
  await saveRun();
  return readState(client, contract);
}

async function requireTally(client, contractKey, versionNumber, expected, label) {
  const state = await readState(client, run.contracts[contractKey]);
  const version = state.versions.find((item) => item.version === versionNumber);
  const tally = version?.tally;
  if (!tally || tally.yes !== expected.yes || tally.no !== expected.no || tally.awaiting !== expected.awaiting) {
    throw new Error(`${label}: expected ${expected.yes} YES / ${expected.no} NO / ${expected.awaiting} awaiting; read ${JSON.stringify(tally)}.`);
  }
  console.log(`${label}: ${tally.yes} YES / ${tally.no} NO / ${tally.awaiting} awaiting (latest-final read).`);
  run.contracts[contractKey].lastVerifiedTally = { version: versionNumber, ...tally };
  await saveRun();
  return state;
}

async function mainWorkflow(bundle) {
  const original = 'The committee may purchase library equipmnt using up to 10,000 credits.';
  const spelling = 'The committee may purchase library equipment using up to 10,000 credits.';
  const amount = 'The committee may purchase library equipment using up to 100,000 credits.';
  const { contract, client } = await deploy('main', original, bundle);

  let state = await readState(client, contract);
  if (state.currentVersion === 1 && state.versions[0].tally.yes === 0 && state.versions[0].tally.no === 0) {
    await action('main', 'voteAdaV1', 'vote', [1n, state.motionDigest, 'YES', true], bundle.accounts.ada, 'Ada votes YES on V01 with editorial carry enabled');
  }
  state = await readState(client, contract);
  if (!state.versions[0].ballots[1]) {
    await action('main', 'voteTomiV1', 'vote', [1n, state.motionDigest, 'YES', false], bundle.accounts.tomi, 'Tomi votes YES on V01 for this version only');
  }
  state = await readState(client, contract);
  if (!state.versions[0].ballots[2]) {
    await action('main', 'voteKemiV1', 'vote', [1n, state.motionDigest, 'NO', true], bundle.accounts.kemi, 'Kemi votes NO on V01 with editorial carry enabled');
  }
  await requireTally(client, 'main', 1, { yes: 2, no: 1, awaiting: 0 }, 'Original V01 tally');

  state = await readState(client, contract);
  if (state.currentVersion === 1 && state.pendingProposalId === 0) {
    await action('main', 'proposeSpelling', 'propose_amendment', [spelling], bundle.accounts.proposer, 'Propose spelling correction');
  }
  state = await readState(client, contract);
  const spellingProposal = state.proposals.find((item) => item.proposedText === spelling);
  if (state.currentVersion === 1 && spellingProposal?.status === 'PENDING') {
    state = await action('main', 'judgeSpelling', 'judge_amendment', [], bundle.accounts.proposer, 'GenLayer judges spelling correction');
  }
  if (state.currentVersion === 1 && state.pendingProposalId) {
    state = await action('main', 'adoptSpelling', 'adopt_amendment', [], bundle.accounts.proposer, 'Adopt spelling correction');
  }
  state = await requireTally(client, 'main', 2, { yes: 1, no: 1, awaiting: 1 }, 'Editorial carry-forward V02 tally');
  const v2 = state.versions[1];
  if (v2.ballots[1]?.ballotType !== 'VOTED') {
    await action('main', 'reaffirmTomiV2', 'vote', [2n, v2.motionDigest, 'YES', false], bundle.accounts.tomi, 'Tomi reaffirms YES on V02');
  }
  await requireTally(client, 'main', 2, { yes: 2, no: 1, awaiting: 0 }, 'V02 after Tomi reaffirms');

  state = await readState(client, contract);
  if (state.currentVersion === 2 && state.pendingProposalId === 0) {
    await action('main', 'proposeAmount', 'propose_amendment', [amount], bundle.accounts.proposer, 'Propose 10,000 to 100,000 credit change');
  }
  state = await readState(client, contract);
  const amountProposal = state.proposals.find((item) => item.proposedText === amount);
  if (state.currentVersion === 2 && amountProposal?.status === 'PENDING') {
    state = await action('main', 'judgeAmount', 'judge_amendment', [], bundle.accounts.proposer, 'GenLayer judges the amount change');
  }
  if (state.currentVersion === 2 && state.pendingProposalId) {
    state = await action('main', 'adoptAmount', 'adopt_amendment', [], bundle.accounts.proposer, 'Adopt material amount change');
  }
  state = await requireTally(client, 'main', 3, { yes: 0, no: 0, awaiting: 3 }, 'Material change resets all V03 ballots');
  const v3 = state.versions[2];
  if (v3.ballots[0]?.ballotType !== 'VOTED') {
    await action('main', 'freshVoteAdaV3', 'vote', [3n, v3.motionDigest, 'YES', true], bundle.accounts.ada, 'Ada casts fresh YES on materially changed V03');
  }
  state = await requireTally(client, 'main', 3, { yes: 1, no: 0, awaiting: 2 }, 'V03 after fresh authorization');
  for (const [index, expected] of [
    { yes: 2, no: 1, awaiting: 0 },
    { yes: 2, no: 1, awaiting: 0 },
    { yes: 1, no: 0, awaiting: 2 },
  ].entries()) {
    const tally = state.versions[index].tally;
    if (tally.yes !== expected.yes || tally.no !== expected.no || tally.awaiting !== expected.awaiting) {
      throw new Error(`Historical tally V${index + 1} changed unexpectedly.`);
    }
  }
  return state;
}

async function semanticWorkflow(bundle) {
  const initial = 'The committee may purchase library equipment using up to 100,000 credits.';
  const paraphrase = 'The committee is permitted to purchase library equipment with a ceiling of 100,000 credits.';
  const obligation = 'The committee must purchase library equipment with a ceiling of 100,000 credits.';
  const { contract, client } = await deploy('semanticControl', initial, bundle);

  let state = await readState(client, contract);
  if (!state.versions[0].ballots[0]) {
    await action('semanticControl', 'voteAdaV1', 'vote', [1n, state.motionDigest, 'YES', true], bundle.accounts.ada, 'Semantic control: initial YES');
  }
  state = await readState(client, contract);
  if (state.currentVersion === 1 && !state.pendingProposalId) {
    await action('semanticControl', 'proposeParaphrase', 'propose_amendment', [paraphrase], bundle.accounts.proposer, 'Propose faithful permission paraphrase');
  }
  state = await readState(client, contract);
  let proposal = state.proposals.find((item) => item.proposedText === paraphrase);
  if (state.currentVersion === 1 && proposal?.status === 'PENDING') {
    state = await action('semanticControl', 'judgeParaphrase', 'judge_amendment', [], bundle.accounts.proposer, 'GenLayer judges faithful paraphrase');
  }
  if (state.currentVersion === 1 && state.pendingProposalId) {
    state = await action('semanticControl', 'adoptParaphrase', 'adopt_amendment', [], bundle.accounts.proposer, 'Adopt faithful paraphrase');
  }
  state = await readState(client, contract);
  if (state.versions[1]?.judgment?.decision !== 'EDITORIAL' || state.versions[1]?.judgment?.criterion !== 'surface_wording') {
    throw new Error('The permission paraphrase was not finalized as EDITORIAL / surface_wording.');
  }
  await requireTally(client, 'semanticControl', 2, { yes: 1, no: 0, awaiting: 2 }, 'Faithful permission paraphrase carries only Ada’s authorized ballot');

  state = await readState(client, contract);
  if (state.currentVersion === 2 && !state.pendingProposalId) {
    await action('semanticControl', 'proposeObligation', 'propose_amendment', [obligation], bundle.accounts.proposer, 'Propose permission-to-obligation change');
  }
  state = await readState(client, contract);
  proposal = state.proposals.find((item) => item.proposedText === obligation);
  if (state.currentVersion === 2 && proposal?.status === 'PENDING') {
    state = await action('semanticControl', 'judgeObligation', 'judge_amendment', [], bundle.accounts.proposer, 'GenLayer judges permission-to-obligation change');
  }
  if (state.currentVersion === 2 && state.pendingProposalId) {
    state = await action('semanticControl', 'adoptObligation', 'adopt_amendment', [], bundle.accounts.proposer, 'Adopt material obligation change');
  }
  state = await readState(client, contract);
  if (state.versions[2]?.judgment?.decision !== 'MATERIAL' || state.versions[2]?.judgment?.criterion !== 'obligation') {
    throw new Error('The may-to-must change was not finalized as MATERIAL / obligation.');
  }
  await requireTally(client, 'semanticControl', 3, { yes: 0, no: 0, awaiting: 3 }, 'Material obligation change clears all prior ballots');
  return state;
}

async function closeMainVoting(bundle) {
  const contract = run.contracts.main;
  const client = makeClient(createAccount(bundle.accounts.proposer.privateKey));
  let state = await readState(client, contract);
  if (state.status === 'CLOSED') return state;
  const remaining = Number(state.votingDeadline) - now();
  if (remaining > 0) {
    console.log(`All amendment scenarios are verified. Waiting ${remaining} seconds for the frozen voting deadline before closing V03.`);
    await new Promise((resolve) => setTimeout(resolve, (remaining + 1) * 1000));
  }
  state = await action('main', 'closeVoting', 'close_voting', [], bundle.accounts.proposer, 'Close voting at the frozen deadline');
  const final = state.versions[state.currentVersion - 1];
  if (state.status !== 'CLOSED' || final.status !== 'CLOSED' || !['PASSED', 'DEFEATED', 'NO_QUORUM'].includes(state.result)) {
    throw new Error('The final close receipt succeeded but the contract’s final result is incomplete.');
  }
  console.log(`Final result: ${state.result}; final tally ${final.tally.yes} YES / ${final.tally.no} NO / ${final.tally.awaiting} awaiting.`);
  return state;
}

async function main() {
  const network = await verifyNetwork();
  const bundle = await loadAccounts();
  await fundAccounts(bundle);
  if (process.argv.includes('--fund-only')) {
    console.log('Dedicated demo accounts are ready. No contract or governance transaction was sent.');
    return;
  }
  await loadRun(network, bundle);
  if (run.votingDeadline <= now() && run.contracts.main?.actions?.closeVoting?.statusName !== 'FINALIZED') {
    throw new Error('The saved main motion deadline has already passed before the full workflow completed. Existing transaction hashes remain in the run ledger; do not redeploy until reviewed.');
  }
  console.log(`Running resumable Amendment Floor proof on stable Studionet (chain ${chainId}).`);
  const mainState = await mainWorkflow(bundle);
  const semanticState = await semanticWorkflow(bundle);
  const finalState = await closeMainVoting(bundle);
  run.completedAt = new Date().toISOString();
  run.verified = {
    main: {
      currentVersion: mainState.currentVersion,
      historicalTallies: mainState.versions.map((version) => ({ version: version.version, ...version.tally })),
      finalStatus: finalState.status,
      result: finalState.result,
      finalTally: finalState.versions.at(-1).tally,
    },
    semanticControl: {
      decisions: semanticState.versions.slice(1).map((version) => ({
        version: version.version,
        decision: version.judgment.decision,
        criterion: version.judgment.criterion,
        tally: version.tally,
      })),
    },
  };
  await saveRun();
  console.log(`Saved complete Studio transaction and state evidence to ${path.relative(root, runPath)}.`);
}

main().catch((error) => {
  console.error(`Studionet run stopped: ${error.message}`);
  process.exitCode = 1;
});
