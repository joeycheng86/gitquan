"use strict";
(async()=>{
 const $=s=>document.querySelector(s),tick=()=>new Promise(r=>setTimeout(r,20));
 let frame,w,d,m,pass=0,fail=0;
 const el=s=>d.querySelector(s),click=s=>el(s).click(),txt=s=>el(s)?.textContent.trim()||'空',visible=s=>!!el(s)?.getClientRects().length;
 const view=k=>click('[data-view="'+k+'"]');
 const report=(name,ok,detail)=>{
   const row=$("tbody").insertRow();
   for(let msg of [name,ok?'通过':'未通过',detail]) row.insertCell().textContent=msg;
   row.cells[1].className=ok?'ok':'bad';ok?pass++:fail++;
 };
 const repo=(name,owner='sample')=>({id:name.charCodeAt(0),private:false,visibility:'public',name,owner:{login:owner,avatar_url:'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=',html_url:'https://example.invalid/'+owner},full_name:owner+'/'+name,description:'仅供审核的示例项目 '+name,topics:['demo'],license:{spdx_id:'MIT'},pushed_at:'2026-12-01T00:00:00Z',created_at:'2025-01-01',html_url:'https://example.invalid/'+name,language:'Python',stargazers_count:1024,forks_count:200,open_issues_count:8});
 const respond=async(items,total=items.length)=>{m.pending.shift().finish({items,total_count:total});await tick()};
 const setup=async(width=1180)=>{
  if(frame)frame.remove();frame=document.createElement('iframe');frame.width=width;frame.height=760;
  const r=new Promise(res=>frame.onload=res);frame.src='/frame.html';$('main').append(frame);await r;
  w=frame.contentWindow;d=w.document;m=w.mock;await tick();
 };
 const config=async()=>{click('#settings-btn');el('#cfg-ai-base').value='https://example.invalid/v1';el('#cfg-ai-key').value='DEMO_ONLY';el('#cfg-ai-model').value='fixture';click('#settings-save');click('#settings-close');await tick()};
 const result=async obj=>{m.pending.shift().finish({choices:[{message:{content:JSON.stringify(obj)}}]});await tick()};
 const a=repo('Alpha'),b=repo('Beta','second'),batch=Array.from({length:30},(_,i)=>repo('Test'+i,'sample'+i)),batch2=Array.from({length:30},(_,i)=>repo('Other'+i,'other'+i));
 try{
 await setup();await respond([a,b],90);
 report('发现页',d.querySelectorAll('.card').length===2,'模拟返回两条，显示 '+d.querySelectorAll('.card').length+' 张卡片');
 click('.card-title');report('基础详情',d.querySelectorAll('#detail-sections .section').length===6,'详情段落数 '+d.querySelectorAll('#detail-sections .section').length);
 click('#detail-close');click('[data-action=like]');click('[data-action=fav]');view('favorites');await tick();
 report('点赞与收藏',txt('.card-title')==='Alpha'&&txt('[data-action=like]').includes('已赞')&&m.data.has('gitquan:favorites'),'收藏项 '+txt('.card-title')+'，标题 '+txt('#view-title'));
 report('收藏页标题',txt('#view-title').includes('收藏'),'切换收藏后标题为 '+txt('#view-title'));
 click('[data-action=fav]');await tick();report('取消收藏',!el('.card'),'剩余 '+d.querySelectorAll('.card').length+' 个');
 await setup();view('favorites');await respond([a],200);
 report('慢请求时切换收藏',!el('.card')&&!visible('#load-more'),'激活 '+txt('.nav-btn.active')+'，显示 '+txt('.card-title')+'，加载更多 '+visible('#load-more'));
 await setup();await respond([a],100);click('[data-category=proxy]');await tick();m.pending.shift().finish({message:'Validation failed'},422);await tick();
 const before=!!el('.card');if(before)click('.card-title');await tick();
 report('分类请求失败',!before,'错误 '+txt('#status')+'，旧卡片 '+txt('.card-title')+'，可打开 '+visible('#detail-overlay'));
 await setup();await respond(batch,100);click('#load-more');click('#load-more');await respond(batch,100);click('#load-more');await tick();
 const pages=m.requests.map(x=>x.page).join(' → ');report('连续加载更多',pages==='1 → 2 → 3','发出的页码 '+pages);
 await setup();await respond(batch,100);view('following');await tick();
 report('无关注作者',!visible('#load-more')&&txt('#view-title').includes('关注'),'标题 '+txt('#view-title')+'，加载更多 '+visible('#load-more'));
 await setup();await respond([a,b]);click('.topic');await tick();report('标签跳转',/^topic:demo( is:public)?$/.test(m.pending[0]?.q),'点击标签后 q = '+m.pending[0]?.q);
 await setup();await respond([a,b]);m.blockWrites();await config();click('[data-action=fav]');
 report('存储失败反馈',!txt('#settings-msg').includes('已保存')&&txt('#notice').includes('未能保存'),'写入被拒，页面提示 '+(el('#notice')?txt('#notice'):txt('#settings-msg')));
 await setup();await respond([a,b]);await config();click('.card-title');click('#detail-ai');click('#detail-close');click('.card:nth-child(2) .card-title');
 await result({what:'Alpha专属内容',titleZh:'甲',canDo:['甲'],cannotDo:['乙'],install:'待核',forWhom:'测试',activity:'测试'});
 report('深读返回时切换项目',!txt('#detail-sections').includes('Alpha'),'标题 '+txt('#detail-title')+'，第一段 '+txt('#detail-sections p'));
 await setup();await respond([a,b]);await config();click('.card-title');click('#detail-ai');await result({});
 report('模型返回空对象',!!el('#detail-sections p')?.textContent.trim(),'第一段 '+txt('#detail-sections p')+'，按钮 '+txt('#detail-ai'));
 await setup();await respond([a]);click('.card-title');click('#detail-ai');w.document.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await tick();
 report('嵌套弹窗按一次 Esc',visible('#detail-overlay')&&!visible('#settings-overlay'),'设置可见 '+visible('#settings-overlay')+'，详情可见 '+visible('#detail-overlay'));
 await setup();await respond([a],90);el('#search-input').value='alpha';click('#search-btn');await tick();m.pending.shift().finish({message:'Rate limited'},403,{'x-ratelimit-remaining':'0','x-ratelimit-reset':String(Math.floor(Date.now()/1000)+40)});await tick();
 report('限流横幅出现',visible('#rate-banner'),'HTTP 403 且剩余额度为 0');
 view('discover');await tick();report('缓存结果与限流提示',!txt('#rate-banner').includes('5000'),'复用缓存，横幅仍可见 '+visible('#rate-banner')+'，含 5000 次/小时 '+txt('#rate-banner').includes('5000'));
 
 await setup();await respond([a,b,{...a,private:true,full_name:'hidden/test'},{...b,visibility:'internal',full_name:'internal/test'},{...a,private:undefined,full_name:'unknown/test'}]);
 report('仅公开仓库',d.querySelectorAll('.card').length===2&&m.requests[0].q.endsWith('is:public'),'公开 2 个、私有或不明 3 个，显示 '+d.querySelectorAll('.card').length);
 await config();click('.card-title');click('#detail-ai');
 const good={titleZh:'模拟简介',what:'模拟解读',canDo:['甲'],cannotDo:['乙'],install:'丙',activity:'丁',forWhom:'戊'};
 await result(good);
 report('深读来源和标题',txt('.ai-note').includes('模型生成')&&txt('.card-translated')===good.titleZh,'生成后更新来源说明与中文标题');
 report('密钥不持久化',![...m.data.values()].join('').includes('DEMO_ONLY')&&!m.data.has('gitquan:config'),'检查写入模拟存储的所有值');
 click('#detail-close');click('.card-title');
 report('缓存命中',txt('#detail-sections p')===good.what&&m.pending.length===0,'重新打开同一项目');
 click('#detail-ai');await result({});report('坏结果保留缓存',txt('#detail-sections p')===good.what,'空对象不能覆盖已有解读');
 click('#detail-close');click('#settings-btn');
 el('#cfg-ai-base').value='https://another.invalid/v1';el('#cfg-ai-base').dispatchEvent(new w.Event('input'));
 report('切换端点清空旧密钥',!el('#cfg-ai-key').value,'新域名要求重新输入密钥');
 await setup();await respond([a,b]);click('#settings-btn');el('#cfg-ai-base').value='http://example.invalid/v1';el('#cfg-ai-key').value='DEMO_ONLY';el('#cfg-ai-model').value='fixture';click('#settings-save');
 report('拒绝非本机明文模型地址',txt('#settings-msg').includes('HTTPS'),'无外部请求');
 await setup();await respond(batch);for(let i=0;i<11;i++)click('.card:nth-child('+(i+1)+') [data-action=follow]');
 view('following');await tick();
 const groups=[];
 for(let i=0;i<3;i++){
  if(!m.pending.length)break;
  groups.push(m.pending[0].q);await respond([a]);
  const next=Array.from(d.querySelectorAll('button')).find(t=>t.textContent==='下一组');
  if(!next||next.disabled)break;
  next.click();await tick()
 }
 report('第 11 位作者可检索',groups.length===3&&groups[2].includes('user:sample10')&&groups.every(q=>!q.includes(' OR ')),'组数 '+groups.length);
 await setup();await respond(batch,80);click('#load-more');m.pending.shift().finish({},500);await tick();
 if(visible('#retry'))click('#retry');
 report('失败后重试原页',m.requests.map(r=>r.page).join(',')==='1,2,2'&&d.querySelectorAll('.card').length===30,'页码 '+m.requests.map(r=>r.page).join(','));
 await setup();m.pending.shift().finish({items:[a],total_count:30,incomplete_results:true});await tick();
 report('不完整结果明示',txt('#status').includes('部分'),'状态 '+txt('#status'));
 await setup(390);await respond([a,b]);report('手机分类入口',visible('#category-list')&&visible('#add-category'),'宽 390，分类可见 '+visible('#category-list')+'，自定义标签可见 '+visible('#add-category'));
 report('手机基础排版',d.documentElement.scrollWidth<=390,'宽 390，页面宽 '+d.documentElement.scrollWidth+'，顶栏高 '+Math.round(el('.topbar').getBoundingClientRect().height));
 await setup();await respond(batch,100);click('#load-more');await respond(batch2,100);
 w.scrollTo(0,1500);await tick();await tick();const savedY=w.scrollY;
 view('hot-new');await tick();const hotLabel=txt('#refresh-list');await respond([a],90);const hotY=w.scrollY;
 view('discover');await tick();await tick();await tick();
 report('列表位置记忆',savedY>500&&hotY<50&&d.querySelectorAll('.card').length===60&&Math.abs(w.scrollY-savedY)<80,'发现滚到 '+Math.round(savedY)+'，热榜顶部 '+Math.round(hotY)+'，切回 '+Math.round(w.scrollY)+'，卡片 '+d.querySelectorAll('.card').length);
 click('#refresh-list');await tick();const refreshPending=m.pending.length;await respond(batch,100);await tick();
 report('手动刷新回第一条',refreshPending===1&&d.querySelectorAll('.card').length===30&&w.scrollY<50&&hotLabel==='刷新','刷新发请求 '+refreshPending+'，卡片 '+d.querySelectorAll('.card').length+'，滚动 '+Math.round(w.scrollY)+'，热榜按钮 '+hotLabel);
 $('#summary').textContent=pass+' 项通过，'+fail+' 项未通过';
 }catch(err){$('#summary').textContent='中断 '+err.message;}
})();
