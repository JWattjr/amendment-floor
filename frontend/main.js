const $ = (id) => document.getElementById(id);
const PREVIEW = {
  schema: 'org.genlayer.amendment-floor.state',
  schemaVersion: 1,
  proposer: '0x0000000000000000000000000000000000000001',
  eligibleVoters: [
    { name: 'Ada Okafor', address: '0x1111111111111111111111111111111111111111' },
    { name: 'Tomi Bello', address: '0x2222222222222222222222222222222222222222' },
    { name: 'Kemi Danjuma', address: '0x3333333333333333333333333333333333333333' },
  ],
  quorumRequired: 2,
  passageRule: 'YES must exceed NO after quorum is met',
  votingDeadline: 0,
  currentVersion: 3,
  status: 'OPEN',
  result: '',
  pendingProposalId: 0,
  nextProposalId: 3,
  nextBallotId: 9,
  proposals: [],
  versions: [
    {
      version: 1,
      motionText: 'The committee may purchase library equipmnt using up to 10,000 credits.',
      motionDigest: 'local-preview-v1', status: 'SUPERSEDED',
      tally: { yes: 2, no: 1, awaiting: 0 }, result: '', sourceProposalId: 0,
      judgment: null,
      ballots: [
        { ballotId: 1, version: 1, voter: '0x1111111111111111111111111111111111111111', choice: 'YES', carryPreference: true, ballotType: 'VOTED', originVersion: 1, recordedAt: 0, supersedesBallotId: 0, carriedFromVersion: 0 },
        { ballotId: 2, version: 1, voter: '0x2222222222222222222222222222222222222222', choice: 'YES', carryPreference: false, ballotType: 'VOTED', originVersion: 1, recordedAt: 0, supersedesBallotId: 0, carriedFromVersion: 0 },
        { ballotId: 3, version: 1, voter: '0x3333333333333333333333333333333333333333', choice: 'NO', carryPreference: true, ballotType: 'VOTED', originVersion: 1, recordedAt: 0, supersedesBallotId: 0, carriedFromVersion: 0 },
      ], ballotEvents: [],
    },
    {
      version: 2,
      motionText: 'The committee may purchase library equipment using up to 10,000 credits.',
      motionDigest: 'local-preview-v2', status: 'SUPERSEDED',
      tally: { yes: 2, no: 1, awaiting: 0 }, result: '', sourceProposalId: 1,
      judgment: { decision: 'EDITORIAL', oldPassage: 'equipmnt', newPassage: 'equipment', criterion: 'surface_wording', explanation: 'Only a spelling error changes; the authorized action, cap and conditions remain.', proposalId: 1, baseVersion: 1, baseDigest: 'local-preview-v1', proposedDigest: 'local-preview-v2', judgedAt: 0 },
      ballots: [
        { ballotId: 4, version: 2, voter: '0x1111111111111111111111111111111111111111', choice: 'YES', carryPreference: true, ballotType: 'CARRIED', originVersion: 1, recordedAt: 0, supersedesBallotId: 0, carriedFromVersion: 1 },
        { ballotId: 6, version: 2, voter: '0x2222222222222222222222222222222222222222', choice: 'YES', carryPreference: false, ballotType: 'VOTED', originVersion: 2, recordedAt: 0, supersedesBallotId: 0, carriedFromVersion: 0 },
        { ballotId: 5, version: 2, voter: '0x3333333333333333333333333333333333333333', choice: 'NO', carryPreference: true, ballotType: 'CARRIED', originVersion: 1, recordedAt: 0, supersedesBallotId: 0, carriedFromVersion: 1 },
      ], ballotEvents: [],
    },
    {
      version: 3,
      motionText: 'The committee may purchase library equipment using up to 100,000 credits.',
      motionDigest: 'local-preview-v3', status: 'OPEN',
      tally: { yes: 1, no: 0, awaiting: 2 }, result: '', sourceProposalId: 2,
      judgment: { decision: 'MATERIAL', oldPassage: 'up to 10,000 credits', newPassage: 'up to 100,000 credits', criterion: 'amount', explanation: 'The authorized cap increases tenfold. Every voter must decide on this version again.', proposalId: 2, baseVersion: 2, baseDigest: 'local-preview-v2', proposedDigest: 'local-preview-v3', judgedAt: 0 },
      ballots: [
        { ballotId: 8, version: 3, voter: '0x1111111111111111111111111111111111111111', choice: 'YES', carryPreference: false, ballotType: 'VOTED', originVersion: 3, recordedAt: 0, supersedesBallotId: 0, carriedFromVersion: 0 },
        null,
        null,
      ], ballotEvents: [],
    },
  ],
};

