import {createConnection} from 'mysql2/promise';
import {metrics,beijingDate,trendBuckets} from './src/cashier-visits.mjs';
import {summarize,trimSlowTail} from './src/cashier-stats.mjs';

const table='dwd_report_marki_report_marki_buss_delay';
const keys=Object.keys(metrics);
const columns=keys.map(key=>key.replace(/[A-Z]/g,c=>'_'+c.toLowerCase()));
const projection=['date','time','render_mode','act_uid','user_id',...columns].map(c=>'\x60'+c+'\x60').join(',');
const order=' ORDER BY '+projection;
function record(row){
  const item={date:row.date,time:Number(row.time),renderMode:row.render_mode,actUid:row.act_uid==null?null:String(row.act_uid),userId:row.user_id==null?null:String(row.user_id),hasUserColumn:true};
  columns.forEach((col,i)=>{item[keys[i]]=row[col]==null?null:Number(row[col])});
  return item;
}
function compact(group){
  const size=group.points.length;
  const points=size<=300?group.points:Array.from({length:300},(_,i)=>group.points[Math.round(i*(size-1)/299)]);
  return {...group,size,points};
}
export function overview(rows){
  const groups=summarize(rows);
  const slow=groups[0].points.slice(-3).reverse();
  const examples={};
  for(const {index} of slow){
    const {renderMode,cashierDurationMs}=rows[index];
    examples[index]={renderMode,cashierDurationMs};
  }
  return {count:rows.length,groups:groups.map(compact),trimmed:groups.map(trimSlowTail).map(compact),slow,examples,
    overFive:groups[0].points.filter(p=>p.value>5000).length};
}
function check(ok){
  if(!ok)throw Object.assign(new Error('Invalid request'),{code:'BAD_REQUEST'});
}
export async function cashierQuery(params,res){
  const days=Number(params.get('days'));
  check(Number.isInteger(days)&&days>=1&&days<=90);
  const today=Date.parse(beijingDate(Date.now()/1000)+'T00:00:00+08:00')/1000;
  const first=beijingDate(today-days*86400),last=beijingDate(today-86400);
  const env=process.env;
  if(!env.MYSQL_PASSWORD)throw Object.assign(new Error(),{code:'MYSQL_NOT_CONFIGURED'});
  const db=await createConnection({host:env.MYSQL_HOST||'10.130.87.26',port:Number(env.MYSQL_PORT||10130),
    database:env.MYSQL_DATABASE||'hiido_report',user:env.MYSQL_USER||'sodadev_o',password:env.MYSQL_PASSWORD,
    dateStrings:true,supportBigNumbers:true,bigNumberStrings:true,connectTimeout:8000});
  const stop=()=>db.destroy();
  if(res.destroyed){stop();return}
  res.once('close',stop);
  try{
    const query=async(sql,args)=>(await db.query({sql,timeout:90000},args))[0];
    const view=params.get('view');
    if(view==='daily'){
      const daily=await query("SELECT date,COUNT(*) pv,COUNT(DISTINCT NULLIF(TRIM(CAST(user_id AS CHAR)),'')) uv FROM "+table+" WHERE date BETWEEN ? AND ? GROUP BY date ORDER BY date",[beijingDate(today-(days+7)*86400),last]);
      return {first,last,daily:daily.map(r=>({date:r.date,pv:Number(r.pv),uv:Number(r.uv)}))};
    }
    if(view==='window'||view==='details'){
      const start=Number(params.get('start')),end=Number(params.get('end')),step=Number(params.get('step'));
      check([1,60].includes(step)&&[300,900,3600].includes(end-start)&&Number.isInteger(end)&&end<=today&&end>today-days*86400);
      const args=[beijingDate(Math.max(start,today-days*86400)),beijingDate(end-1),start,end];
      const where=' FROM '+table+' WHERE date BETWEEN ? AND ? AND time > ? AND time <= ?';
      if(view==='window'){
        const rows=(await query('SELECT '+projection+where,args)).map(record);
        return trendBuckets(null,start,end,step,rows);
      }
      const page=Number(params.get('page')),uid=params.get('uid'),key=params.get('key');
      check(Number.isSafeInteger(page)&&page>0&&page<10000000);
      let filter=where;
      if(uid){check(uid.length<=128);filter+=' AND CAST(act_uid AS CHAR)=?';args.push(uid)}
      const [{n}]=await query('SELECT COUNT(*) n'+filter,args);
      const sort=key==='time'?'time':key==='intervalEnd'?'CEIL(time/'+step+')':columns[keys.indexOf(key)];
      const direction=params.get('dir')==='-1'?' DESC':' ASC';
      const ordering=sort?' ORDER BY '+sort+' IS NULL,'+sort+direction+','+projection:order;
      const rows=await query('SELECT '+projection+filter+ordering+' LIMIT 20 OFFSET ?', [...args,(page-1)*20]);
      return {count:Number(n),rows:rows.map(record)};
    }
    const from=params.get('from'),to=params.get('to');
    check(from>=first&&from<=to&&to<=last&&[from,to].every(s=>/^\d{4}-\d{2}-\d{2}$/.test(s)));
    const sql='SELECT '+projection+' FROM '+table+' WHERE date BETWEEN ? AND ?'+order;
    if(view==='one'){
      const offset=Number(params.get('offset'));
      check(Number.isSafeInteger(offset)&&offset>=0);
      const rows=await query(sql+' LIMIT 1 OFFSET ?',[from,to,offset]);
      return rows.length?record(rows[0]):null;
    }
    check(view==='overview');
    const rows=[];
    const stream=db.connection.query({sql,timeout:120000},[from,to]).stream();
    for await(const raw of stream){
      const item=record(raw);
      rows.push({renderMode:item.renderMode,totalDurationMs:item.totalDurationMs,appInitDurationMs:item.appInitDurationMs,
        entryDurationMs:item.entryDurationMs,cashierDurationMs:item.cashierDurationMs});
    }
    return overview(rows);
  }finally{res.off('close',stop);db.destroy()}
}


