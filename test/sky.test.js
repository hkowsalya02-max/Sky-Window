import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {getSky,projectEarth,projectWeather,hasSecret} from '../lib/sky.js';
const secret=['test','private','credential','9381'].join('_');
const earth=[{date:'2026-12-21 12:40:30',image:'epic_1b_20261221124030',centroid_coordinates:{lat:12,lon:34},untrusted:secret}];
const weather={current:{time:'2026-12-23T15:00',temperature_2m:28,cloud_cover:42},daily:{sunset:['2026-12-23T18:00','2026-12-24T18:00']},hourly:{time:['2026-12-23T17:00','2026-12-23T18:00','2026-12-23T19:00','2026-12-23T20:00','2026-12-24T18:00'],cloud_cover:[45,70,10,20,0],precipitation_probability:[0,10,5,12,0],temperature_2m:[28,25,24,23,24]},unknown:secret};
const response=url=>new Response(JSON.stringify(url.hostname==='api.nasa.gov'?earth:weather),{status:200});
const opts={key:secret,useCache:false};
test('two server-only requests; explicit key-free response projection',async()=>{
 const urls=[];const out=await getSky('trichy',{...opts,fetcher:async url=>{urls.push(url);return response(url);}});
 assert.equal(out.status,200);assert.equal(urls.length,2);assert.equal(urls.find(u=>u.hostname==='api.nasa.gov').searchParams.get('api_key'),secret);
 assert.equal(urls.find(u=>u.hostname==='api.open-meteo.com').searchParams.has('api_key'),false);
 assert.equal(hasSecret(out.body,secret),false);assert.equal(out.body.requests.every(r=>r.ok),true);assert.equal(out.body.earth.imageUrl.includes('?'),false);
 assert.equal(out.body.requests[0].upstreamBytes,Buffer.byteLength(JSON.stringify(earth)));
});
test('invalid city rejected without any upstream call',async()=>{
 let calls=0;for(const city of ['unknown','__proto__','constructor','https://example.org']){const out=await getSky(city,{...opts,fetcher:()=>{calls++;}});assert.equal(out.status,400);}assert.equal(calls,0);
});
test('upstream failure retains working source and hides raw secrets',async()=>{
 const out=await getSky('trichy',{...opts,fetcher:async url=>url.hostname==='api.nasa.gov'?new Response(secret,{status:429}):response(url)});
 assert.equal(out.status,200);assert.equal(out.body.earth,null);assert.equal(out.body.requests[0].status,429);assert.equal(hasSecret(out.body,secret),false);
});
test('network exception never reaches browser',async()=>{
 const out=await getSky('trichy',{...opts,fetcher:async()=>{throw new Error(secret);}});
 assert.equal(out.status,502);assert.equal(hasSecret(out.body,secret),false);assert.ok(out.body.requests.every(r=>!r.ok));
});
test('reject arbitrary image names and malformed forecasts',()=>{
 assert.throws(()=>projectEarth([{...earth[0],image:'../../'+secret}]));assert.throws(()=>projectWeather({}));
});
test('forecast selects first evening, best lowest cloud plus rain',()=>{
 const data=projectWeather(weather);assert.equal(data.hours.length,3);assert.equal(data.best.time,'2026-12-23T19:00');
});
test('a key embedded in projected field is blocked',async()=>{
 const out=await getSky('trichy',{key:'20261221124030',useCache:false,fetcher:response});assert.equal(out.body.earth,null);
});
test('public assets contain no demo credential or server test secret',async()=>{
 for(const path of ['index.html','styles.css','app.js']){
   const contents=await readFile(new URL('../public/'+path,import.meta.url),'utf8');
   assert.equal(contents.includes(secret),false);assert.equal(contents.includes(['DEMO','KEY'].join('_')),false);
 }
});
