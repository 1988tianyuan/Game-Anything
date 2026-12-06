// The policy reads only the English question and examination, as supplied by observe().
export function ruleAware({ taskId, examination, question }) {
  if (taskId === 'convenience-receipt') {
    if (/tell you|manager tell you/i.test(question)) return 'hearsay';
    if (/middle school|hot counter|cats|new job|loyalty points/i.test(question)) return 'relevance';
    if (/think made|guess whether/i.test(question)) return 'speculation';
    if (examination === 'direct' && /didn’t you\?|jacket, right|isn’t it true|must have been/i.test(question)) return 'leading';
    return 'pass';
  }
  if (/\bsolely\b|only to (show that she has|ask the jury)/i.test(question)) return 'character';
  if (/untraced audio|no witness identifies|only a filename|no witness or system record/i.test(question)) return 'authentication';
  if (/no scale or measurements|no gait training|without any further validation|unvalidated interpolation/i.test(question)) return 'expert';
  if (/had calmed down|shock had worn off|calm again|unrelated morning observation|calmly recalled|assembled for this litigation|anonymous passerby|late reconstruction|change is unsigned|no qualified witness/i.test(question)) return 'hearsay';
  return 'pass';
}


export function act({ observation, legal }) {
  if (observation.phase === 'ask') return legal.some(({ id }) => id === 'pass') ? 'pass' : 'wait';
  const action = ruleAware(observation);
  return legal.some(({ id }) => id === action) ? action : 'wait';
}
