const $=id=>document.getElementById(id);
const text=(id,v)=>{$(id).textContent=v??'—';};
const el=(tag,value,cls)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;if(cls)n.className=cls;return n;};
const clock=v=>v?.slice(11,16)??'—';
const size=n=>n>=1024?(n/1024).toFixed(1)+' KB':n+' B';
let lastData=null,lastPayload='',lastPath='',sequence=0;
const city=$('city');
const selected=new URLSearchParams(location.search).get('city');
if([...city.options].some(item=>item.value===selected))city.value=selected;
function toggle(open){$('inspector').hidden=!open;$('toggle').setAttribute('aria-expanded',String(open));if(open)$('inspector').scrollIntoView({behavior:'smooth',block:'start'});}
$('toggle').onclick=()=>toggle($('inspector').hidden);
$('close').onclick=()=>{toggle(false);$('toggle').focus();};
function render(data){
 const earth=data?.earth,w=data?.weather,img=$('earth-image'),placeholder=$('earth-placeholder');
 img.hidden=true;img.removeAttribute('src');placeholder.hidden=false;
 placeholder.textContent=earth?'Loading NASA archive image…':'NASA imagery is temporarily unavailable.';
 img.onload=()=>{img.hidden=false;placeholder.hidden=true;};
 img.onerror=()=>{img.hidden=true;placeholder.hidden=false;placeholder.textContent='NASA archive image could not be loaded.';};
 if(earth&&/^https:\/\/epic\.gsfc\.nasa\.gov\/archive\/natural\/\d{4}\/\d{2}\/\d{2}\/jpg\/epic_1b_\d{14}\.jpg$/.test(earth.imageUrl))img.src=earth.imageUrl;
 text('captured',earth?.capturedAt.replace('T',' ').slice(0,16));
 text('center',earth?.latitude!=null&&earth?.longitude!=null?earth.latitude.toFixed(1)+'°, '+earth.longitude.toFixed(1)+'°':'—');
 text('weather-title',data?.city?data.city+' sky':'Evening outlook');
 text('temp',w?.temperature!=null?Math.round(w.temperature)+'°C':'—');text('cloud',w?.cloud!=null?w.cloud+'%':'—');text('sunset',clock(w?.sunset));
 text('best',w?.best?clock(w.best.time)+' IST':'Unavailable');
 text('best-detail',w?.best?w.best.cloud+'% cloud · '+w.best.rain+'% rain':'');
 text('date',w?'After sunset · '+w.date+' · IST':'Forecast unavailable');
 $('hours').replaceChildren();
 for(const h of w?.hours??[]){
   const n=el('div',undefined,'hour'+(h.time===w.best?.time?' best-hour':''));
   const meter=el('meter');meter.min=0;meter.max=100;meter.value=h.cloud;meter.setAttribute('aria-label',h.cloud+' percent cloud cover');
   n.append(el('strong',h.cloud+'%'),meter,el('strong',clock(h.time)),el('small',h.rain+'% rain'),el('small',Math.round(h.temp)+'°C'));
   $('hours').append(n);
 }
 if(!w?.hours?.length)$('hours').append(el('p','No forecast hours available.','note'));
 text('count',data?.requests?.length??0);text('path','GET '+lastPath);
 $('requests').replaceChildren();
 for(const r of data?.requests??[]){
   const card=el('article',undefined,'request'),head=el('div',undefined,'trace-head');
   head.append(el('h3',r.provider),el('span',r.ok?(r.cached?'Cached':'HTTP '+r.status):(r.status?'HTTP '+r.status:'Failed'),r.ok?'pass':'fail'));
   const stats=el('div',undefined,'trace-stats');
   for(const [label,val] of [['Duration',r.ms+' ms'],['Upstream JSON',size(r.upstreamBytes)],['Selected data',size(r.publicBytes)]]){
     const box=el('div');box.append(el('small',label),el('strong',val));stats.append(box);
   }
   card.append(head,el('p',r.method+' '+r.endpoint),el('p',r.credential+' · '+(r.cached?'Server cache':'Server fetch')),stats);$('requests').append(card);
 }
 text('server-check',data?.security?.exactKeyCheck==='passed'?'Server exact-key scan: passed. '+(data.security.mode==='demo'?'Shared NASA demo credential in use.':'Private NASA key configured.'):'Server check unavailable.');
}
async function load(){
 const version=++sequence;
 city.disabled=true;$('refresh').disabled=true;$('scan').disabled=true;
 text('status','Fetching NASA imagery and local forecast…');
 text('check-result','Scan the browser-visible resources after the response arrives.');$('check-result').className='note';
 lastPath='/api/sky?city='+encodeURIComponent(city.value);
 history.replaceState(null,'','?city='+encodeURIComponent(city.value));
 try{
   const response=await fetch(lastPath,{cache:'no-store'});const raw=await response.text();const data=JSON.parse(raw);
   if(version!==sequence)return;
   lastData=data;lastPayload=raw;render(data);
   const ok=data.requests?.filter(r=>r.ok).length??0;
   text('status',ok===2?'Both sources returned data · '+new Date(data.updatedAt).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':ok===1?'One source unavailable. Showing available data.':data.error??'Both sources unavailable. Try refreshing later.');
   $('scan').disabled=!data.requests?.length;
 }catch{lastData=null;lastPayload='';render(null);text('status','Unable to connect to the server. Please retry.');}
 finally{if(version===sequence){city.disabled=false;$('refresh').disabled=false;}}
}
city.onchange=load;$('refresh').onclick=load;
$('scan').onclick=async()=>{
 if(!lastData)return;
 const version=sequence;$('scan').disabled=true;text('check-result','Scanning browser resources…');
 try{
   const resources=await Promise.all(['/','/styles.css','/app.js'].map(async p=>{const r=await fetch(p,{cache:'no-store'});if(!r.ok)throw new Error('Scan failed');return r.text();}));
   if(version!==sequence)return;
   const patterns=[/[?&](?:api[_-]?key|access[_-]?token)=[a-z0-9_-]{8,}/i, /["'](?:api[_-]?key|access[_-]?token|authorization)["']\s*:\s*["'][a-z0-9_.-]{12,}/i];
   const demo=['DEMO','KEY'].join('_');
   const suspect=[...resources,lastPayload,document.documentElement.outerHTML].some(s=>patterns.some(p=>p.test(s))||s.includes(demo));
   const direct=performance.getEntriesByType('resource').some(e=>{try{return ['api.nasa.gov','api.open-meteo.com'].includes(new URL(e.name).hostname);}catch{return false;}});
   const pass=!suspect&&!direct&&lastData.security?.exactKeyCheck==='passed';
   $('check-result').className='note '+(pass?'pass':'fail');
   text('check-result',pass?'PASS · No common credential patterns found in browser-visible resources. No direct browser JSON API calls observed.':'CHECK FAILED · Investigate suspicious credentials, direct API calls or missing server scan.');
 }catch{$('check-result').className='note fail';text('check-result','Scan incomplete. Retry when all page resources are available.');}
 finally{if(version===sequence)$('scan').disabled=false;}
};
load();
