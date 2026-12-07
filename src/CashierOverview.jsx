import React from 'react';
import { Segmented } from 'antd';
import './cashier-overview.css';

import {summarize,trimSlowTail} from './cashier-stats.mjs';
const seconds = ms => ms == null ? '—' : (ms / 1000).toFixed(2) + ' 秒';
const labels = ['<0.5 秒', '0.5–1 秒', '1–2 秒', '2–5 秒', '5–10 秒', '≥10 秒'];
function DensityRow({group, end, step}) {
  const {points, color, median, key, label} = group;
  const path = React.useMemo(() => {
    if (!points.length) return '';
    const width = 600;
    const counts = new Float64Array(width + 1);
    for (const {value} of points) counts[Math.round(value / end * width)]++;
    const quartile = fraction => {
      const index = (points.length - 1) * fraction;
      const low = points[Math.floor(index)].value;
      return low + (points[Math.ceil(index)].value - low) * (index % 1);
    };
    const bandwidth = Math.max(Math.min(120, end / 20), 0.9 * (quartile(.75) - quartile(.25)) / 1.34 * points.length ** (-.2));
    const sigma = Math.max(1, bandwidth / end * width);
    const heights = new Float64Array(width + 1);
    // Reflect kernels at zero because durations cannot be negative.
    for (let center = 0; center <= width; center++) {
      if (!counts[center]) continue;
      const radius = Math.ceil(5 * sigma);
      for (let x = Math.max(0, center-radius); x <= Math.min(width, center+radius); x++) {
        heights[x] += counts[center] * (Math.exp(-0.5 * ((x-center)/sigma)**2) + Math.exp(-0.5 * ((x+center)/sigma)**2));
      }
    }
    const peak = Math.max(...heights);
    return Array.from(heights, (h,x) => (x ? 'L' : 'M') + x + ',' + (82 - 64*h/peak).toFixed(2)).join(' ');
  }, [points, end]);
  return <div className="co-density-track"><svg viewBox="0 0 600 90" preserveAspectRatio="none" width="100%" role="img" aria-label={label+'，'+points.length+' 个可见样本，中位数 '+seconds(median)}>
    <defs><linearGradient id={'density-'+key} x2="0" y2="1"><stop stopColor={color} stopOpacity=".62"/><stop offset="1" stopColor={color} stopOpacity=".12"/></linearGradient></defs>
    {Array.from({length:Math.round(end/step)+1},(_,i)=><line key={i} x1={600*i*step/end} x2={600*i*step/end} y1="3" y2="82" stroke="#e6edf2"/>)}
    <path d="M0,82H600" stroke="#dce5ec"/>
    {path && <><path d={path+' L600,82 H0 Z'} fill={'url(#density-'+key+')'}/><path d={path} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke"/></>}
    {median!=null && <line x1={600*median/end} x2={600*median/end} y1="10" y2="83" stroke={color} strokeDasharray="4 3"/>}
  </svg></div>;
}

export default function CashierOverview({rows, modes, select, summary}) {
  const groups = React.useMemo(() => summary?.groups ?? summarize(rows), [rows,summary]);
  const total = groups[0].points;
  const slow = summary?.slow ?? total.slice(-3).reverse();
  const [chartType, setChartType] = React.useState('scatter');
  const [hideOutliers, setHideOutliers] = React.useState(false);
  const bucketed = chartType === 'bins';
  const density = chartType === 'density';
  const displayed = React.useMemo(() => hideOutliers && !bucketed ? (summary?.trimmed ?? groups.map(trimSlowTail)) : groups, [groups, hideOutliers, bucketed, summary]);
  const hiddenCount = groups.reduce((sum, group, i) => sum + (group.size ?? group.points.length) - (displayed[i].size ?? displayed[i].points.length), 0);
  const max = Math.max(1,...displayed.map(g => g.points.at(-1)?.value ?? 0));
  const rawStep = max / 5;
  const unit = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1,2,5,10].find(v => v*unit >= rawStep)*unit;
  const end = Math.ceil(max/step)*step;


  const pointLimit = 300;

  return <div className="co">
    <section className="co-kpis" aria-label="顶部概览">
      {[
        ['首屏总耗时 · 中位数',seconds(groups[0].median)],
        ['页内渲染 · 中位数',seconds(groups[3].median)],
        ['首屏超过 5 秒 · 观察阈值',(summary?.overFive ?? total.filter(p => p.value > 5000).length)+' / '+(groups[0].size ?? total.length)+' 次']
      ].map(([label,value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}
    </section>
    <section className="co-card co-distribution">
      <header>
        <div><h2>各阶段耗时分布</h2><p>按阶段查看耗时分布，右侧显示全部有效样本的中位数。</p></div>
        <div className="co-view-switch">
          <label className="co-outlier-control" title={bucketed ? '区间格子按全部有效样本统计' : '隐藏高于上四分位数 + 1.5 倍四分位距的耗时点'}>
            <input type="checkbox" disabled={bucketed} checked={!bucketed && hideOutliers} onChange={event => setHideOutliers(event.target.checked)}/>屏蔽异常点
          </label>
          <Segmented aria-label="耗时分布图形" value={chartType} onChange={setChartType}
            options={[{value:'scatter',label:'散点图',title:'点击圆点查看样本；每阶段最多展示 300 点'},
              {value:'bins',label:'区间格子',title:'显示各耗时区间的有效样本占比'},
              {value:'density',label:'区间分布',title:'每行峰高独立缩放，虚线标记中位数'}]}/>
        </div>
      </header>
      <div className="co-scroll"><div className="co-chart"><div className="co-row co-cap"><span>阶段</span><span className="co-filter-status" role="status">{!bucketed && hideOutliers ? "已屏蔽 "+hiddenCount+" 个阶段耗时点" : ""}</span><span>中位数</span></div>
        {displayed.map((g, stageIndex) => {
          const lanes = [];
          return <div className="co-row co-stage" key={g.key}><span>{g.label}</span>
            {density ? <DensityRow group={g} end={end} step={step}/> : bucketed ? <div className="co-bins">{g.counts.map((count,i) => <div key={i} title={labels[i]+' · '+count+' 条'}><i style={{background:g.color,width:(100*count/(g.size||g.points.length||1))+'%'}}/><span>{g.points.length ? Math.round(100*count/(g.size||g.points.length))+'%' : '—'}</span></div>)}</div> :
              <div className="co-track">
                {Array.from({length:end/step+1},(_,i) => <i key={i} style={{left:100*i*step/end+'%'}}/>)}
                {(g.points.length <= pointLimit ? g.points : Array.from({length:pointLimit}, (_,i) => g.points[Math.round(i*(g.points.length-1)/(pointLimit-1))])).map(p => {
                  const x = 100*p.value/end;
                  let lane = lanes.findIndex(last => x-last > 1.6);
                  if (lane < 0) lane = lanes.length;
                  lanes[lane] = x;
                  const offset = [0,-10,10,-20,20][lane%5];
                  const text = '样本 #'+(p.index+1)+' · '+p.value+' ms';
                  return <button key={p.index} aria-label={g.label+' · '+text} title={text} onClick={()=>select(p.index)} style={{left:x+'%',top:'calc(50% + '+offset+'px)',background:g.color}}/>;
                })}
                {g.median != null && <b style={{left:100*g.median/end+'%'}}/>}
              </div>}
            <strong style={{color:g.color}} title={'有效样本 '+(groups[stageIndex].size ?? groups[stageIndex].points.length)+' 条'}>{seconds(g.median)}</strong></div>;
        })}
        <div className="co-row co-axis"><span/><div>{bucketed ? labels.map(l=><span key={l}>{l}</span>) : Array.from({length:end/step+1},(_,i)=><span key={i}>{+(step*i/1000).toPrecision(3)} 秒</span>)}</div><span/></div>
      </div></div>
    </section>
    <section className="co-card"><header><h2>慢样本明细</h2><small>按首屏总耗时排序 · 前 3 条</small></header><div className="co-scroll"><table><thead><tr>{['样本','渲染场景','首屏总耗时','进入收银台前','页内渲染'].map(s=><th key={s}>{s}</th>)}</tr></thead>
      <tbody>{slow.map(({index,value})=>{const r=summary?.examples[index] ?? rows[index];return <tr key={index}><td><button onClick={()=>select(index)}>#{String(index+1).padStart(2,'0')}</button></td><td>{modes[r.renderMode]}</td><td><b>{seconds(value)}</b></td><td>{seconds(r.cashierDurationMs==null?null:value-r.cashierDurationMs)}</td><td>{seconds(r.cashierDurationMs)}</td></tr>})}</tbody></table>{!slow.length && <p>所选日期没有有效首屏耗时</p>}</div></section>
  </div>;
}






