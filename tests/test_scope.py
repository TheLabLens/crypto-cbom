import pytest

from cbom.scope import classify, is_vendored


@pytest.mark.parametrize(
    "path, dev, expected",
    [
        ("Cargo.lock", False, "production"),
        ("packages/sdk/package.json", False, "production"),
        ("packages/sdk/package.json", True, "dev"),
        ("docs/yarn.lock", False, "docs"),
        ("website/package.json", False, "docs"),
        ("examples/basic/Cargo.toml", False, "docs"),
        ("packages/relayer/test/integration/relay/yarn.lock", False, "test"),
        ("system_tests/p256_verify.go", False, "test"),
        ("integration-tests/go.mod", False, "test"),
        ("crypto/secp256k1/secp256_test.go", False, "test"),
        ("src/Vault.t.sol", False, "test"),
        ("src/foo.spec.ts", False, "test"),
        ("Tests/TorusUtilsTests/LegacyNonceFlowTests.swift", False, "test"),
        ("scripts/deploy/package.json", False, "build"),
        ("benches/Cargo.toml", False, "build"),
        ("build.rs", False, "build"),
        ("src/bench_schnorr_verify.c", False, "build"),
        ("app/__mocks__/expo-file-system.ts", False, "test"),
        ("hardhat.config.ts", False, "build"),
        ("contracts/Testable.sol", False, "production"),
        ("android/app/utils/TestKeyStore.kt", False, "test"),
        ("litt/util/ssh_test_utils.go", False, "test"),
        ("ibft/storage/testutils.go", False, "test"),
        ("contracts/src/_testing/unit/OpcodeTester.sol", False, "test"),
        ("src/attestation.rs", False, "production"),
    ],
)
def test_classify(path, dev, expected):
    assert classify(path, dev) == expected


def test_vendored():
    assert is_vendored("vendor/github.com/x/y/go.mod")
    assert is_vendored("third_party/blst/Cargo.toml")
    assert is_vendored("lib/forge-std", "submodule")
    assert not is_vendored("src/lib.rs")
