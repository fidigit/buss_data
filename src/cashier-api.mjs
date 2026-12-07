import {useEffect,useState} from 'react';

export async function readCashier(params,signal){
  const response=await fetch('/api/cashier?'+new URLSearchParams(params),{cache:'no-store',signal});
  if(!response.headers.get('content-type')?.includes('application/json')) throw new Error('请启动收银台 MySQL 后端服务');
  const result=await response.json();
  if(!response.ok)throw new Error(result.error||'读取失败');
  return result;
}

export function useCashierData(source,params){
  const key=source?new URLSearchParams({...params,days:source.days}).toString():'';
  const [state,setState]=useState({});
  useEffect(()=>{
    if(!source){setState({});return}
    const controller=new AbortController();
    setState({key,source,loading:true});
    readCashier(key,controller.signal).then(data=>{
      if(!controller.signal.aborted)setState({source,key,data});
    }).catch(error=>{
      if(!controller.signal.aborted)setState({source,key,error:error.message});
    });
    return ()=>controller.abort();
  },[source,key]);
  return state.source===source&&state.key===key?state:{loading:!!source};
}
