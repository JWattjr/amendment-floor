import { createHash } from 'node:crypto';
import { createClient } from 'genlayer-js';
import { studionet } from 'genlayer-js/chains';

const address = process.env.AMENDMENT_FLOOR_CONTRACT;
if (!/^0x[0-9a-f]{40}$/i.test(address || '')) {
  throw new Error('Set AMENDMENT_FLOOR_CONTRACT to the deployed contract address.');
}
const genlayerRpc = process.env.AMENDMENT_FLOOR_GENLAYER_RPC || 'https://studio.genlayer.com/api';
if (genlayerRpc !== 'https://studio.genlayer.com/api') {
  throw new Error('The deployed project target is stable Studionet at https://studio.genlayer.com/api.');
}
const chain = { ...studionet };
const client = createClient({ chain });
const actualChainId = await client.getChainId();
if (actualChainId !== 61999) throw new Error(`Studionet RPC returned chain ID ${actualChainId}, expected 61999.`);
const feeConfig = await client.request({ method: 'sim_getFeeConfig', params: [] });
if (feeConfig?.enabled !== true) throw new Error('The configured Studio RPC does not have the verified v0.6 fee lifecycle.');
const raw = await client.readContract({
  address, functionName: 'get_state', args: [], transactionHashVariant: 'latest-final',
});
const state = typeof raw === 'string' ? JSON.parse(raw) : raw;
if (state?.schema !== 'org.genlayer.amendment-floor.state') throw new Error('The address is not an Amendment Floor contract.');

const fail = (message) => { throw new Error(`Read-only verification failed: ${message}`); };
const digest = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const voters = state.eligibleVoters || [];
if (new Set(voters.map((voter) => voter.address.toLowerCase())).size !== voters.length) fail('duplicate voter wallet in frozen roster');

const versions = state.versions || [];
for (const [index, version] of versions.entries()) {
  if (version.version !== index + 1) fail(`version sequence breaks at ${index + 1}`);
  if (version.motionDigest !== digest(version.motionText)) fail(`version ${version.version} digest does not match frozen text`);
  if ((version.ballots || []).length !== voters.length) fail(`version ${version.version} ballot slots do not match the frozen roster`);
  let yes = 0;
  let no = 0;
  for (const [voterIndex, ballot] of version.ballots.entries()) {
    if (!ballot) continue;
    if (ballot.voter.toLowerCase() !== voters[voterIndex].address.toLowerCase()) fail(`version ${version.version} ballot ${voterIndex} is not attributed to its roster wallet`);
    if (ballot.version !== version.version) fail(`version ${version.version} ballot has a different version number`);
    if (ballot.choice === 'YES') yes += 1;
    else if (ballot.choice === 'NO') no += 1;
    else fail(`version ${version.version} has an unknown ballot choice`);
    if (ballot.ballotType === 'CARRIED' && version.judgment?.decision !== 'EDITORIAL') fail(`version ${version.version} carries a ballot without an EDITORIAL ruling`);
  }
  const expected = { yes, no, awaiting: voters.length - yes - no };
  if (Object.keys(expected).some((key) => expected[key] !== version.tally?.[key])) {
    fail(`version ${version.version} tally does not match its effective ballots`);
  }
}

const decisions = versions.slice(1).map((version) => ({
  version: version.version,
  decision: version.judgment?.decision || 'UNFINALIZED',
  criterion: version.judgment?.criterion || '',
  tally: version.tally,
}));
const result = {
  network: 'GenLayer Studionet',
  chainId: actualChainId,
  genlayerRpc,
  contract: address,
  currentVersion: state.currentVersion,
  status: state.status,
  result: state.result || null,
  proposer: state.proposer,
  eligibleVoters: voters.length,
  quorumRequired: state.quorumRequired,
  decisions,
  currentTally: versions[state.currentVersion - 1]?.tally,
  allHistoricalDigestsAndTalliesVerified: true,
};
console.log(JSON.stringify(result, null, 2));
