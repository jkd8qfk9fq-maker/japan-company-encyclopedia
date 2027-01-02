#!/usr/bin/env node
/**
 * Logo candidates for a person to choose from (JCE-475).
 *
 * company-logos.mjs reads the HTML a site sends and registers what passes its gates. What it leaves over is mostly
 * sites that draw their header with JavaScript, in a stylesheet or as an inline SVG coloured by one. This opens each
 * official homepage once in a real browser, saves the images standing where a logo stands together with a picture of
 * the header, and registers nothing: someone looks at the contact sheet and writes the choice to a picks file, which
 * `company-logos.mjs --picks` passes through the same image gates.
 *
 * Same manners as the fetcher: its own User-Agent, two companies at a time, 15 s timeout, and a 403/429 ends that
 * company at once.
 *
 *   node scripts/pipeline/company-logos.mjs --skip-registered --exclude-file … --emit-targets targets.json
 *   node scripts/pipeline/company-logos-harvest.mjs targets.json out-dir [shard/count]
 *
 * Needs playwright (not a dependency of the site); CHROME_PATH names a browser when playwright has none of its own.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const UA = "Mozilla/5.0 (compatible; KigyoHyakkaBot/1.0; +https://kigyo-hyakka.com/)";
const [, , TARGETS, OUT, SHARD] = process.argv;
const [shardIndex, shardCount] = (SHARD ?? "0/1").split("/").map(Number);
fs.mkdirSync(OUT, { recursive: true });
const todo = JSON.parse(fs.readFileSync(TARGETS, "utf8")).targets
  .filter((_, i) => i % shardCount === shardIndex)
  .filter((t) => !fs.existsSync(`${OUT}/${t.id}/rec.json`));
const H=s=>createHash('md5').update(s).digest('hex').slice(0,10);
const variants=u=>{const a=new URL(u),h=a.hostname,t=h.startsWith('www.')?h.slice(4):'www.'+h;const o=[u];for(const[p,n]of[['https:',h],['https:',t],['http:',h]]){const v=new URL(u);v.protocol=p;v.hostname=n;if(!o.includes(v.href))o.push(v.href)}return o};
const collect=()=>{const out=[];const root=a=>{try{const u=new URL(a.href);return u.hostname.replace(/^www\./,'')===location.hostname.replace(/^www\./,'')&&/^\/([a-z]{2}(-[a-z]{2})?\/?)?(index\.\w+)?$/i.test(u.pathname)}catch{return false}};
 const ctx=e=>{let s='',r=false,hd=false,ft=false;for(let n=e,i=0;n&&n!==document.body&&i<9;n=n.parentElement,i++){s+=' '+(n.id||'')+' '+(n.getAttribute('class')||'');if(n.tagName==='A'&&root(n))r=true;if(n.tagName==='HEADER'||/header/i.test(n.id+' '+(n.getAttribute('class')||'')))hd=true;if(n.tagName==='FOOTER'||/footer/i.test(n.id+' '+(n.getAttribute('class')||'')))ft=true}return{logo:/logo|brand|ロゴ/i.test(s),r,hd,ft}};
 const add=(e,kind,url,alt,svg)=>{const b=e.getBoundingClientRect(),c=ctx(e);const logo=c.logo||/logo|brand/i.test(url||'')||/ロゴ|logo/i.test(alt||'');const top=b.top>=-5&&b.top<220;
  let s=(logo?4:0)+(c.r?4:0)+(c.hd?2:0)+(top?2:0)+(c.ft?1:0)+(b.left<500&&top?1:0);if(b.width>0&&(b.width>900&&b.height>250))s-=6;if(b.width>0&&b.width<30&&b.height<30)s-=5;if(b.width===0)s-=2;if(s<3)return;out.push({kind,url,alt:(alt||'').slice(0,80),svg,s,w:Math.round(b.width),h:Math.round(b.height),x:Math.round(b.left),y:Math.round(b.top),r:c.r,hd:c.hd,ft:c.ft,logo})};
 for(const e of document.querySelectorAll('img'))if(e.currentSrc||e.src)add(e,'img',e.currentSrc||e.src,e.alt);
 for(const e of document.querySelectorAll('svg')){const b=e.getBoundingClientRect();if(b.width<40&&b.height<30)continue;let k=e.cloneNode(true);const a=[e,...e.querySelectorAll('*')],q=[k,...k.querySelectorAll('*')];a.forEach((n,i)=>{const c=getComputedStyle(n);for(const p of['fill','stroke','stroke-width','fill-rule','opacity','fill-opacity','display','stop-color'])if(c.getPropertyValue(p))q[i].style.setProperty(p,c.getPropertyValue(p));});
  let bad=false;k.querySelectorAll('use').forEach(u=>{const h=u.getAttribute('href')||u.getAttribute('xlink:href')||'';const d=h.startsWith('#')&&document.querySelector(CSS.escape?'#'+CSS.escape(h.slice(1)):h);if(!d){bad=true;return}const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.innerHTML=d.tagName.toLowerCase()==='symbol'?d.innerHTML:d.outerHTML;g.style.fill=u.style.fill;if(u.getAttribute('transform'))g.setAttribute('transform',u.getAttribute('transform'));if(!k.getAttribute('viewBox')&&d.getAttribute('viewBox'))k.setAttribute('viewBox',d.getAttribute('viewBox'));u.replaceWith(g)});
  k.setAttribute('xmlns','http://www.w3.org/2000/svg');if(!k.getAttribute('viewBox')){const w=parseFloat(k.getAttribute('width'))||b.width,h=parseFloat(k.getAttribute('height'))||b.height;k.setAttribute('viewBox',`0 0 ${w} ${h}`)}/* caught before it fades in */k.style.opacity='1';k.removeAttribute('width');k.removeAttribute('height');k.style.width='';k.style.height='';const m=new XMLSerializer().serializeToString(k);if(!bad&&m.length<300000)add(e,'svg',location.href,(e.querySelector('title')||{}).textContent||e.getAttribute('aria-label')||'',m)}
 for(const e of document.querySelectorAll('header *,[class*=logo i],[id*=logo i],[id*=header i] *,h1,h1 *')){for(const ps of[null,'::before']){const g=getComputedStyle(e,ps).backgroundImage;const m=/url\("?([^")]+)"?\)/.exec(g||'');if(m&&!m[1].startsWith('data:'))add(e,'bg',m[1],e.textContent.trim())}}
 const ic=[...document.querySelectorAll('link[rel*=icon i]')].map(l=>({url:l.href,sizes:l.getAttribute('sizes')||'',rel:l.rel}));const og=(document.querySelector('meta[property="og:image"]')||{}).content;
 const seen=new Set();return{cands:out.sort((a,b)=>b.s-a.s).filter(c=>{const k=c.svg||c.url;if(seen.has(k))return false;seen.add(k);return true}).slice(0,9),ic,og,title:document.title,text:(document.body?.innerText||'').slice(0,300),foot:(document.body?.innerText||'').slice(-400)}};
