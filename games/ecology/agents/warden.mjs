// Informed baseline: a warden who reads only the public observation and legal mask.
// Keeps the herd under what the grass can feed, keeps about one wolf per ten deer, and replants.
export function reset() {}
export function act({ observation: o, legal }) {
  const ids = new Set(legal.map(({ id }) => id));
  const feeds = o.meadowFeeds;
  if (ids.has('release-wolf') && (o.wolves + 2) * 10 <= o.deer) return 'release-wolf';
  if (ids.has('cull-wolf') && o.wolves * 7 > o.deer) return 'cull-wolf';
  if (ids.has('cull-deer') && o.deer > feeds * 0.9) return 'cull-deer';
  if (ids.has('restore-meadow') && o.meadow < 90) return 'restore-meadow';
  if (ids.has('feed-deer') && o.deer < feeds * 0.5 && o.forecast.snow >= 2) return 'feed-deer';
  return 'end-season';
}
