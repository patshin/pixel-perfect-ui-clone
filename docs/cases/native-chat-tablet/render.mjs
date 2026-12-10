import fs from 'node:fs/promises';
import path from 'node:path';
import {loadDependency} from '../../../skills/pixel-perfect-ui-clone/scripts/runtime.mjs';
const {chromium} = await loadDependency('playwright');
const out=process.argv[2] || '.pph/panel-sources';
const seeds = [
 ['到货监测','配送中心',1096,724,33,7,'−1.48%','35.4','18.6%','华东干线'],
 ['库存分析','周转情况',1032,740,35,7,'+0.92%','42.7','23.8%','南区转运'],
 ['运输时效','履约明细',1192,754,32,8,'−0.73%','31.6','17.4%','西区联运'],
 ['站点运营','作业明细',1144,752,34,8,'+2.16%','38.5','26.3%','北区枢纽'],
 ['补货进度','入仓记录',1064,744,31,9,'−1.06%','54.3','19.7%','中区支线'],
 ['分拨概览','线路明细',1224,798,36,8,'+0.84%','27.9','21.6%','东区速运']
];
const browser=await chromium.launch({executablePath:process.env.PPH_BROWSER_EXECUTABLE,args:['--no-sandbox']});
try{
 await fs.mkdir(out,{recursive:true});
 for(const [n,[title,sub,width,height,pitch,count,rate,volume,share,route]] of seeds.entries()){
  const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
  const colors=['#18796e','#346495','#8c5628','#4b677d','#486c43','#805b80'], cc=colors[n], tickv=[80+n*4,60+n*3,40+n*2,20+n,0];
  const rows=Array.from({length:count},(_,i)=>`<tr><td>${['淞南','北苑','东港','南岭','河西','城东','临江','新桥','石湖'][i]}站</td><td>${['在途','已到达','待发运'][(n+i)%3]}</td><td>${150+n*9+i*17}</td><td>${(1+(i*9+n*3)/100).toFixed(2)}%</td><td>${12+n+i}:25</td></tr>`).join('');
  const chart=tickv.map((v,i)=>`<div class="tick" style="top:${15+i*23}px"><span id="tick${i}">${v}</span></div>`).join('');
  await p.setContent(`<!doctype html><meta charset=utf-8><style>
  *{box-sizing:border-box}body{margin:0;background:#f5f6f2;color:#202c31;font:15px "Noto Sans CJK SC",Arial,sans-serif}main{max-width:1160px;margin:auto;padding:24px 40px}header{display:flex;align-items:center;justify-content:space-between}h1{font-size:29px;margin:0;letter-spacing:.02em}header time{font-size:13px}.summary{margin:16px 0;display:grid;grid-template-columns:repeat(3,1fr);background:white;border-top:3px solid ${cc};padding:12px 18px}.summary small{display:block;color:#52616b}strong{font:600 27px/1.45 Arial,sans-serif;color:${cc}}section{background:white;padding:12px 18px;margin-bottom:12px}h2{margin:0 0 7px;font-size:17px}.plot{height:128px;position:relative;overflow:visible}.tick{position:absolute;left:32px;right:8px;height:1px;background:#bdc6c6}.tick span{position:absolute;right:100%;margin-right:6px;top:-8px;font:13px/16px Arial}.plot svg{position:absolute;left:32px;top:14px;height:92px;width:calc(100% - 40px);overflow:visible}table{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed;text-align:right}td,th{padding:0 10px;font-weight:400}td:first-child,td:nth-child(2),th:first-child,th:nth-child(2){text-align:left}thead{background:#e9eeec}th{height:26px;font-size:13px}tbody tr{height:${pitch}px}td{font-size:14px;border-bottom:1px solid #b7c3c1}tr:nth-child(even) td{background:#f9faf8}</style>
  <main><header><h1 id="name">${title}</h1><time>2026 / 11 / ${18+n}</time></header><div class=summary><div><small>已处理（万件）</small><strong id="volume">${volume}</strong></div><div><small>较上月</small><strong id="rate">${rate}</strong></div><div><small>在途占比</small><strong id="share">${share}</strong></div></div>
  <section><h2 id="route">${route}</h2><div class=plot>${chart}<svg viewBox="0 0 1000 92" preserveAspectRatio="none"><polyline points="0,80 120,54 245,63 390,37 530,43 692,19 820,35 1000,7" fill="none" stroke="${cc}" stroke-width="2.4"/></svg></div></section>
  <section><h2 id="sub">${sub}</h2><table><thead><tr><th>站点</th><th>状态</th><th>运单数</th><th>异常率</th><th>更新时间</th></tr></thead><tbody>${rows}</tbody></table></section></main>`);
  await p.evaluate(()=>document.fonts.ready);
  const info=await p.evaluate(({count})=>{
   const rect=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}};
   const idFields=['name','route','sub','volume','rate','share','tick0','tick1','tick2','tick3','tick4'];
   const fields=idFields.map(id=>{const el=document.getElementById(id);const range=document.createRange();range.selectNodeContents(el);const b=range.getBoundingClientRect();
    return {id,kind:['name','route','sub'].includes(id)?'text':'number',box:[Math.floor(b.left)-3,Math.floor(b.top)-2,Math.ceil(b.right)+3,Math.ceil(b.bottom)+2],truth:el.textContent}});
   for(const [id,selector] of [['row-name','tbody tr:last-child td:first-child'],['row-rate','tbody tr:nth-child(3) td:nth-child(4)']]){
    const el=document.querySelector(selector),range=document.createRange();range.selectNodeContents(el);const b=range.getBoundingClientRect();fields.push({id,kind:id==='row-name'?'text':'number',box:[Math.floor(b.left)-3,Math.floor(b.top)-2,Math.ceil(b.right)+3,Math.ceil(b.bottom)+2],truth:el.textContent})}
   const tb=rect(document.querySelector('tbody')),plot=rect(document.querySelector('.plot'));
   const lines=[...document.querySelectorAll('tbody tr')].map(el=>el.getBoundingClientRect().bottom-.5);
   const ticks=[...document.querySelectorAll('.tick')].map(el=>el.getBoundingClientRect().top+.5);
   const grids=[{id:'table',count,box:[Math.ceil(tb.x),Math.floor(tb.y)+3,Math.floor(tb.x+tb.w),Math.ceil(tb.y+tb.h)+7],truth:lines},
    {id:'chart',count:ticks.length,box:[Math.ceil(plot.x)+45,Math.floor(plot.y)+3,Math.floor(plot.x+plot.w)-12,Math.ceil(plot.y+plot.h)-7],truth:ticks}];
   return {fields,grids};
  },{count});
  const id='page-'+String(n+1).padStart(2,'0');
  await p.screenshot({path:path.join(out,id+'.png')});await fs.writeFile(path.join(out,id+'.html'),await p.content());
  await fs.writeFile(path.join(out,id+'.json'),JSON.stringify({id,viewport:[width,height],split:n<2?'development':'holdout',...info},null,2));
  await p.close();
 }
}finally{await browser.close()}
