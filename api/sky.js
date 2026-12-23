import {getSky} from '../lib/sky.js';
export default async function handler(req,res){
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Method not allowed.'});}
  try{
    const url=new URL(req.url,'http://localhost');
    const result=await getSky(url.searchParams.get('city')??'trichy');
    return res.status(result.status).json(result.body);
  }catch{return res.status(500).json({error:'Dashboard temporarily unavailable.'});}
}
