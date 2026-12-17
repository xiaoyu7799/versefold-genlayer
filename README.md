# VerseFold

[Write together](https://xiaoyu7799.github.io/versefold-genlayer/) · [Read sheet 1](https://xiaoyu7799.github.io/versefold-genlayer/?sheet=1) · [Studionet contract](https://explorer-studio.genlayer.com/address/0x535d88248108040F5Cc8eF83C40A6EDE1aBEfA2B)

A public erasure-poetry press for two wallets. A host cannot quietly rewrite a source, swap a collaborator or take both turns with the same address. The finished four-line edition preserves each signer, line and word index alongside the shared source.

## Make an edition

1. Open Sonnet 18 or load another Shakespeare sonnet by number (1–154). Choose a signer with Connect wallet.
2. Keep two to four words on one line, leaving at least one out. Sign the first line. Wait for OPEN and copy the invitation.
3. The first different wallet to sign a later line takes the second seat. This is an open invitation. The original writer and second writer then alternate to reach BOUND. Use test wallets A and B in the same tab for a solo walkthrough.
4. Share the bound URL. A signed sheet is public. Leave the tab open until both temporary signers finish.

## Source and rules

[VerseFold](contracts/versefold.py) accepts positions, never a replacement poem. On every valid turn the leader and validators independently request [PoetryDB](https://poetrydb.org/title/Sonnet%2018), select the exact numbered Shakespeare title, normalize whitespace and compare all 14 lines. The initial snapshot must still match. Positions increase strictly within a line, source rows move forward and enough lines must remain. Signatures bind wallet addresses, not distinct humans or legal rights. No originality or quality judgment is made.

The browser bundles a Sonnet 18 preview. The chain decides which edition is recorded. Browser CORS, title variations, unavailable data or source changes can prevent progress. A lost signer or permanent source drift can leave a sheet unfinished. Start another sheet in that case. There is no override.

## Recorded example

Chromium on a local production build, two ephemeral SDK signers. Zero-based calls in order:

- A: `begin(18,0,[2,6])` → OPEN #1.
- A: `fold("1",1,1,[2,3])` → PASS_THE_PAGE (expected execution error).
- B: same fold → PAIRED. One receipt includes an idle validator. Three of five votes agreed.
- A: `fold("1",2,2,[0,1])`, B: `fold("1",3,3,[5,6])` → BOUND.
- `inspect("1")` returns all four credited fragments. No further turn is legal.

![Desktop editor](evidence/1440.png)

## Run and verify

Node 24, npm, Python 3.12 and genvm-lint 0.11.0 with the runner declared on line one of the contract. Use Stable Studionet only (61999, https://studio.genlayer.com/api).

```sh
npm ci
npm test
npm run build
npm run dev
npm run lint
npm run verify
```

The Python tests use local fixtures. Lint retrieves the deployed bytes and checks equality before running the official linter. Verify is read-only and checks the source, finality, majority votes, expected rejection and latest-final state. For a historical snapshot see [receipts and readback](evidence/verification.json), [case hashes](evidence/cases.json), [deployment](deployment.json), [lint](evidence/lint-deployed.json) and [mobile view](evidence/390.png). Append a receipt hash to https://explorer-studio.genlayer.com/tx/ to inspect it.

Use an injected wallet with test GEN or a temporary browser signer funded by the Studionet faucet. Temporary keys are held in memory only. The pending transaction hash and arguments stay in local storage for resumption. Wait for finality and readback before acting again. Never use real funds.

For an independent deployment use a separate working copy without deployment.json or the existing evidence directory. Run `npm run deploy` and rebuild. The deployment script resumes from evidence/deploy.json, stores temporary keys under ignored artifacts until success and never rewrites an existing completed deployment. Historical cases and links belong to the original instance.
