-- Selected facts from a pinned checkout. Short identifiers are local to this fixture.
BEGIN;
INSERT INTO asset(id,kind,label) VALUES
 ('vault','contract','PoolVault'),('web','app','apps/sample-web'),
 ('builtin','builtin','Solidity keccak256'),('api','api','viem.keccak256'),
 ('keccak-256','algorithm','Keccak-256'),
 ('pkg:npm/%40noble/hashes@1.8.0','package','@noble/hashes 1.8.0');
INSERT INTO asset VALUES ('viem','package','viem 2.45.3',
 '{"purl":"pkg:npm/viem@2.45.3","resolution":"2.45.3(bufferutil@4.1.0)(typescript@5.9.3)(utf-8-validate@6.0.6)(zod@4.4.3)"}');
INSERT INTO inventory VALUES
 ('c','contract','vault','{"repo":"0xbow-io/privacy-pools-v2-monorepo","commit":"61fac03acd1fc306164ddc234f7fac4147d04493","unit":"packages/contracts/src/contracts/PoolVault.sol:PoolVault"}','manual-v1','partial'),
 ('p','program','web','{"repo":"0xbow-io/privacy-pools-v2-monorepo","commit":"61fac03acd1fc306164ddc234f7fac4147d04493","unit":"apps/sample-web"}','manual-v1','partial');
INSERT INTO dependency VALUES
 ('c','1','vault','calls','builtin','production','unknown','verified','{"function":"deposit"}'),
 ('c','2','builtin','implements','keccak-256','production','unknown','verified','{}'),
 ('p','1','web','depends_on','viem','example','unknown','verified','{"requested":"^2.45.0"}'),
 ('p','2','viem','depends_on','pkg:npm/%40noble/hashes@1.8.0','example','unknown','verified','{}'),
 ('p','3','web','calls','api','example','unknown','verified','{}'),
 ('p','4','api','uses_algorithm','keccak-256','example','unknown','candidate','{}');
INSERT INTO proof VALUES
 ('c','1','source','packages/contracts/src/contracts/PoolVault.sol','106'),
 ('c','2','manual-builtin-mapping','packages/contracts/src/contracts/PoolVault.sol','106:keccak256'),
 ('p','1','manifest','apps/sample-web/package.json','14'),
 ('p','1','lock','pnpm-lock.yaml','109-111'),
 ('p','2','lock','pnpm-lock.yaml','16148-16151'),
 ('p','3','import','apps/sample-web/src/secretDerivationPayload.ts','3'),
 ('p','3','source','apps/sample-web/src/secretDerivationPayload.ts','39'),
 ('p','4','symbol','apps/sample-web/src/secretDerivationPayload.ts','39');
INSERT INTO coverage VALUES
 ('c','vault','deployment','skipped','source only'),
 ('p','web','implementation','partial','provider body not checked');
COMMIT;
