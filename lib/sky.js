import { performance } from 'node:perf_hooks';

export const cities = Object.freeze({
  trichy: { name: 'Tiruchirappalli', lat: 10.7905, lon: 78.7047 },
  chennai: { name: 'Chennai', lat: 13.0827, lon: 80.2707 },
  coimbatore: { name: 'Coimbatore', lat: 11.0168, lon: 76.9558 },
  bengaluru: { name: 'Bengaluru', lat: 12.9716, lon: 77.5946 },
  mumbai: { name: 'Mumbai', lat: 19.076, lon: 72.8777 },
  delhi: { name: 'New Delhi', lat: 28.6139, lon: 77.2090 }
});
const cache = new Map();
const inflight = new Map();
const bytes = v => Buffer.byteLength(JSON.stringify(v));
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
const pct = v => num(v) !== null && v >= 0 && v <= 100 ? v : null;
const time = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v);
export function hasSecret(value, key) {
  const json = JSON.stringify(value);
  return Boolean(key && [key, encodeURIComponent(key), JSON.stringify(key).slice(1,-1)].some(secret => secret && json.includes(secret)));
}

export function projectEarth(raw) {
  if (!Array.isArray(raw)) throw new Error('Invalid image metadata');
  const valid = raw.filter(r => typeof r?.date === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(r.date) && typeof r.image === 'string' && /^epic_1b_\d{14}$/.test(r.image));
  const r = valid.sort((a,b)=>b.date.localeCompare(a.date))[0];
  if (!r) throw new Error('No archive imagery');
  return {
    capturedAt: r.date.replace(' ','T')+'Z',
    imageUrl: 'https://epic.gsfc.nasa.gov/archive/natural/'+r.date.slice(0,10).replaceAll('-','/')+'/jpg/'+r.image+'.jpg',
    latitude: num(r.centroid_coordinates?.lat),
    longitude: num(r.centroid_coordinates?.lon),
    frames: valid.length
  };
}

export function projectWeather(raw) {
  const current=raw?.current, h=raw?.hourly, sunsets=raw?.daily?.sunset;
  if (!time(current?.time) || !Array.isArray(h?.time) || !Array.isArray(sunsets)) throw new Error('Invalid forecast');
  const hours=h.time.map((t,i)=>({time:t, cloud:pct(h.cloud_cover?.[i]), rain:pct(h.precipitation_probability?.[i]), temp:num(h.temperature_2m?.[i])}))
    .filter(r=>time(r.time) && r.time>=current.time && r.cloud!==null && r.rain!==null && r.temp!==null && sunsets.some(s=>time(s) && s.slice(0,10)===r.time.slice(0,10) && r.time>=s));
  const date=hours[0]?.time.slice(0,10) ?? current.time.slice(0,10);
  const evening=hours.filter(r=>r.time.startsWith(date)).slice(0,6);
  return {date, localTime:current.time, sunset:sunsets.find(s=>time(s)&&s.startsWith(date))??null,
    temperature:num(current.temperature_2m), cloud:pct(current.cloud_cover), hours:evening,
    best:[...evening].sort((a,b)=>a.cloud+a.rain-b.cloud-b.rain)[0]??null};
}

async function request({id, provider, endpoint, url, credential, project, ttl, key, fetcher, useCache}) {
  const start=performance.now(), base={provider,endpoint,credential,method:'GET'};
  const cached=cache.get(id);
  if(useCache && cached?.expires>Date.now() && !hasSecret(cached.result,key)){
    return {...cached.result, trace:{...cached.result.trace,cached:true,ms:Math.round(performance.now()-start)}};
  }
  if(useCache && inflight.has(id)){
    const result=await inflight.get(id);
    if(!hasSecret(result,key)) return {...result,trace:{...result.trace,cached:true,ms:Math.round(performance.now()-start)}};
  }
  const work=(async()=>{
    let status=null, upstreamBytes=0;
    try{
      const response=await fetcher(url,{headers:{accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
      status=response.status;
      const raw=await response.text();
      upstreamBytes=Buffer.byteLength(raw);
      if(!response.ok || upstreamBytes>5_000_000) throw new Error('Upstream unavailable');
      const data=project(JSON.parse(raw));
      if(hasSecret(data,key)) throw new Error('Credential blocked');
      const result={data,trace:{...base,status,ok:true,ms:Math.round(performance.now()-start),upstreamBytes,publicBytes:bytes(data),cached:false}};
      if(useCache) cache.set(id,{result,expires:Date.now()+ttl});
      return result;
    }catch{
      // Never forward raw error messages, URLs, headers, or upstream payloads.
      return {data:null,trace:{...base,status,ok:false,ms:Math.round(performance.now()-start),upstreamBytes,publicBytes:0,cached:false}};
    }
  })();
  if(useCache) inflight.set(id,work);
  try{return await work;}finally{if(useCache) inflight.delete(id);}
}

export async function getSky(cityId,{fetcher=fetch,key=process.env.NASA_API_KEY?.trim()||'DEMO_KEY',useCache=true}={}){
  if(!Object.hasOwn(cities,cityId)) return {status:400,body:{error:'Select a supported city.'}};
  const city=cities[cityId], nasa=new URL('https://api.nasa.gov/EPIC/api/natural/images');
  nasa.searchParams.set('api_key',key);
  const weather=new URL('https://api.open-meteo.com/v1/forecast');
  const params={latitude:city.lat,longitude:city.lon,current:'temperature_2m,cloud_cover',hourly:'temperature_2m,cloud_cover,precipitation_probability',daily:'sunset',timezone:'Asia/Kolkata',forecast_days:2};
  for(const [name,value] of Object.entries(params)) weather.searchParams.set(name,String(value));
  const [earth,forecast]=await Promise.all([
    request({id:'earth',provider:'NASA EPIC',endpoint:'/EPIC/api/natural/images',url:nasa,credential:key==='DEMO_KEY'?'Shared demo · server only':'Private key · server only',project:projectEarth,ttl:600000,key,fetcher,useCache}),
    request({id:'weather:'+cityId,provider:'Open-Meteo',endpoint:'/v1/forecast',url:weather,credential:'Public API · no key required',project:projectWeather,ttl:180000,key,fetcher,useCache})
  ]);
  const body={city:city.name,updatedAt:new Date().toISOString(),earth:earth.data,weather:forecast.data,
    requests:[earth.trace,forecast.trace],security:{exactKeyCheck:'passed',mode:key==='DEMO_KEY'?'demo':'configured'}};
  if(hasSecret(body,key)) return {status:502,body:{error:'Server blocked an unsafe response.'}};
  return {status:earth.data||forecast.data?200:502,body};
}
