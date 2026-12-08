import json
import sys
import atexit
import os
from importlib.metadata import version as package_version
from pathlib import Path
from uuid import uuid4
from datetime import datetime, timezone

import pytest


V06_RUNNER_HASH = "kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0"
SOURCE_CONTRACT = Path(__file__).resolve().parents[2] / "contracts" / "amendment_floor.py"


def native_v06_runner_available():
    try:
        if package_version("genlayer-test") == "0.30.0rc2":
            return True
        from gltest.direct.sdk_loader import CACHE_DIR
    except ImportError:
        return False
    return any((CACHE_DIR / "extracted").glob(f"*/py-genlayer/{V06_RUNNER_HASH}"))


NATIVE_V06_RUNNER = native_v06_runner_available()


def legacy_direct_contract_path():
    """Test the same state machine with the runner bundled by this gltest install.

    The production source remains pinned to the v0.6 runner and is linted against
    that SDK. This local gltest install only has the legacy runner cached, so this
    ephemeral copy changes the dependency line and the small import/message API
    surface. Contract methods and state-transition logic are copied verbatim.
    """
    source_path = SOURCE_CONTRACT
    source = source_path.read_text(encoding="utf-8")
    substitutions = (
        (f'py-genlayer:{V06_RUNNER_HASH}',
         'py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6'),
        ('import genlayer as gl', 'from genlayer import *\nfrom genlayer import gl'),
        ('gl.message.raw', 'gl.message_raw'),
        ('gl.contract.Contract', 'gl.Contract'),
        ('gl.Address', 'Address'),
        ('gl.u256', 'u256'),
        ('gl.vm.run_nondet(', 'gl.vm.run_nondet_unsafe('),
    )
    for old, new in substitutions:
        if old not in source:
            raise RuntimeError(f"Expected v0.6 source marker is missing: {old}")
        source = source.replace(old, new)
    generated = source_path.parent / f".amendment_floor_direct_{uuid4().hex}.py"
    generated.write_text(source, encoding="utf-8")
    atexit.register(lambda: generated.unlink(missing_ok=True))
    return str(generated)


def _inject_message_without_eager_windows_unlink(vm):
    """Work around gltest 0.29's unlink-before-close behavior on Windows."""
    import os
    import tempfile

    if NATIVE_V06_RUNNER:
        calldata = _direct_loader.import_calldata()
        Address = _direct_loader.import_address()
    else:
        from genlayer.py import calldata
        from genlayer.py.types import Address

    sender = vm.sender
    if isinstance(sender, bytes):
        sender = Address(sender)
    contract_address = vm._contract_address
    if isinstance(contract_address, bytes):
        contract_address = Address(contract_address)
    origin = vm.origin
    if isinstance(origin, bytes):
        origin = Address(origin)
    message = {
        "contract_address": contract_address,
        "sender_address": sender,
        "origin_address": origin,
        "stack": [],
        "value": vm._value,
        "datetime": vm._datetime,
        "is_init": False,
        "chain_id": vm._chain_id,
        "entry_kind": 0,
        "entry_data": b"",
        "entry_stage_data": None,
    }
    encoded = calldata.encode(message)
    fd, path = tempfile.mkstemp(prefix="amendment-floor-message-")
    try:
        os.write(fd, encoded)
        os.lseek(fd, 0, os.SEEK_SET)
        vm._original_stdin_fd = os.dup(0)
        os.dup2(fd, 0)
    finally:
        os.close(fd)
    atexit.register(lambda: Path(path).unlink(missing_ok=True))


try:
    from gltest.direct import loader as _direct_loader

    if os.name == "nt":
        _direct_loader._inject_message_to_fd0 = _inject_message_without_eager_windows_unlink
except ImportError:
    pass


CONTRACT = str(SOURCE_CONTRACT) if NATIVE_V06_RUNNER else legacy_direct_contract_path()
BASE_TIME = "2026-12-08T00:00:00Z"
BASE_TS = int(datetime.fromisoformat(BASE_TIME.replace("Z", "+00:00")).timestamp())
ORIGINAL = "The committee may purchase library equipmnt using up to 10,000 credits."
SPELLING_FIX = "The committee may purchase library equipment using up to 10,000 credits."
LARGER_CAP = "The committee may purchase library equipment using up to 100,000 credits."


def set_time(direct_vm, timestamp):
    text = datetime.fromtimestamp(timestamp, timezone.utc).isoformat().replace("+00:00", "Z")
    direct_vm.warp(text)
    if NATIVE_V06_RUNNER:
        message = sys.modules.get("genlayer.message")
        if message is not None:
            message.raw["datetime"] = text
    else:
        genlayer_gl = sys.modules.get("genlayer.gl")
        if genlayer_gl is not None:
            genlayer_gl.message_raw["datetime"] = text


