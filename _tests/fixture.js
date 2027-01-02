"use strict";
(() => {
  // 固定随机顺序。旧交互用例只提供兴趣候选，探索通道返回空集。
  Math.random=()=>0.999999;
  const data=new Map(),pending=[],requests=[],notices=[];
  let rejectWrites=false;
  Object.defineProperty(window,"localStorage",{value:{
    getItem:k=>data.get(k)??null,
    setItem:(k,v)=>{ if(rejectWrites)throw new DOMException("演练：容量已满","QuotaExceededError");data.set(k,v) },
    removeItem:k=>data.delete(k)
  }});
  window.alert=x=>notices.push(String(x));
  window.fetch=(url,init={})=>new Promise(resolve=>{
    const u=new URL(url,location.href);
    if (u.searchParams.get("q")?.includes("archived:false stars:>5 is:public"))
      return resolve(new Response(JSON.stringify({items:[],total_count:0})));
    const req={url:u,method:init.method||'GET',body:init.body||'',page:u.searchParams.get('page'),q:u.searchParams.get('q'),finish:(body,status=200,headers={})=>resolve(new Response(JSON.stringify(body),{status,headers}))};
    requests.push(req);pending.push(req);
  });
  window.mock={pending,requests,notices,data,blockWrites(){rejectWrites=true}};
})();
