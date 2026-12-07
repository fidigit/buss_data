const stages = [
  ['totalDurationMs', '首屏总耗时', '#36597d'],
  ['appInitDurationMs', '主框架就绪', '#468ca4'],
  ['entryDurationMs', '入口并行初始化', '#358fa5'],
  ['cashierDurationMs', '收银台页内渲染', '#bd7036']
];
const limits = [500, 1000, 2000, 5000, 10000, Infinity];

export function summarize(rows) {
  return stages.map(([key, label, color]) => {
    const points = rows.map((row, index) => ({value: row[key], index}))
      .filter(p => Number.isFinite(p.value)).sort((a,b) => a.value - b.value);
    const n = points.length;
    const median = n ? (points[Math.floor((n-1)/2)].value + points[Math.floor(n/2)].value)/2 : null;
    const counts = limits.map(() => 0);
    for (const p of points) counts[limits.findIndex(limit => p.value < limit)]++;
    return {key,label,color,points,median,counts};
  });
}

export function trimSlowTail(group) {
  const points = group.points;
  if (points.length < 4) return group;
  function quartile(fraction) {
    const position = (points.length - 1) * fraction;
    const low = points[Math.floor(position)].value;
    const high = points[Math.ceil(position)].value;
    return low + (high - low) * (position % 1);
  }
  const upper = quartile(0.75);
  const fence = upper + 1.5 * (upper - quartile(0.25));
  const firstHidden = points.findIndex(point => point.value > fence);
  return firstHidden < 0 ? group : {...group, points: points.slice(0, firstHidden)};
}


