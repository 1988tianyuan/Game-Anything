// In-game evidence for one exact player ZIP. Only a run whose steps all pass marks it verified.
export const HOST_STEPS = ['install', 'start', 'decision', 'counterexample', 'replay', 'transfer'];

/**
 * @param {object|null} record Parsed host-check.json.
 * @param {string} sha256 Digest of the ZIP being checked.
 * @param {{path: string, sha256: string}} [compiledDll] Packaged assembly.
 * @returns {{status: 'pass'|'fail'|'not_run', problems: string[], missing: string[]}}
 */
export function hostCheckStatus(record, sha256, compiledDll) {
  if (!record) return { status: 'not_run', problems: ['no host-check.json'], missing: HOST_STEPS };
  if (record.schemaVersion !== 1) return { status: 'fail', problems: ['host-check.json schemaVersion must be 1'], missing: [] };
  if (record.sha256 !== sha256) return { status: 'not_run', problems: ['host-check.json belongs to a different ZIP'], missing: HOST_STEPS };
  if (compiledDll && (record.compiledDll?.path !== compiledDll.path || record.compiledDll?.sha256 !== compiledDll.sha256)) {
    return { status: 'fail', problems: ['host-check.json does not describe the compiled DLL'], missing: HOST_STEPS };
  }
  const problems = [];
  let best = null;
  for (const [index, run] of (record.runs ?? []).entries()) {
    const steps = new Map((run.steps ?? []).map((step) => [step.id, step]));
    const touched = [...steps.values()].some((step) => step.status !== 'not_run');
    if (touched && !run.target?.gameVersion) problems.push(`runs[${index}] needs target.gameVersion`);
    if (touched && !run.testedAt) problems.push(`runs[${index}] needs testedAt`);
    for (const step of steps.values()) {
      if (step.status === 'fail') problems.push(`runs[${index}].${step.id} failed: ${step.observed ?? ''}`.trim());
      if (step.status === 'pass' && !(step.observed && step.evidence)) problems.push(`runs[${index}].${step.id} passed without an observation and evidence path`);
    }
    const missing = HOST_STEPS.filter((id) => steps.get(id)?.status !== 'pass');
    if (!best || missing.length < best.length) best = missing;
  }
  if (problems.length) return { status: 'fail', problems, missing: best ?? HOST_STEPS };
  if (!best || best.length) return { status: 'not_run', problems: [`steps not yet passed: ${(best ?? HOST_STEPS).join(', ')}`], missing: best ?? HOST_STEPS };
  return { status: 'pass', problems: [], missing: [] };
}

export function hostCheckTemplate(sha256, target, expected, compiledDll) {
  return {
    schemaVersion: 1, sha256, ...(compiledDll ? { compiledDll } : {}),
    runs: [{ target, testedAt: null, tester: null,
      steps: HOST_STEPS.map((id) => ({ id, expected: expected[id], observed: null, status: 'not_run', evidence: null })) }],
  };
}
