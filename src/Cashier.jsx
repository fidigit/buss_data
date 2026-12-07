import {readCashier,useCashierData} from './cashier-api.mjs';
import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ConfigProvider, Segmented, DatePicker, Pagination, InputNumber, Button, Alert, Empty } from 'antd';
import dayjs from 'dayjs';
import zhCN from 'antd/locale/zh_CN';
import 'dayjs/locale/zh-cn';
import { parseCashierCsv } from './cashier-csv.mjs';
import CashierVisits from './CashierVisits.jsx';
import CashierOverview from './CashierOverview.jsx';
import {beijingDate} from './cashier-visits.mjs';
import './styles.css';
import './cashier.css';
import './cashier-wide-preview.css';

const modes = { plane: '平面模式', directAsset: '直接进资产', stereo: '立体模式' };
const fields = [
  ['totalDurationMs','首屏总耗时','项目入口 → 首屏绘制完成','var(--total)'],
  ['entryDurationMs','入口并行初始化','项目入口 → 入口并行初始化完成','var(--init-light)'],
  ['appInitDurationMs','主框架就绪','项目入口 → 系统初始化完成','var(--init)'],
  ['cashierDurationMs','收银台页内','进入收银台 → 首屏绘制完成','var(--render)'],
  ...Object.entries(modes).map(([key,label]) => [key+'DurationMs',label,'进入收银台 → 对应场景首屏完成','var(--render-light)'])
];
const fmt = n => n == null ? '—' : n.toLocaleString('zh-CN',{maximumFractionDigits:2});

