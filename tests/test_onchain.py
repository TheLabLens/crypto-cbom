from cbom.onchain import _b58decode, _b58encode, disassemble, evm_bytecode_findings, load_kb, murmur3_32


def test_murmur3_known_values():
    # Reference values for MurmurHash3_x86_32 with seed 0.
    assert murmur3_32(b"") == 0
    assert murmur3_32(b"hello") == 0x248BFA47
    assert murmur3_32(b"The quick brown fox jumps over the lazy dog") == 0x2E4FF723


def test_base58_roundtrip():
    pid = "Ed25519SigVerify111111111111111111111111111"
    raw = _b58decode(pid)
    assert len(raw.rjust(32, b"\0")) == 32
    assert _b58encode(raw.rjust(32, b"\0")) == pid


def test_disassemble_skips_push_data():
    code = bytes([0x7F]) + bytes([0xFA] * 32) + bytes([0x20])  # PUSH32 <32 x STATICCALL bytes>, KECCAK256
    ops = [op for _, op, _ in disassemble(code)]
    assert ops == [0x7F, 0x20]


def test_precompile_and_constant_detection():
    bn254_p = bytes.fromhex("30644e72e131a029b85045b68181585d97816a916871ca8d3c208c16d87cfd47")
    code = (
        bytes([0x60, 0x40, 0x60, 0x00, 0x60, 0x08, 0x5A, 0xFA])  # PUSH1 0x40 PUSH1 0 PUSH1 0x08 GAS STATICCALL
        + bytes([0x7F]) + bn254_p
        + bytes([0x20])
    )
    found = evm_bytecode_findings(code, load_kb())
    assert ("evm.precompile.0x08", "bn254-pairing") in found
    assert ("evm.push32.30644e72", "bn254-pairing") in found
    assert ("evm.opcode.keccak256", "keccak-256") in found
    assert not any(rule.startswith("evm.precompile.0x01") for rule, _ in found)


def test_solidity_ipfs_digest_is_not_executable():
    metadata = bytes.fromhex("a2646970667358221220") + bytes(32) + bytes.fromhex("64736f6c63430008180033")
    assert not evm_bytecode_findings(b"\x00" + metadata, load_kb())
