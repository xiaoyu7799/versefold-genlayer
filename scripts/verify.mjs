import {
  chain,
  read,
  finalized,
  leaderReceipt,
  deployedCode,
  hash,
  encode,
  slim,
} from "./runtime.mjs";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const json = async (p) => JSON.parse(await readFile(p));
const deployment = await json("deployment.json");
const { address, source, sourceSha256, transaction } = deployment;
const { browser, rejection, reason, keys } = await json("evidence/cases.json");
await chain();
const bytes = await readFile(source);
assert.equal(hash(bytes), sourceSha256);
assert.equal(await deployedCode(address), bytes.toString());
const lint = await json("evidence/lint-deployed.json");
assert(
  lint.output.ok &&
    lint.sourceMatches &&
    lint.exitCode === 0 &&
    lint.deployedSourceSha256 === sourceSha256,
);
const receipts = await Promise.all(
  [
    transaction,
    ...browser,
    ...(browser.includes(rejection) ? [] : [rejection]),
  ].map(async (h) => {
    const tx = await finalized(h);
    assert.equal(tx.to_address.toLowerCase(), address.toLowerCase());
    const leader = leaderReceipt(tx);
    const votes = Object.values(tx.consensus_data.votes);
    assert(votes.filter((v) => v === "agree").length > votes.length / 2, h);
    const error = leader.genvm_result?.stderr?.match(
      /ValueError: ([A-Z_]+)/,
    )?.[1];
    if (h === rejection) {
      assert.equal(leader.execution_result, "ERROR");
      assert.equal(error, reason);
    } else assert.equal(leader.execution_result, "SUCCESS", h);
    return {
      ...slim(tx),
      execution: leader.execution_result,
      error,
      equivalenceOutputs: Object.keys(leader.eq_outputs ?? {}),
    };
  }),
);
const states = await Promise.all(
  keys.map((k) => read(address, "inspect", [k])),
);
const actors = receipts.map((t) => t.from_address.toLowerCase());
assert.equal(receipts.length, 6);
assert.equal(states[0].status, "BOUND");
assert.notEqual(actors[1], actors[3]);
assert.equal(actors[1], actors[2]);
assert.deepEqual(
  states[0].turns.map((t) => t.by),
  [actors[1], actors[3], actors[1], actors[3]],
);
for (const i of [1, 3, 4, 5]) assert(receipts[i].equivalenceOutputs.length);
for (const t of states[0].turns)
  assert.equal(
    t.fragment,
    t.positions.map((i) => states[0].lines[t.row].split(" ")[i]).join(" "),
  );
const report = { deployment, sourceMatches: true, receipts, states };
if (process.argv.includes("--save"))
  await writeFile("evidence/verification.json", encode(report) + "\n");
else console.log("Live readback:", encode(states));
console.log(
  "Source matched.",
  receipts.length,
  "FINALIZED receipts verified.",
  states.map((s) => s.status),
);
