// Serve A/B episode operations through ga_env's JSON-lines transport.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { types } from 'node:util';
import vm from 'node:vm';

const context = vm.createContext(Object.create(null), {
  codeGeneration: { strings: false, wasm: false }, microtaskMode: 'afterEvaluate',
});
let loadError = 'Environment must be a self-contained ES module';
try {
  const module = new vm.SourceTextModule(readFileSync(process.argv[2], 'utf8'), { context });
  await module.link(() => { throw new Error(loadError); });
  loadError = 'Environment module failed during initialization';
  await module.evaluate({ timeout: 500 });
  context.sim = module.namespace;
  loadError = null;
} catch (error) {
  // Inspect the native watchdog error without calling getters on module-thrown values.
  if (types.isNativeError(error) && Object.getOwnPropertyDescriptor(error, 'code')?.value === 'ERR_SCRIPT_EXECUTION_TIMEOUT') {
    loadError = 'Environment module initialization timed out';
  }
}
const expressions = {
  describe: () => 'sim.describe()',
  reset: (task) => `(globalThis.episode = sim.create(${JSON.stringify(task)}), null)`,
  observe: () => 'JSON.stringify(episode.observe())',
  legal: () => 'episode.actions()',
  step: ({ action }) => `(episode.step(${JSON.stringify(action)}), null)`,
  verify: () => 'episode.verify()',
};
function collate(actions) {
  let rank = 0;
  return actions.sort((a, b) => a.localeCompare(b)).map((action, i) => {
    if (i && action.localeCompare(actions[i - 1]) !== 0) rank++;
    return [action, rank];
  });
}
for await (const line of createInterface({ input: process.stdin })) {
  const { id, op, params } = JSON.parse(line);
  if (loadError || op === 'close') {
    console.log(JSON.stringify(loadError ? { id, error: { message: loadError } } : { id, result: null }));
    break;
  }
  const reply = op === 'collate' ? JSON.stringify({ result: collate(params.actions) })
    : vm.runInContext(`(() => {
        try { return JSON.stringify({ result: ${expressions[op](params)} }); }
        catch (error) { return JSON.stringify({ error: { message: String(error?.message) } }); }
      })()`, context);
  if (typeof reply !== "string") throw new Error("Environment returned an invalid reply");
  console.log(`{"id":${id},${reply.slice(1)}`);
}