def address_text(address):
    return "0x" + bytes(address).hex() if isinstance(address, (bytes, bytearray)) else str(address)


def open_contract(direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob,
                  direct_charlie, motion=ORIGINAL, deadline=None, review_window=600):
    set_time(direct_vm, BASE_TS)
    eligible = [
        {"name": "A · Ada Okafor", "address": address_text(direct_alice)},
        {"name": "B · Tomi Bello", "address": address_text(direct_bob)},
        {"name": "C · Kemi Danjuma", "address": address_text(direct_charlie)},
    ]
    direct_vm.sender = direct_owner
    return direct_deploy(
        CONTRACT,
        motion,
        json.dumps(eligible),
        deadline or BASE_TS + 3600,
        review_window,
    )


def state_of(contract):
    return json.loads(contract.get_state())


def cast_current_vote(contract, choice, carry):
    state = state_of(contract)
    contract.vote(state["currentVersion"], state["motionDigest"], choice, carry)


def mock_judgment(direct_vm, decision, old_passage, new_passage, criterion, explanation):
    # gltest's mock resolver selects the first matching regex, so replace the
    # prior judgment response before registering the next proposal's result.
    direct_vm._llm_mocks.clear()
    direct_vm._llm_mocks_hit.clear()
    payload = json.dumps({
            "decision": decision,
            "oldPassage": old_passage,
            "newPassage": new_passage,
            "criterion": criterion,
            "explanation": explanation,
    })
    # gltest decodes mock strings once. GenVM v0.6 then expects JSON as text.
    response = json.dumps(payload) if NATIVE_V06_RUNNER else payload
    direct_vm.mock_llm("AMENDMENT_FLOOR_VERSION_COMPARISON", response)


def cast_three(direct_vm, contract, direct_alice, direct_bob, direct_charlie):
    with direct_vm.prank(direct_alice):
        cast_current_vote(contract, "YES", True)
    with direct_vm.prank(direct_bob):
        cast_current_vote(contract, "YES", False)
    with direct_vm.prank(direct_charlie):
        cast_current_vote(contract, "NO", True)


def test_featured_editorial_then_material_change_preserves_tallies(
    direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
):
    contract = open_contract(
        direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
    )
    cast_three(direct_vm, contract, direct_alice, direct_bob, direct_charlie)
    original = state_of(contract)
    assert original["versions"][0]["tally"] == {"yes": 2, "no": 1, "awaiting": 0}

    with direct_vm.prank(direct_owner):
        contract.propose_amendment(SPELLING_FIX)
    pending = state_of(contract)
    assert pending["motionText"] == ORIGINAL
    assert pending["versions"][0]["tally"] == {"yes": 2, "no": 1, "awaiting": 0}

    mock_judgment(
        direct_vm, "EDITORIAL", "equipmnt", "equipment", "surface_wording",
        "Only a spelling error changes; the authorized action, cap, and conditions remain.",
    )
    contract.judge_amendment()
    finalized = state_of(contract)["proposals"][0]["judgment"]
    assert finalized["decision"] == "EDITORIAL"
    assert finalized["oldPassage"] == "equipmnt"
    assert finalized["newPassage"] == "equipment"
    assert finalized["criterion"] == "surface_wording"
    contract.adopt_amendment()

    after_editorial = state_of(contract)
    version_two = after_editorial["versions"][1]
    assert after_editorial["currentVersion"] == 2
    assert version_two["tally"] == {"yes": 1, "no": 1, "awaiting": 1}
    assert version_two["ballots"][0]["ballotType"] == "CARRIED"
    assert version_two["ballots"][0]["voter"] == address_text(direct_alice).lower()
    assert version_two["ballots"][0]["originVersion"] == 1
    assert version_two["ballots"][1] is None
    assert version_two["ballots"][2]["ballotType"] == "CARRIED"

    with direct_vm.prank(direct_bob):
        cast_current_vote(contract, "YES", False)
    assert state_of(contract)["versions"][1]["tally"] == {
        "yes": 2, "no": 1, "awaiting": 0
    }
    with direct_vm.prank(direct_owner):
        contract.propose_amendment(LARGER_CAP)
    mock_judgment(
        direct_vm, "MATERIAL", "up to 10,000 credits", "up to 100,000 credits",
        "amount", "The authorized cap increases tenfold.",
    )
    contract.judge_amendment()
    contract.adopt_amendment()

    after_material = state_of(contract)
    version_three = after_material["versions"][2]
    assert version_three["tally"] == {"yes": 0, "no": 0, "awaiting": 3}
    assert version_three["ballots"] == [None, None, None]
    # A signature gathered for V02 cannot authorize the newly adopted V03.
    with direct_vm.prank(direct_alice):
        with direct_vm.expect_revert("the motion changed before this ballot"):
            contract.vote(2, after_editorial["motionDigest"], "YES", True)
    assert state_of(contract)["versions"][2]["ballots"] == [None, None, None]
    with direct_vm.prank(direct_alice):
        cast_current_vote(contract, "YES", False)
    after_alice_reaffirms = state_of(contract)
    assert after_alice_reaffirms["versions"][2]["tally"] == {
        "yes": 1, "no": 0, "awaiting": 2
    }
    assert after_alice_reaffirms["versions"][0]["tally"] == {
        "yes": 2, "no": 1, "awaiting": 0
    }
    assert after_alice_reaffirms["versions"][1]["tally"] == {
        "yes": 2, "no": 1, "awaiting": 0
    }
    assert after_alice_reaffirms["versions"][0]["motionDigest"] == original["motionDigest"]


