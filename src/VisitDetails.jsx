import {useCashierData} from './cashier-api.mjs';
import React,{useMemo,useState} from 'react';
import {Button,Pagination} from 'antd';

import {metrics} from './cashier-visits.mjs';

const columns = Object.entries(metrics);
const stamp=t=>new Date((t+28800)*1000).toISOString().slice(0,19).replace('T',' ');
const intervalEnd=(time,start,step)=>start+Math.ceil((time-start)/step)*step;
export default function VisitDetails({reports,start,end,step,onDetail,source}){
  const [sort,setSort]=useState({key:null,dir:0});
  const [page,setPage]=useState(1);
  const [uidInput,setUidInput]=useState('');
  const [uidFilter,setUidFilter]=useState('');
  const filtered=useMemo(()=>uidFilter ? reports.filter(row=>row.actUid===uidFilter) : reports,[reports,uidFilter]);
  function search(uid){
    setUidFilter(uid.trim());
    setPage(1);
  }
  const rows=useMemo(()=>{
    if(!sort.dir)return filtered;
    const key=sort.key;
    return [...filtered].sort((a,b)=>{
      if(key==='intervalEnd') return sort.dir*(intervalEnd(a.time,start,step)-intervalEnd(b.time,start,step));
      if(a[key]==null || b[key]==null)return Number(a[key]==null)-Number(b[key]==null);
      return sort.dir*(a[key]-b[key]);
    });
  },[filtered,sort,start,step]);
  const result=useCashierData(source,{view:'details',start,end,step,page,uid:uidFilter,key:sort.dir?sort.key:'',dir:sort.dir});
  const count=source?result.data?.count??0:rows.length;
  const visible=source?result.data?.rows??[]:rows.slice((page-1)*20,page*20);
  function toggle(key){
    const dir=sort.key!==key || !sort.dir ? 1 : sort.dir===1 ? -1 : 0;
    setSort({key,dir});setPage(1);
  }
  function sortHeader([key,label]) {
      const dir=sort.key===key?sort.dir:0;
      return <th key={key} aria-sort={dir===1?'ascending':dir===-1?'descending':'none'}><button type="button" onClick={()=>toggle(key)} aria-label={label+'排序'}>
        <span>{label}</span>
        <svg aria-hidden="true" width="10" height="14" viewBox="0 0 10 14">
          <path className={dir===1?'active':''} d="M5 1 9 6H1Z"/>
          <path className={dir===-1?'active':''} d="M1 8H9L5 13Z"/>
        </svg>
      </button></th>;
  }
  return <section className="co-card visit-details"><header className="visit-list-header">
      <h2>明细列表</h2>
      <form className="visit-uid-search" role="search" aria-label="明细用户筛选"
        onSubmit={event=>{event.preventDefault();search(uidInput);}}>
        <input type="search" aria-label="按用户ID筛选明细" placeholder="输入 UID" value={uidInput}
          onChange={event=>{const uid=event.target.value;setUidInput(uid);if(!uid)search('');}}/>
        <button type="submit" aria-label="搜索 UID" title="搜索 UID">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>
          </svg>
        </button>
      </form>
      <small aria-live="polite">{count.toLocaleString('zh-CN')} 条上报</small></header>

    <div className="co-scroll" role="region" aria-label="上报明细，可水平滚动查看全部列" tabIndex={0}><table><thead><tr>{sortHeader(['time','上报时间'])}{sortHeader(['intervalEnd',(step===60?'分钟':'秒')+'区间截止'])}<th>用户ID</th>
    {columns.map(sortHeader)}<th>操作</th></tr></thead><tbody>
    {visible.map((r,i)=><tr key={i}><td>{stamp(r.time)}</td><td>{stamp(intervalEnd(r.time,start,step)).slice(11)}</td><td>{r.actUid??'—'}</td>
    {columns.map(([key])=><td key={key}>{r[key]==null?'—':r[key]+' ms'}</td>)}<td><Button type="link" disabled={!r.actUid} onClick={()=>onDetail(r,source?[r]:reports)}>查看详情</Button></td></tr>)}
    {!visible.length&&<tr><td colSpan={columns.length+4}>{result.error || (result.loading?'正在读取明细':uidFilter?'此时间窗口没有该 UID 的上报记录':'此时间窗口没有上报记录')}</td></tr>}
    </tbody></table></div><Pagination current={page} onChange={setPage} pageSize={20} total={count} showSizeChanger={false} hideOnSinglePage/></section>;
}







