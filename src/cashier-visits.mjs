export const metrics = {
  totalDurationMs:'首屏总耗时', appInitDurationMs:'主框架就绪', entryDurationMs:'入口并行初始化',
  cashierDurationMs:'收银台页内', directAssetDurationMs:'直接进资产', planeDurationMs:'平面模式', stereoDurationMs:'立体模式'
};
export const beijingDate = seconds => new Date((seconds+28800)*1000).toISOString().slice(0,10);
export function indexVisits(rows) {
  const days = new Map();
  for (const row of rows) {
    if (!days.has(row.date)) days.set(row.date,{pv:0, users:new Set(), timed:[], hasUsers:false});
    const day = days.get(row.date);
    day.pv++;
    day.hasUsers ||= row.hasUserColumn;
    if (row.userId) day.users.add(row.userId);
    if (Number.isFinite(row.time)) day.timed.push(row);
  }
  return days;
}
export function windowReports(days,start,end) {
  const result=[];
  for(const date of new Set([beijingDate(start),beijingDate(end)])){
    for(const row of days.get(date)?.timed ?? []){
      if(row.time>start && row.time<=end) result.push(row);
    }
  }
  return result;
}
export function trendBuckets(days,start,end,step,rows=windowReports(days,start,end)) {
  const buckets=new Map();
  for(let time=start+step;time<=end;time+=step) buckets.set(time,[]);
  for(const row of rows) buckets.get(start+Math.ceil((row.time-start)/step)*step).push(row);
  const points=[];
  for(const [time,rows] of buckets){
    for(const [key,series] of Object.entries(metrics)){
      const valid=rows.filter(r=>Number.isFinite(r[key]));
      const values=valid.map(r=>r[key]).sort((a,b)=>a-b);
      const n=values.length;
      const quantile=q=>{
        const pos=(n-1)*q,low=values[Math.floor(pos)];
        return (low+(values[Math.ceil(pos)]-low)*(pos%1))/1000;
      };
      points.push({time,series,n,users:valid.some(r=>r.hasUserColumn)?new Set(valid.map(r=>r.userId).filter(Boolean)).size:null,
        max:n?values[n-1]/1000:null,min:n?values[0]/1000:null,mean:n?values.reduce((a,b)=>a+b,0)/n/1000:null,median:n?quantile(.5):null,p90:n?quantile(.9):null});
    }
  }
  return points;
}