def test_unauthorized_proposal_and_vote_are_rejected(
    direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
):
    contract = open_contract(
        direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
    )
    with direct_vm.prank(direct_bob):
        with direct_vm.expect_revert("only the authorized proposer"):
            contract.propose_amendment(SPELLING_FIX)
    with direct_vm.prank(direct_owner):
        with direct_vm.expect_revert("wallet is not on the frozen voter roster"):
            cast_current_vote(contract, "YES", True)
    assert state_of(contract)["versions"][0]["tally"] == {
        "yes": 0, "no": 0, "awaiting": 3
    }


def test_exact_only_ballot_waits_and_reaffirmation_replaces_carried_ballot_once(
    direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
):
    contract = open_contract(
        direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
    )
    cast_three(direct_vm, contract, direct_alice, direct_bob, direct_charlie)
    with direct_vm.prank(direct_owner):
        contract.propose_amendment(SPELLING_FIX)
    mock_judgment(
        direct_vm, "EDITORIAL", "equipmnt", "equipment", "surface_wording",
        "The spelling correction preserves every protected criterion.",
    )
    contract.judge_amendment()
    contract.adopt_amendment()
    current = state_of(contract)["versions"][1]
    assert current["ballots"][1] is None
    assert current["tally"] == {"yes": 1, "no": 1, "awaiting": 1}

    old_carried_id = current["ballots"][0]["ballotId"]
    with direct_vm.prank(direct_alice):
        cast_current_vote(contract, "NO", False)
    reaffirmed = state_of(contract)["versions"][1]
    assert reaffirmed["tally"] == {"yes": 0, "no": 2, "awaiting": 1}
    assert reaffirmed["ballots"][0]["ballotType"] == "VOTED"
    assert reaffirmed["ballots"][0]["supersedesBallotId"] == old_carried_id
    assert reaffirmed["ballotEvents"][-1]["event"] == "REAFFIRMATION"
    with direct_vm.prank(direct_alice):
        with direct_vm.expect_revert("one effective ballot per voter and version"):
            cast_current_vote(contract, "YES", False)
    assert state_of(contract)["versions"][1]["tally"] == {
        "yes": 0, "no": 2, "awaiting": 1
    }


def test_insufficient_judgment_never_carries_opted_in_ballots(
    direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
):
    contract = open_contract(
        direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
    )
    with direct_vm.prank(direct_alice):
        cast_current_vote(contract, "YES", True)
    uncertain = "The committee may purchase library equipment with reasonable support."
    with direct_vm.prank(direct_owner):
        contract.propose_amendment(uncertain)
    mock_judgment(
        direct_vm, "INSUFFICIENT", "up to 10,000 credits", "reasonable support",
        "insufficient_evidence", "The proposed wording does not establish a comparable cap.",
    )
    contract.judge_amendment()
    contract.adopt_amendment()
    version_two = state_of(contract)["versions"][1]
    assert version_two["judgment"]["decision"] == "INSUFFICIENT"
    assert version_two["tally"] == {"yes": 0, "no": 0, "awaiting": 3}
    assert version_two["ballots"] == [None, None, None]


def test_obligation_change_is_material(
    direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
):
    permission = "The committee may purchase library equipment using up to 10,000 credits."
    obligation = "The committee must purchase library equipment using up to 10,000 credits."
    contract = open_contract(
        direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie,
        motion=permission,
    )
    with direct_vm.prank(direct_alice):
        cast_current_vote(contract, "YES", True)
    with direct_vm.prank(direct_owner):
        contract.propose_amendment(obligation)
    mock_judgment(
        direct_vm, "MATERIAL", "may purchase", "must purchase", "obligation",
        "Permission becomes an obligation.",
    )
    contract.judge_amendment()
    contract.adopt_amendment()
    assert state_of(contract)["versions"][1]["tally"] == {
        "yes": 0, "no": 0, "awaiting": 3
    }

