import {useCashierData} from './cashier-api.mjs';
import React, {useMemo,useState} from 'react';
import {DatePicker, Segmented, Select, Empty} from 'antd';
import {Line} from '@ant-design/plots';
import dayjs from 'dayjs';
import VisitDetails from './VisitDetails.jsx';
import {windowReports,indexVisits, trendBuckets, beijingDate, metrics} from './cashier-visits.mjs';

const clock = s => new Date((Number(s)+28800)*1000).toISOString().slice(11,19);
const shift = (date,n) => new Date(Date.parse(date+'T00:00:00Z')+86400000*n).toISOString().slice(0,10);
function comparison(current, previous) {
  if(current == null || !previous) return '—';
  const delta=(current/previous-1)*100;
  return (delta>0?'+':'')+delta.toFixed(1)+'%';
}
export default function CashierVisits({dataset,onDetail,source}){
  const days=useMemo(()=>source ? new Map(source.daily.map(d=>[d.date,d])) : indexVisits(dataset),[dataset,source]);
  const [openedAt]=useState(()=>Date.now()/1000);
  const yesterday=beijingDate(openedAt-86400);
  const [date,setDate]=useState(yesterday);
  const [until,setUntil]=useState(()=>clock(openedAt).slice(0,5));
  const [minutes,setMinutes]=useState(60);
  const [step,setStep]=useState(60);
  const [stat,setStat]=useState('max');
  const end=Date.parse(date+'T'+until+':00+08:00')/1000;
  const start=end-minutes*60;
  const reports=useMemo(()=>source?[]:windowReports(days,start,end),[days,start,end,source]);
  const trend=useCashierData(source,{view:'window',start,end,step});
  const points=useMemo(()=>source ? trend.data??[] : trendBuckets(days,start,end,step,reports),[source,trend.data,days,start,end,step,reports]);
  const day=days.get(date);
  const read=(d,key)=>key==='pv'?d?.pv:source?d?.uv:d?.hasUsers?d.users.size:null;
  return <><div className="co cashier-visits">
    <section className="co-card"><header><h2>PV/UV 访问指标概况</h2></header>
    <div className="visit-kpis">{[['pv','首屏上报次数（PV）'],['uv','上报用户数（UV）']].map(([key,label])=>{
      const value=read(day,key);
      return <div key={key}><span>{label}</span><strong>{value?.toLocaleString('zh-CN')??'—'}</strong><small>较前日 {comparison(value,read(days.get(shift(date,-1)),key))}　较 7 日前 {comparison(value,read(days.get(shift(date,-7)),key))}</small></div>;
    })}</div></section>
    <section className="co-card"><h2>收银台耗时趋势</h2><div className="visit-controls">
    <label>统计日 <DatePicker aria-label="访问指标统计日" value={dayjs(date)} allowClear={false} disabledDate={d=>source ? d.format('YYYY-MM-DD')<source.first || d.format('YYYY-MM-DD')>source.last : d.format('YYYY-MM-DD')!==yesterday && !days.has(d.format('YYYY-MM-DD'))} onChange={d=>d&&setDate(d.format('YYYY-MM-DD'))}/></label>
    <label>截止时间（北京）<input type="time" value={until} onChange={e=>e.target.value&&setUntil(e.target.value)}/></label>
    <label>查看窗口<Select aria-label="查看窗口" value={minutes} options={[5,15,60].map(value=>({value,label:'最近 '+value+' 分钟'}))} onChange={setMinutes}/></label>
    <Segmented aria-label="统计粒度" value={step} onChange={setStep} options={[{label:'按秒',value:1},{label:'按分钟',value:60}]}/>
    <Segmented aria-label="统计方法" value={stat} onChange={setStat} options={[{label:'最大值',value:'max'},{label:'最小值',value:'min'},{label:'平均值',value:'mean'},{label:'中位数',value:'median'},{label:'P90',value:'p90'}]}/></div>
    <p>{beijingDate(start)} {clock(start)} 至 {date} {clock(end)} · 各时间点汇总上一统计区间，包含截止时刻</p>
    {points.some(p=>p.n)?<div className="visit-trend-plot"><Line height={355} data={points} xField="time" yField={stat} colorField="series" shapeField="smooth" connectNulls={false} point={{size:2}} animate={false}
      scale={{color:{domain:Object.values(metrics),range:['#36597d','#358fa5','#74bfcd','#bd7036','#e9ac73','#e9ac73','#e9ac73']},x:{type:'linear',domain:[start+step,end],nice:false,tickCount:6},y:{nice:true}}}
      axis={{x:{title:false,labelFormatter:v=>clock(v)},y:{title:'耗时（豪秒）'}}} legend={{color:{position:'bottom'}}}
      tooltip={{title:d=>clock(d.time),items:[d=>({name:d.series,value:d.n?d[stat].toFixed(3)+' 秒 · '+d.n+' 次上报 · '+(d.users??'—')+' 人':'无样本'})]}}/></div>:
    <Empty description={trend.error || (trend.loading?'正在计算趋势':!day?'该统计日没有上报数据':source||day.timed.length?'此时间窗口没有有效耗时，请调整截止时间或窗口':'此日无有效时间戳，请导入含 time 列的 CSV')}/>}</section></div>
    <div className="visit-detail-panel"><VisitDetails source={source} end={end} key={[date,end,minutes,step].join()} reports={reports} step={step} start={start} onDetail={onDetail}/></div></>;
}