dayjs.locale('zh-cn');
function Cashier(){
  const [source,setSource]=useState(null);
  const [days,setDays]=useState(1);
  async function loadMysql(days){
    setLoading(true);
    setError('');
    try{
      const result=await readCashier({view:'daily',days});

      setSource({...result,days});
      setDataset([]);
      setFilename('MySQL · 最近 '+days+' 天');
      setRange([dayjs(result.first),dayjs(result.last)]);
      setDay(dayjs(result.last));
      setMode('range');
      setUidView(null);
      setPage(1);
    }catch(error){setError(error.message)}
    finally{setLoading(false)}
  }
  const [dataset, setDataset] = useState([]);
  const [filename, setFilename] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  React.useEffect(()=>{loadMysql(1)},[]);
  const fileInput = useRef(null);
  const detail = useRef(null);
  const bounds = React.useMemo(() => {
    if(source)return [dayjs(source.first),dayjs(source.last)];
    if(!dataset.length){const day=dayjs(beijingDate(Date.now()/1000-86400));return [day,day]}
    const dates = dataset.map(row => row.date).sort();
    return [dayjs(dates[0]), dayjs(dates.at(-1))];
  }, [dataset,source]);
  const [firstDate, lastDate] = bounds;
  const disabledDate = value => value.isBefore(firstDate, 'day') || value.isAfter(lastDate, 'day');
  async function importCsv(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      const rows = parseCashierCsv(await file.text());
      const dates = rows.map(row => row.date).sort();
      const endDate = dayjs(dates.at(-1));
      setRange([dayjs(dates[0]), endDate]);
      setDay(endDate);
      setMode('range');
      setUidView(null); setPage(1);
      setSource(null);setDataset(rows);
      setFilename(file.name);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }
  const [showAll,setShowAll] = useState(false);
  const [mode, setMode] = useState('range');
  const [range, setRange] = useState([firstDate, lastDate]);
  const [day, setDay] = useState(lastDate);
  const [page, setPage] = useState(1);
  const [start, end] = (mode === 'day' ? [day, day] : range).map(value => value.format('YYYY-MM-DD'));
  const available = React.useMemo(() => dataset.filter(sample => sample.date >= start && sample.date <= end), [dataset, start, end]);
  const [uidView,setUidView] = useState(null);
  const timelineRows = uidView?.dataset === dataset ? uidView.rows : available;
  const summary=useCashierData(source,{view:'overview',from:start,to:end});
  const selected=useCashierData(uidView || !summary.data?.count?null:source,{view:'one',from:start,to:end,offset:page-1});
  const s = source&&!uidView?selected.data:timelineRows[page-1];
  const count=source?summary.data?.count??0:available.length;
  const jumpPending=useRef(false);
  React.useEffect(()=>{
    if(jumpPending.current && s){
      jumpPending.current=false;
      detail.current?.scrollIntoView({block:'start'});
    }
  },[s,page]);
  function openDetail(row,windowRows) {
    const rows=windowRows.filter(item=>item.actUid===row.actUid);
    setUidView({dataset,rows});
    setPage(rows.indexOf(row)+1);
    requestAnimationFrame(() => {
      const card = detail.current;
      if (!card) return;
      const topInset = Math.min(204, window.innerHeight * 0.19);
      window.scrollBy({top: card.getBoundingClientRect().top - topInset, behavior: 'instant'});
    });
  }
  const total = s?.totalDurationMs;
  const enter = total == null || s.cashierDurationMs == null ? null : total-s.cashierDurationMs;
  return <ConfigProvider locale={zhCN} theme={{token:{colorPrimary:'#36597d',fontFamily:'Microsoft YaHei UI, PingFang SC, Segoe UI, sans-serif'}}}><main className="report-shell cashier"><section className="report-panel">
    <header className="report-header"><div><div className="report-eyebrow"><i className="report-dot"/>收银台性能分析</div><h1>首屏耗时与统计区间</h1></div><div style={{display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}>
      <span>最近</span><InputNumber aria-label="MySQL 最近天数" min={1} max={90} precision={0} value={days} onChange={setDays}/><span>天（截至昨天）</span>
      <Button type="primary" loading={loading} disabled={!days} onClick={()=>loadMysql(days)}>读取 MySQL</Button>
      <input hidden ref={fileInput} type="file" accept=".csv,text/csv" onChange={importCsv}/><Button type="primary" loading={loading} onClick={() => fileInput.current?.click()}>本地导入 CSV</Button></div></header>
    {error && <Alert type="error" showIcon title={"导入失败 · " + error}/>}
    <CashierVisits key={filename} source={source} dataset={dataset} onDetail={openDetail}/>
    {s && <div className="cash-navigation"><span>{s.date} · {modes[s.renderMode]} · 第 {page} 条上报</span><Pagination simple={{readOnly:true}} current={page} total={uidView?timelineRows.length:count} pageSize={1} onChange={setPage} hideOnSinglePage showSizeChanger={false}/></div>}    {s ? <><section ref={detail} className="timing-hero"><div><span>首屏总耗时</span><div className="hero-number">{fmt(total)} <small>ms</small></div><code>totalDurationMs</code></div>
      <div className="phase-summary"><div className="phase-label"><span>项目启动</span><span>首屏绘制完成</span></div>
      <div className="phase-line">{total>0 && enter!=null && <i style={{width:100*enter/total+'%'}}/>}</div>
      <div className="phase-pair"><div><span>进入收银台前</span><b>{fmt(enter)} ms</b></div><div><span>收银台页内 · {modes[s.renderMode]}</span><b>{fmt(s.cashierDurationMs)} ms</b></div></div></div></section>
    <div className="cash-body">{uidView && <p>用户 ID {s.actUid} · 当前窗口第 {page} / {timelineRows.length} 条 · {new Date((s.time+28800)*1000).toISOString().slice(11,19)}（北京） <Button size="small" onClick={()=>{setUidView(null);setPage(1)}}>返回全部上报</Button></p>}<div className="chart-heading"><div><h2>阶段时间轴</h2><p>从项目启动计时，虚线标记进入收银台的时刻。</p></div><label className="all-fields"><input type="checkbox" checked={showAll} onChange={e=>setShowAll(e.target.checked)}/> 显示全部场景</label></div><div className="cash-scroll"><div className="cash-grid"><div className="cash-row axis"><span>指标 / 上报字段</span><div>{[0,25,50,75,100].map(x=><span key={x}>{fmt(total == null ? null : total*x/100)}</span>)}</div><span>耗时 (ms)</span></div>
    {fields.map(([key,label,detail,color],i)=>{if(i>=4 && !showAll && key!==s.renderMode+"DurationMs") return null; const v=s[key]; const start=i<3?0:enter;return <div className="cash-row" key={key} title={detail}><div><b>{label}</b><code>{key}</code></div><div className="track">{enter!=null && total>0 && <i style={{left:100*enter/total+'%'}}/>}{v!=null && start!=null && total>0 && <em style={{left:100*start/total+'%',width:100*v/total+'%',background:color}}/>}</div><strong>{fmt(v)}</strong></div>})}</div></div></div></> : <Empty style={{margin:64}} description={selected.error||(selected.loading?'正在读取时间轴':'所选日期没有上报样本')}/>}
    <div className="filter-bar">
      <div className="filter-field"><label>统计时间</label>
        <Segmented aria-label="统计时间" options={[{label:'日期范围',value:'range'},{label:'某一日',value:'day'}]} value={mode} onChange={value => {setMode(value); setUidView(null); setPage(1);}} />
      </div>
      <div className="filter-field"><label htmlFor="cashier-date">{mode === 'day' ? '统计日期' : '开始与结束日期'}</label>
        {mode === 'day'
          ? <DatePicker id="cashier-date" value={day} disabledDate={disabledDate} allowClear={false} onChange={value => {if(value){setDay(value); setUidView(null); setPage(1);}}} />
          : <DatePicker.RangePicker id={{start:'cashier-date',end:'cashier-end-date'}} value={range} disabledDate={disabledDate} allowClear={false} onChange={value => {if(value?.every(Boolean)){setRange(value); setUidView(null); setPage(1);}}} />}
      </div>
      <small>{filename || '暂未读取'} · 所选日期 {count} 条上报</small>
    </div>
    {summary.error && <Alert type="error" title={summary.error}/>}
    {summary.loading && <p>正在计算耗时分布…</p>}
    {(!source || summary.data) && <CashierOverview rows={available} summary={summary.data} modes={modes} select={index => {
      if(source && index+1!==page) jumpPending.current=true;
      else detail.current?.scrollIntoView({block:'start'});
      setUidView(null);
      setPage(index+1);
    }}/>}</section></main></ConfigProvider>
}
createRoot(document.getElementById('root')).render(<Cashier/>);