def test_faithful_permission_paraphrase_is_editorial(
    direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
):
    permission = "The committee may purchase library equipment using up to 10,000 credits."
    paraphrase = "The committee is authorized to buy library equipment for no more than 10,000 credits."
    contract = open_contract(
        direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie,
        motion=permission,
    )
    with direct_vm.prank(direct_alice):
        cast_current_vote(contract, "YES", True)
    with direct_vm.prank(direct_owner):
        contract.propose_amendment(paraphrase)
    mock_judgment(
        direct_vm, "EDITORIAL",
        "may purchase library equipment using up to 10,000 credits",
        "authorized to buy library equipment for no more than 10,000 credits",
        "surface_wording",
        "The paraphrase keeps permission and the same maximum amount.",
    )
    contract.judge_amendment()
    contract.adopt_amendment()
    paraphrased = state_of(contract)["versions"][1]
    assert paraphrased["judgment"]["decision"] == "EDITORIAL"
    assert paraphrased["tally"] == {"yes": 1, "no": 0, "awaiting": 2}
    assert paraphrased["ballots"][0]["ballotType"] == "CARRIED"


def test_stale_finalized_judgment_cannot_be_adopted(
    direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
):
    contract = open_contract(
        direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
    )
    with direct_vm.prank(direct_alice):
        cast_current_vote(contract, "YES", True)
    with direct_vm.prank(direct_owner):
        contract.propose_amendment(SPELLING_FIX)
    mock_judgment(
        direct_vm, "EDITORIAL", "equipmnt", "equipment", "surface_wording",
        "The spelling correction preserves every protected criterion.",
    )
    contract.judge_amendment()

    stale = state_of(contract)
    stale["proposals"][0]["judgment"]["proposedDigest"] = "stale-digest"
    contract.state_json = json.dumps(stale, sort_keys=True, separators=(",", ":"))
    with direct_vm.expect_revert("amendment judgment is stale"):
        contract.adopt_amendment()
    unchanged = state_of(contract)
    assert unchanged["currentVersion"] == 1
    assert unchanged["motionText"] == ORIGINAL
    assert unchanged["versions"][0]["tally"] == {"yes": 1, "no": 0, "awaiting": 2}


def test_unresolved_proposal_expires_only_after_cutoff_without_changing_votes(
    direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
):
    contract = open_contract(
        direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
    )
    with direct_vm.prank(direct_alice):
        cast_current_vote(contract, "YES", True)
    with direct_vm.prank(direct_owner):
        contract.propose_amendment(SPELLING_FIX)
    before = state_of(contract)
    cutoff = before["proposals"][0]["reviewCutoff"]

    set_time(direct_vm, cutoff)
    with direct_vm.expect_revert("has not passed its chain-time review cutoff"):
        contract.expire_amendment()
    set_time(direct_vm, cutoff + 1)
    contract.expire_amendment()
    after = state_of(contract)
    assert after["proposals"][0]["status"] == "EXPIRED"
    assert after["pendingProposalId"] == 0
    assert after["motionText"] == before["motionText"]
    assert after["motionDigest"] == before["motionDigest"]
    assert after["versions"][0]["ballots"] == before["versions"][0]["ballots"]
    assert after["versions"][0]["tally"] == before["versions"][0]["tally"]


def test_vote_and_close_deadline_boundaries_and_no_quorum(
    direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie
):
    deadline = BASE_TS + 120
    contract = open_contract(
        direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie,
        deadline=deadline,
    )
    set_time(direct_vm, deadline)
    with direct_vm.prank(direct_alice):
        cast_current_vote(contract, "YES", False)
    with direct_vm.expect_revert("voting deadline has not passed"):
        contract.close_voting()
    set_time(direct_vm, deadline + 1)
    contract.close_voting()
    final = state_of(contract)
    assert final["result"] == "NO_QUORUM"
    assert final["versions"][0]["tally"] == {"yes": 1, "no": 0, "awaiting": 2}
    with direct_vm.prank(direct_bob):
        with direct_vm.expect_revert("voting is closed"):
            cast_current_vote(contract, "NO", False)


@pytest.mark.parametrize(
    ("choices", "expected"),
    [
        (("YES", "YES", "NO"), "PASSED"),
        (("YES", "NO", "NO"), "DEFEATED"),
        (("NO", "NO", "YES"), "DEFEATED"),
    ],
)
def test_final_passage_requires_quorum_and_strict_yes_majority(
    direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie,
    choices, expected,
):
    contract = open_contract(
        direct_vm, direct_deploy, direct_owner, direct_alice, direct_bob, direct_charlie,
        deadline=BASE_TS + 120,
    )
    voters = [direct_alice, direct_bob, direct_charlie]
    for voter, choice in zip(voters, choices):
        with direct_vm.prank(voter):
            cast_current_vote(contract, choice, False)
    set_time(direct_vm, BASE_TS + 121)
    contract.close_voting()
    assert state_of(contract)["result"] == expected