let config = null;
let chainClient = null;
let contractState = null;
let connectedAccount = '';
let provider = null;
let readAt = '';
let submitting = false;
const RECEIPTS_KEY = 'amendment-floor.wallet-receipts.v1';
const TERMINAL = new Set(['FINALIZED', 'CANCELED', 'CANCELLED', 'FAILED', 'UNDELIVERED']);
const CONSENSUS_EVENTS = new Set([
  '0xdab9102861c7483a187584d6371d88316f005af507982ccf95c110879f3ed5a5',
  '0x8620e7f03a280a3d2aa84bd41ba19524c2d7f1dbfa9d79cb81877b0f8c963f9b',
]);

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}
function words(value) { return String(value ?? '').replaceAll('_', ' ').toLowerCase(); }
function shortAddress(value = '') { return value ? `${value.slice(0, 6)}…${value.slice(-4)}` : 'Unknown wallet'; }
function formatNumber(value) { return String(Number(value ?? 0)).padStart(2, '0'); }
function toast(message) {
  const target = $('toast');
  target.textContent = message;
  target.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { target.hidden = true; }, 4800);
}
function setWalletStatus(message, type = '') {
  const status = $('walletStatus');
  status.textContent = message;
  status.className = `wallet-status ${type}`.trim();
}
function chainConfig() {
  const chain = window.GenLayer?.chains?.[config?.genlayerChain];
  if (!chain) throw new Error(`GenLayerJS does not provide ${config?.genlayerChain || 'the configured network'}.`);
  if (!config?.genlayerRpc) throw new Error('A verified GenLayer node RPC is required for contract reads and writes.');
  return {
    ...chain,
    rpcUrls: {
      ...chain.rpcUrls,
      default: { ...chain.rpcUrls?.default, http: [config.genlayerRpc] },
    },
  };
}
function glClient(withWallet = false, walletProvider = provider) {
  const options = { chain: chainConfig() };
  if (withWallet) Object.assign(options, { account: connectedAccount, provider: walletProvider });
  return window.GenLayer.createClient(options);
}
function isLive() {
  return config?.mode === 'deployed'
    && /^0x[0-9a-f]{40}$/i.test(config?.contractAddress || '')
    && /^https:\/\//i.test(config?.genlayerRpc || '');
}
function getReceiptItems() {
  try { return JSON.parse(localStorage.getItem(RECEIPTS_KEY) || '[]'); } catch { return []; }
}
function saveReceipt(item) {
  const list = getReceiptItems().filter((entry) => entry.hash !== item.hash);
  localStorage.setItem(RECEIPTS_KEY, JSON.stringify([...list, item].slice(-40)));
  renderReceipts();
}
function updateReceipt(hash, changes) {
  const list = getReceiptItems().map((entry) => entry.hash === hash ? { ...entry, ...changes } : entry);
  localStorage.setItem(RECEIPTS_KEY, JSON.stringify(list));
  renderReceipts();
}
function renderReceipts() {
  const items = getReceiptItems().slice().reverse();
  $('receiptCount').textContent = `${String(items.length).padStart(2, '0')} RECORDED`;
  if (!items.length) {
    $('receiptList').innerHTML = '<li class="empty-receipt">No wallet submissions in this browser.</li>';
    return;
  }
  $('receiptList').innerHTML = items.map((item) => {
    const finalized = item.status === 'FINALIZED';
    const failed = item.outcome === 'FAILURE' || (TERMINAL.has(item.status) && !finalized);
    const type = item.outcome === 'SUCCESS' ? 'success' : failed ? 'failure' : 'pending';
    const status = finalized ? (item.outcome === 'SUCCESS' ? 'FINALIZED · EXECUTION SUCCESS'
      : failed ? 'FINALIZED · EXECUTION FAILED' : 'FINALIZED · EXECUTION UNVERIFIED') : item.status || 'SUBMITTED';
    const id = item.consensusHash || item.hash;
    const base = item.consensusHash ? config.transactionExplorerBase : config.chainTransactionExplorerBase;
    return `<li class="receipt-item"><span>${escapeHtml(item.label)}<code>${escapeHtml(id)}</code><span class="receipt-status ${type}">${escapeHtml(status)}</span></span><a href="${escapeHtml(base + id)}" target="_blank" rel="noreferrer">Inspect ↗</a></li>`;
  }).join('');
}
function evidenceFor(version) { return version?.judgment || null; }
function voterName(state, wallet, index) {
  const voter = state.eligibleVoters?.find((entry) => entry.address?.toLowerCase() === wallet?.toLowerCase());
  return voter?.name || `Voter ${String.fromCharCode(65 + index)}`;
}
function ballotState(ballot) {
  if (!ballot) return { label: 'AWAITING', detail: 'Fresh authorization required', className: 'state-awaiting' };
  if (ballot.ballotType === 'CARRIED') return { label: `${ballot.choice} · CARRIED`, detail: `From V${String(ballot.carriedFromVersion).padStart(2, '0')} · opted in`, className: 'state-carried' };
  return { label: `${ballot.choice} · FRESH`, detail: ballot.carryPreference ? 'Recorded with editorial carry preference' : 'Exact version only', className: ballot.choice === 'YES' ? 'state-yes' : 'state-no' };
}
function renderBallotList(state, version) {
  const ballots = version.ballots || [];
  $('materialBallots').innerHTML = (state.eligibleVoters || []).map((voter, index) => {
    const ballot = ballots[index];
    const status = ballotState(ballot);
    return `<div class="ballot-row"><span class="ballot-person"><b>${String.fromCharCode(65 + index)}</b><span>${escapeHtml(voter.name || shortAddress(voter.address))}<small>${escapeHtml(status.detail)}</small></span></span><span class="ballot-state ${status.className}">${escapeHtml(status.label)}</span></div>`;
  }).join('');
}
function renderTally(tally, version) {
  $('currentTally').innerHTML = `<div><strong>${formatNumber(tally.yes)}</strong><span>YES</span></div><div><strong>${formatNumber(tally.no)}</strong><span>NO</span></div><div><strong>${formatNumber(tally.awaiting)}</strong><span>AWAITING</span></div>`;
  $('tallyVersion').textContent = `V${String(version.version).padStart(2, '0')} · ${version.status === 'CLOSED' ? 'CLOSED' : 'OPEN'}`;
}
function renderHistory(state) {
  const versions = state.versions || [];
  $('historyLedger').innerHTML = versions.map((version, index) => {
    const tally = version.tally || {};
    const judgment = evidenceFor(version);
    const previous = versions[index - 1];
    const evidence = judgment
      ? `<p><s>${escapeHtml(judgment.oldPassage)}</s> <b aria-hidden="true">→</b> <strong>${escapeHtml(judgment.newPassage)}</strong></p><small>${escapeHtml(words(judgment.decision))} · ${escapeHtml(words(judgment.criterion))}</small>`
      : `<p>${escapeHtml(version.motionText || '')}</p><small>Frozen at deployment · ${state.eligibleVoters?.length || 0} eligible voters</small>`;
    const voters = (state.eligibleVoters || []).map((voter, voterIndex) => {
      const ballot = version.ballots?.[voterIndex];
      return `${String.fromCharCode(65 + voterIndex)} ${ballot ? ballot.choice + (ballot.ballotType === 'CARRIED' ? ' carried' : '') : 'awaits'}`;
    }).join(' / ');
    const current = index === versions.length - 1;
    const target = current ? 'inspect-material' : 'history-v' + version.version;
    return `<article class="history-entry ${current ? 'history-current' : ''}" id="history-v${version.version}"><div class="history-index"><span>V${String(version.version).padStart(2, '0')}</span><span class="registration-mini" aria-hidden="true"></span></div><div class="history-motion"><h3>${current ? 'Current motion' : `Version ${String(version.version).padStart(2, '0')}`}${judgment ? ` · ${escapeHtml(words(judgment.decision))}` : ''}</h3>${evidence}<small class="digest-line">${previous ? `Based on V${String(previous.version).padStart(2, '0')}` : 'Original motion'} · digest ${escapeHtml((version.motionDigest || '').slice(0, 14))}…</small></div><div class="history-votes"><span class="history-tally">${formatNumber(tally.yes)} YES <i>·</i> ${formatNumber(tally.no)} NO <i>·</i> ${formatNumber(tally.awaiting)} AWAITING</span><p>${escapeHtml(voters)}</p></div><a class="entry-inspect" href="#${target}" aria-label="Inspect version ${version.version}">↗</a></article>`;
  }).join('');
  const spelling = versions.find((version, index) =>
    index > 0 && versions[index - 1].motionText.replace('equipmnt', 'equipment') === version.motionText
    && version.judgment?.decision === 'EDITORIAL');
  $('spellingLink').hidden = !spelling;
  if (spelling) $('spellingLink').href = `#history-v${spelling.version}`;
}
function renderPendingProposal(state) {
  const proposal = (state.proposals || []).find((item) => Number(item.proposalId) === Number(state.pendingProposalId));
  if (!proposal) {
    $('pendingProposalSummary').textContent = 'No unresolved proposal. The current motion stays authoritative until adoption.';
    return;
  }
  const ruling = proposal.judgment?.decision ? ` · ${proposal.judgment.decision}` : ' · ruling pending';
  $('pendingProposalSummary').textContent = `Proposal ${proposal.proposalId} · V${proposal.baseVersion} → proposed text · review cutoff ${new Date(Number(proposal.reviewCutoff) * 1000).toLocaleString()}${ruling}`;
}
function renderState(state, source) {
  contractState = state;
  const versions = state.versions || [];
  const currentIndex = Math.max(0, Math.min(versions.length - 1, Number(state.currentVersion || versions.length) - 1));
  const current = versions[currentIndex];
  if (!current) return;
  const previous = versions[currentIndex - 1];
  const ruling = evidenceFor(current);
  const label = ruling?.decision || (previous ? 'JUDGMENT UNAVAILABLE' : 'ORIGINAL MOTION');
  const decisionElement = $('materialDecision');
  decisionElement.className = `decision-seal ${label === 'EDITORIAL' ? 'editorial' : label === 'INSUFFICIENT' ? 'insufficient' : ''}`;
  decisionElement.textContent = ruling ? `${ruling.decision} · ${words(ruling.criterion).toUpperCase()}` : label;
  $('materialVersion').textContent = `VERSION ${String(current.version).padStart(2, '0')} / ${current.status || state.status}`;
  $('beforeVersion').textContent = previous ? `V${String(previous.version).padStart(2, '0')}` : 'BASE';
  $('afterVersion').textContent = `V${String(current.version).padStart(2, '0')}`;
  $('beforeText').textContent = previous?.motionText || current.motionText;
  $('afterText').textContent = current.motionText;
  const changedOld = ruling?.oldPassage || '';
  const changedNew = ruling?.newPassage || '';
  if (changedOld || changedNew) {
    $('beforeText').innerHTML = escapeHtml(previous?.motionText || '').replace(escapeHtml(changedOld), `<mark>${escapeHtml(changedOld)}</mark>`);
    $('afterText').innerHTML = escapeHtml(current.motionText || '').replace(escapeHtml(changedNew), `<mark>${escapeHtml(changedNew)}</mark>`);
  }
  $('materialPassages').innerHTML = ruling ? `<s>${escapeHtml(changedOld)}</s><b aria-hidden="true">→</b><strong>${escapeHtml(changedNew)}</strong>` : '<span>No finalized amendment ruling is attached to this version.</span>';
  $('materialCriterion').textContent = ruling ? `CRITERION / ${words(ruling.criterion).toUpperCase()}` : 'NO JUDGMENT';
  $('materialExplanation').textContent = ruling?.explanation || (previous ? 'The ruling is not finalized; this version cannot carry any ballot.' : 'This is the frozen motion voters decide on first.');
  $('materialSource').textContent = source === 'chain' ? `LATEST CONTRACT READ · ${config.networkName}` : 'LOCAL PREVIEW · illustrative state';
  $('readMode').textContent = source === 'chain' ? 'LATEST CONTRACT STATE' : 'LOCAL-ONLY RECORD';
  $('readStamp').classList.toggle('verified', source === 'chain');
  $('readStamp').querySelector('b').textContent = source === 'chain' ? 'Contract read' : 'Sample state';
  $('readStamp').querySelector('small').textContent = source === 'chain' ? readAt || 'Latest state from contract' : 'Not read from a contract';
  $('readStamp').querySelector('.stamp-mark').textContent = source === 'chain' ? '✓' : 'L';
  $('case-title').textContent = state.caseTitle || 'A library fund, amended in public.';
  renderBallotList(state, current);
  renderTally(current.tally || { yes: 0, no: 0, awaiting: state.eligibleVoters?.length || 0 }, current);
  renderHistory(state);
  renderPendingProposal(state);
  syncActionAvailability();
}
function latestVersion() { return contractState?.versions?.[Number(contractState.currentVersion || 1) - 1]; }
function activeProposal() { return (contractState?.proposals || []).find((item) => Number(item.proposalId) === Number(contractState?.pendingProposalId)); }
function accountIsEligible() { return !!connectedAccount && (contractState?.eligibleVoters || []).some((voter) => voter.address?.toLowerCase() === connectedAccount.toLowerCase()); }
function accountIsProposer() { return !!connectedAccount && contractState?.proposer?.toLowerCase() === connectedAccount.toLowerCase(); }
function syncActionAvailability() {
  const enabled = isLive() && !!connectedAccount && !submitting;
  const version = latestVersion();
  const proposal = activeProposal();
  const now = Math.floor(Date.now() / 1000);
  const voterIndex = (contractState?.eligibleVoters || []).findIndex((voter) => voter.address?.toLowerCase() === connectedAccount.toLowerCase());
  const existingBallot = voterIndex >= 0 ? version?.ballots?.[voterIndex] : null;
  const canVote = enabled && accountIsEligible() && contractState?.status === 'OPEN' && now <= Number(contractState.votingDeadline) && (!existingBallot || existingBallot.ballotType === 'CARRIED');
  $('voteYes').disabled = !canVote;
  $('voteNo').disabled = !canVote;
  $('carryPreference').disabled = !canVote;
  const voted = (version?.tally?.yes || 0) + (version?.tally?.no || 0) > 0;
  $('proposeButton').disabled = !(enabled && accountIsProposer() && contractState?.status === 'OPEN' && !proposal && voted && now <= Number(contractState.votingDeadline) && $('proposalText').value.trim().length > 0);
  $('judgeButton').disabled = !(enabled && proposal?.status === 'PENDING' && now <= Number(proposal.reviewCutoff));
  $('adoptButton').disabled = !(enabled && proposal?.status === 'FINALIZED' && contractState?.status === 'OPEN');
  $('rejectButton').disabled = !(enabled && accountIsProposer() && proposal);
  $('expireButton').disabled = !(enabled && proposal?.status === 'PENDING' && now > Number(proposal.reviewCutoff));
  $('closeButton').disabled = !(enabled && contractState?.status === 'OPEN' && now > Number(contractState.votingDeadline) && !proposal);
  if (!isLive()) $('configurationSummary').textContent = config?.mode === 'deployed'
    ? 'A deployed address and verified GenLayer node RPC are required before live reads or wallet actions.'
    : 'No deployed address configured. This page is serving the fictional local preview.';
  else $('configurationSummary').textContent = `${config.networkName} · contract ${config.contractAddress}`;
  $('configuredAddress').textContent = `Contract address: ${config?.contractAddress || 'not configured'}`;
}
async function connectWallet() {
  if (!isLive()) throw new Error('No deployed contract is configured yet. This preview has no writable blockchain state.');
  if (!window.ethereum) throw new Error('No EIP-1193 wallet was found. You can still inspect this public case without a wallet.');
  provider = window.ethereum;
  const accounts = await provider.request({ method: 'eth_requestAccounts' });
  connectedAccount = accounts?.[0] || '';
  if (!connectedAccount) throw new Error('The wallet returned no account. Choose an account and reconnect.');
  await ensureTargetNetwork();
  $('connectButton').textContent = shortAddress(connectedAccount);
  $('networkBadge').classList.add('live');
  $('networkBadge').innerHTML = `<i class="status-dot"></i><span>${escapeHtml(config.networkName.toUpperCase())}</span>`;
  setWalletStatus(`Connected ${shortAddress(connectedAccount)}. The contract still decides whether this wallet can act.`, 'success');
  syncActionAvailability();
  return connectedAccount;
}
async function ensureTargetNetwork() {
  const expectedChain = `0x${Number(config.chainId).toString(16)}`;
  let actual = await provider.request({ method: 'eth_chainId' });
  if (String(actual).toLowerCase() !== expectedChain.toLowerCase()) {
    try {
      await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: expectedChain }] });
    } catch (error) {
      if (error.code !== 4902) throw error;
      await provider.request({ method: 'wallet_addEthereumChain', params: [{
        chainId: expectedChain,
        chainName: config.networkName,
        nativeCurrency: { name: 'GEN', symbol: 'GEN', decimals: 18 },
        rpcUrls: [config.chainRpc],
        blockExplorerUrls: [new URL(config.contractExplorerBase).origin],
      }] });
    }
    actual = await provider.request({ method: 'eth_chainId' });
  }
  if (String(actual).toLowerCase() !== expectedChain.toLowerCase()) throw new Error('Wallet is on the wrong chain. Switch to the configured GenLayer network and reconnect.');
  if (config.identityCheck === 'chain-id-and-studio-fee-config') {
    const liveClient = glClient(false);
    const [rpcChainId, feeConfig] = await Promise.all([
      liveClient.getChainId(),
      liveClient.request({ method: 'sim_getFeeConfig', params: [] }),
    ]);
    if (Number(rpcChainId) !== Number(config.chainId) || feeConfig?.enabled !== true) {
      throw new Error(`The configured Studio RPC is not the fee-enabled ${config.networkName} deployment. No transaction was sent.`);
    }
  } else {
    const genesis = await provider.request({ method: 'eth_getBlockByNumber', params: ['0x0', false] });
    if (!genesis?.hash || genesis.hash.toLowerCase() !== String(config.expectedGenesisHash).toLowerCase()) {
      throw new Error(`The wallet endpoint does not match the configured ${config.networkName} genesis. Chain ID alone is not enough; no transaction was sent.`);
    }
  }
}
async function readContract() {
  if (!isLive()) return null;
  const value = await glClient(false).readContract({
    address: config.contractAddress, functionName: 'get_state', args: [], transactionHashVariant: 'latest-final',
  });
  const state = typeof value === 'string' ? JSON.parse(value) : value;
  if (!state || state.schema !== 'org.genlayer.amendment-floor.state') throw new Error('The address did not return an Amendment Floor state record. Check the network and contract address.');
  readAt = new Date().toLocaleString();
  return state;
}
async function refreshState({ quiet = false } = {}) {
  try {
    const state = await readContract();
    if (!state) {
      renderState(PREVIEW, 'preview');
      $('contractReadTime').textContent = 'No live read';
      $('contractReadSummary').textContent = 'The visible case is sample state. It is not an on-chain receipt or contract read.';
      $('explorerContractLink').classList.add('hidden');
      return;
    }
    renderState(state, 'chain');
    $('contractReadTime').textContent = `READ · ${readAt}`;
    $('contractReadSummary').textContent = `Latest state read from ${config.networkName}. Version ${state.currentVersion}; ${state.eligibleVoters.length} frozen eligible wallets; result ${state.result || 'not closed'}. This read is separate from submitted receipts.`;
    $('explorerContractLink').href = `${config.contractExplorerBase}${config.contractAddress}`;
    $('explorerContractLink').classList.remove('hidden');
    if (!quiet) setWalletStatus(`Contract state refreshed from ${config.networkName}.`, 'success');
  } catch (error) {
    $('contractReadTime').textContent = 'READ FAILED';
    $('contractReadSummary').textContent = `${error.message} The local preview remains labeled as sample state until a valid contract read succeeds.`;
    $('readMode').textContent = 'CHAIN READ FAILED · PREVIEW SHOWN';
    $('networkBadge').classList.add('error');
    if (!quiet) setWalletStatus(`Could not read the configured contract. ${error.message}`, 'error');
  }
}
function extractExecutionOutcome(transaction) {
  if (window.GenLayer?.isSuccessful && window.GenLayer.isSuccessful(transaction)) return 'SUCCESS';
  const name = transaction?.txExecutionResultName || transaction?.executionResultName || '';
  if (name && name !== 'FINISHED_WITH_RETURN') return 'FAILURE';
  return '';
}
function lifecycleName(transaction) {
  return transaction?.statusName || (typeof transaction?.status === 'string' ? transaction.status : '') || 'PENDING';
}
async function trackReceipt(item) {
  if (!chainClient) chainClient = glClient(false);
  for (let attempt = 0; attempt < 90; attempt += 1) {
    try {
      const saved = getReceiptItems().find((entry) => entry.hash === item.hash) || item;
      let consensusHash = saved.consensusHash;
      if (!consensusHash) {
        const envelope = await chainClient.getTransactionReceipt({ hash: item.hash });
        if (envelope.status === 'reverted') {
          updateReceipt(item.hash, { status: 'FAILED', outcome: 'FAILURE' });
          return;
        }
        const consensus = chainConfig().consensusMainContract.address.toLowerCase();
        const ids = new Set(envelope.logs
          .filter((log) => log.address.toLowerCase() === consensus && CONSENSUS_EVENTS.has(log.topics[0]))
          .map((log) => log.topics[1]).filter((hash) => /^0x[0-9a-f]{64}$/i.test(hash)));
        if (ids.size !== 1) throw new Error('The chain receipt does not identify a unique GenLayer transaction.');
        [consensusHash] = ids;
        updateReceipt(item.hash, { consensusHash });
      }
      const transaction = await chainClient.getTransaction({ hash: consensusHash });
      const status = lifecycleName(transaction);
      const outcome = status === 'FINALIZED' ? extractExecutionOutcome(transaction) : '';
      updateReceipt(item.hash, { status, outcome, executionResult: transaction?.txExecutionResultName || '' });
      if (TERMINAL.has(status)) {
        if (status === 'FINALIZED' && outcome === 'SUCCESS') {
          setWalletStatus(`${item.label} finalized and the contract execution succeeded. Refreshing the latest contract state.`, 'success');
          await refreshState({ quiet: true });
        } else if (outcome === 'FAILURE') {
          setWalletStatus(`${item.label} finalized, but contract execution failed. Open the receipt for its execution result; the state did not change.`, 'error');
        } else {
          setWalletStatus(`${item.label} reached ${status}. Check the receipt for the execution outcome.`, 'error');
        }
        return;
      }
    } catch (error) {
      updateReceipt(item.hash, { trackingError: error.message });
    }
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  updateReceipt(item.hash, { trackingPaused: true });
}
async function sendWrite(functionName, args, label) {
  if (submitting) return;
  if (!isLive()) throw new Error('Configure a deployed contract before sending a wallet action.');
  if (!connectedAccount) await connectWallet();
  await ensureTargetNetwork();
  submitting = true;
  syncActionAvailability();
  setWalletStatus(`Estimating the ${label.toLowerCase()} fee. Review the wallet request before signing.`, '');
  let submittedHash = '';
  const wallet = provider;
  const interceptedProvider = {
    async request(request) {
      const result = await wallet.request(request);
      if (request.method === 'eth_sendTransaction' && /^0x[0-9a-f]{64}$/i.test(result)) {
        submittedHash = result;
        const item = { hash: result, label, account: connectedAccount, contract: config.contractAddress, submittedAt: new Date().toISOString(), status: 'SUBMITTED', outcome: '' };
        saveReceipt(item);
        setWalletStatus(`${label} submitted. Transaction hash saved before receipt polling.`, '');
        void trackReceipt(item);
      }
      return result;
    },
  };
  try {
    const client = glClient(true, interceptedProvider);
    const feeEstimate = await glClient(false).estimateTransactionFeesForWrite({
      account: { address: connectedAccount }, address: config.contractAddress, functionName, args,
    });
    const fees = { distribution: feeEstimate.distribution, feeValue: feeEstimate.feeValue };
    if (feeEstimate.messageAllocations) fees.messageAllocations = feeEstimate.messageAllocations;
    const hash = await client.writeContract({ address: config.contractAddress, functionName, args, value: 0n, fees });
    if (submittedHash) {
      updateReceipt(submittedHash, { consensusHash: hash });
    } else {
      submittedHash = hash;
      const item = { hash, consensusHash: hash, label, account: connectedAccount, contract: config.contractAddress, submittedAt: new Date().toISOString(), status: 'SUBMITTED', outcome: '' };
      saveReceipt(item);
      setWalletStatus(`${label} submitted. Transaction hash saved before receipt polling.`, '');
      void trackReceipt(item);
    }
    return submittedHash;
  } catch (error) {
    if (submittedHash) {
      setWalletStatus(`${label} was submitted as ${shortAddress(submittedHash)}. The SDK stopped waiting; check the saved transaction receipt.`, '');
      return submittedHash;
    }
    throw error;
  } finally {
    submitting = false;
    syncActionAvailability();
  }
}
async function perform(functionName, args, label) {
  try { await sendWrite(functionName, args, label); }
  catch (error) { setWalletStatus(`${error.message} Check wallet connection, network, fee estimate and contract permissions, then retry.`, 'error'); }
}
function bindActions() {
  $('connectButton').addEventListener('click', async () => {
    try { await connectWallet(); } catch (error) { setWalletStatus(error.message, 'error'); toast(error.message); }
  });
  function submitVote(choice) {
    const version = latestVersion();
    if (!version) return;
    return perform('vote', [BigInt(version.version), version.motionDigest, choice, $('carryPreference').checked], `Vote ${choice} on V${version.version}`);
  }
  $('voteYes').addEventListener('click', () => submitVote('YES'));
  $('voteNo').addEventListener('click', () => submitVote('NO'));
  $('proposeButton').addEventListener('click', () => perform('propose_amendment', [$('proposalText').value.trim()], 'Propose amendment'));
  $('judgeButton').addEventListener('click', () => perform('judge_amendment', [], 'Request GenLayer review'));
  $('adoptButton').addEventListener('click', () => perform('adopt_amendment', [], 'Adopt amendment'));
  $('rejectButton').addEventListener('click', () => perform('reject_amendment', [], 'Reject amendment'));
  $('expireButton').addEventListener('click', () => perform('expire_amendment', [], 'Expire amendment'));
  $('closeButton').addEventListener('click', () => perform('close_voting', [], 'Close voting'));
  $('refreshButton').addEventListener('click', () => refreshState());
  $('proposalText').addEventListener('input', syncActionAvailability);
  if (window.ethereum?.on) {
    window.ethereum.on('accountsChanged', (accounts) => {
      connectedAccount = accounts?.[0] || '';
      $('connectButton').textContent = connectedAccount ? shortAddress(connectedAccount) : 'Connect wallet';
      syncActionAvailability();
      if (!connectedAccount) setWalletStatus('Wallet disconnected. The public record remains available.', '');
    });
    window.ethereum.on('chainChanged', () => {
      connectedAccount = '';
      $('connectButton').textContent = 'Reconnect wallet';
      syncActionAvailability();
      setWalletStatus(`Wallet network changed. Reconnect and verify ${config.networkName}.`, 'error');
    });
  }
}
async function boot() {
  bindActions();
  let configured = {};
  try { configured = await (await fetch('./deployment.json', { cache: 'no-store' })).json(); }
  catch { configured = {}; }
  config = {
    networkName: 'GenLayer Studionet', genlayerChain: 'studionet', chainId: 61999,
    genlayerRpc: 'https://studio.genlayer.com/api',
    chainRpc: 'https://studio.genlayer.com/api',
    expectedGenesisHash: '0x0000000000000000000000000000000000000000000000000000000000000000',
    identityCheck: 'chain-id-and-studio-fee-config',
    contractExplorerBase: 'https://explorer-studio.genlayer.com/address/',
    transactionExplorerBase: 'https://explorer-studio.genlayer.com/tx/',
    chainTransactionExplorerBase: 'https://explorer-studio.genlayer.com/tx/',
    mode: 'local-preview', ...configured,
  };
  renderReceipts();
  $('networkBadge').querySelector('span').textContent = config.mode === 'deployed' ? config.networkName.toUpperCase() : 'LOCAL PREVIEW';
  $('networkBadge').classList.toggle('live', config.mode === 'deployed');
  if (isLive()) {
    $('readMode').textContent = 'AWAITING CONTRACT READ';
    $('networkBadge').classList.add('live');
    $('configuredAddress').textContent = `Contract address: ${config.contractAddress}`;
    $('explorerContractLink').href = `${config.contractExplorerBase}${config.contractAddress}`;
    $('explorerContractLink').classList.remove('hidden');
  }
  renderState(PREVIEW, 'preview');
  await refreshState({ quiet: true });
  if (isLive()) {
    for (const item of getReceiptItems().filter((entry) =>
      entry.contract === config.contractAddress && !TERMINAL.has(entry.status))) void trackReceipt(item);
  }
}

boot().catch((error) => {
  $('contractReadSummary').textContent = `The public sample is available. ${error.message}`;
  setWalletStatus(error.message, 'error');
});
