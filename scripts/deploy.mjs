import { startRun, ensureDeployment } from "./runtime.mjs";
const run = await startRun(1);
console.log(await ensureDeployment(run));