(async()=>{const b=await chromium.launch({
  // Chrome's own upgrade of http:// would keep out the official sites that answer only there.
  args: ["--disable-features=HttpsUpgrades,HttpsFirstBalancedModeAutoEnable,HttpsFirstModeV2"],
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});let i=0,n=0;const t0=Date.now();
const work=async()=>{while(i<todo.length){const t=todo[i++];const d=`${OUT}/${t.id}`;const rec={id:t.id,tries:[]};let killer;
 const c=await b.newContext({userAgent:UA,locale:'ja-JP',viewport:{width:1280,height:800},serviceWorkers:'block'});
 const main=async()=>{const p=await c.newPage();const bodies=new Map();p.on('response',r=>{const ct=r.headers()['content-type']||'';if(/image|svg/.test(ct)&&r.status()===200)bodies.set(r.url(),r)});p.on('dialog',x=>x.dismiss().catch(()=>{}));
  for(const u of(t.exact?[t.url]:variants(t.url))){let r;try{r=await p.goto(u,{waitUntil:'domcontentloaded',timeout:15000})}catch(e){rec.tries.push([u,e.message.split('\n')[0].slice(0,120)]);if(rec.tries.length>=3)break;continue}
   const st=r?r.status():0;rec.tries.push([u,st]);if(st===403||st===429){rec.fail='http-'+st;return}if(st>=400)continue;
   await p.waitForLoadState('load',{timeout:8000}).catch(()=>{});await p.waitForTimeout(1200);
   fs.mkdirSync(d,{recursive:true});rec.final=p.url();let g;try{g=await p.evaluate(collect);/* framesets keep the header in a frame */for(const f of p.frames().slice(1,6))try{const h=await f.evaluate(collect);if(new URL(f.url()).hostname===new URL(p.url()).hostname)g.cands.push(...h.cands)}catch{}}catch(e){rec.fail='evaluate:'+e.message.slice(0,100);return}
   await p.screenshot({path:`${d}/head.png`,clip:{x:0,y:0,width:1280,height:260},timeout:8000}).catch(()=>{});
   rec.title=g.title;rec.text=g.text;rec.foot=g.foot;
   const extra=[...g.ic.filter(x=>!/\.ico($|\?)/i.test(x.url)&&!x.url.startsWith('data:')).sort((a,b)=>(parseInt(b.sizes)||(/apple/.test(b.rel)?180:0))-(parseInt(a.sizes)||(/apple/.test(a.rel)?180:0))).slice(0,2).map(x=>({kind:'icon',url:x.url})),...(g.og?[{kind:'og',url:new URL(g.og,p.url()).href}]:[])];
   rec.cands=[];for(const x of[...g.cands,...extra]){if(rec.cands.some(y=>y.url===x.url&&!x.svg))continue;let buf=null;
    if(x.svg)buf=Buffer.from(x.svg);else if(x.url.startsWith('data:')){const m=/^data:([^,]*?)(;base64)?,(.*)$/s.exec(x.url);if(m)buf=m[2]?Buffer.from(m[3],'base64'):Buffer.from(decodeURIComponent(m[3]));x.url=p.url()+'#data-uri'}
    else{const r=bodies.get(x.url);try{if(r)buf=await r.body()}catch{}if(!buf){try{const q=await c.request.get(x.url,{timeout:15000});if(q.status()===403||q.status()===429){x.err='http-'+q.status();x.svg=undefined;rec.cands.push(x);rec.fail='asset-http-'+q.status();break}if(q.ok())buf=await q.body();else x.err='http-'+q.status()}catch(e){x.err=e.message.slice(0,60)}}}
    delete x.svg;if(buf&&buf.length<5e6){x.file=H(buf);fs.writeFileSync(`${d}/${x.file}`,buf)}rec.cands.push(x)}
   return}
  rec.fail=rec.fail||'homepage:'+JSON.stringify(rec.tries[0]?.[1])};
 try{await Promise.race([main(),new Promise((_,j)=>{killer=setTimeout(()=>j(new Error('budget')),75000)})])}catch(e){rec.fail=rec.fail||String(e.message).slice(0,100)}clearTimeout(killer);
 await c.close().catch(()=>{});fs.mkdirSync(d,{recursive:true});fs.writeFileSync(`${d}/rec.json`,JSON.stringify(rec));n++;if(n%10===0)console.log(n,todo.length,Math.round((Date.now()-t0)/1000)+'s')}};
await Promise.all([work(),work()]);await b.close();console.log('done',n)})();
