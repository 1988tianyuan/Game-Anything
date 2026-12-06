// Knowledge ablation: the same planner as informed.mjs, but it plans with a shuffled material
// table (timber believed to act like cable, cable like steel, steel like timber).
process.env.KNOWLEDGE = 'shuffled';
const agent = await import('./informed.mjs');
export const act = agent.act;
export const reset = agent.reset;
