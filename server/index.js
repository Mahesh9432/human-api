import express from 'express';import path from 'node:path';import crypto from 'node:crypto';
import {LOCATIONS,TTL,PRESENCE,clean,validLocation,eligible,blocked,fallback,status} from './core.js';
import {firebaseEnabled,firebaseConfig,verify,get,put,change,questions} from './store.js';
import {aiEnabled,classify,summarize} from './ai.js';
const app=express();const port=Number(process.env.PORT||3000);
const campus=process.env.CAMPUS_NAME||'College Campus',code=process.env.CAMPUS_CODE||'CAMPUS';
if(firebaseEnabled&&(!process.env.CAMPUS_CODE||code==='CAMPUS'))throw Error('Set a private CAMPUS_CODE for Firebase mode.');
app.disable('x-powered-by');app.use(express.json({limit:'160kb'}));app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');next();});
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const route=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const limits=new Map();
function limit(key,max,ms){const now=Date.now();let v=limits.get(key);if(!v||now>v.until)v={count:0,until:now+ms};v.count++;limits.set(key,v);if(v.count>max)throw fail('Too many requests. Try again shortly.',429);}
function bearer(req){return (req.headers.authorization||'').replace(/^Bearer /,'');}
async function identity(req){const token=bearer(req);if(!token)throw fail('Sign in first.',401);if(firebaseEnabled){try{const a=await verify(token);if(a.firebase?.sign_in_provider!=='google.com')throw Error();return {id:a.uid,name:clean(a.name||'Member',60)};}catch{throw fail('Please sign in again.',401);}}if(!/^[a-f0-9]{64}$/.test(token))throw fail('Invalid session.',401);const p=await get('profiles',hash(token));if(!p)throw fail('Session expired.',401);return {id:p.id,name:p.name};}
async function member(req){const i=await identity(req);const p=await get('profiles',i.id);if(!p)throw fail('Join the campus first.',403);return p;}
app.get('/api/config',(req,res)=>res.json({campus,locations:LOCATIONS,firebase:firebaseConfig,aiEnabled,mode:firebaseEnabled?'firebase':'local'}));
app.post('/api/join',route(async(req,res)=>{
 limit('join:'+req.ip,30,60000);if(req.body.code!==code)throw fail('Incorrect campus code.',403);
 let id,name,token;
 if(firebaseEnabled){const i=await identity(req);id=i.id;name=i.name;}else{name=clean(req.body.name,60);if(name.length<2)throw fail('Enter your name.');token=crypto.randomBytes(32).toString('hex');id=hash(token);}
 const p=await change('profiles',id,old=>old||{id,name,location:'',checkinUntil:0,createdAt:Date.now()});
 res.json({profile:p,...(token?{token}:{})});
}));
app.get('/api/state',route(async(req,res)=>{
 const p=await member(req);const now=Date.now();const items=(await questions()).map(q=>({...q,status:status(q,now),canRespond:eligible(q,p,now)}));
 res.json({profile:p,questions:items,now});
}));
app.post('/api/checkin',route(async(req,res)=>{
 const p=await member(req);const location=req.body.location;if(location!==''&&!validLocation(location))throw fail('Select a campus location.');
 res.json(await change('profiles',p.id,old=>({...old,location,checkinUntil:location?Date.now()+PRESENCE:0})));
}));
app.post('/api/classify',route(async(req,res)=>{
 const p=await member(req);limit('ai:'+p.id,12,60000);const text=clean(req.body.text,400);if(text.length<5)throw fail('Enter a question.');res.json(await classify(text));
}));
app.post('/api/questions',route(async(req,res)=>{
 const p=await member(req);limit('ask:'+p.id,6,60000);const text=clean(req.body.text,400);
 if(text.length<5||blocked(text))throw fail('Ask a safe question about a public campus facility.');
 const c=await classify(text);if(!c.safe)throw fail('Only public campus facility questions are allowed.');
 const location=req.body.location||c.location;if(!validLocation(location))throw fail('Select the relevant location.');
 const now=Date.now();const recent=(await questions()).find(q=>q.location===location&&q.text.toLowerCase()===text.toLowerCase()&&q.expiresAt>now);
 if(recent)return res.json({question:recent,reused:true});
 const q={id:crypto.randomUUID(),text,location,authorId:p.id,authorName:p.name,createdAt:now,expiresAt:now+TTL,options:c.options,responses:[],summary:'',summaryCount:0,ai:false,photoNote:''};
 await put('questions',q.id,q);res.status(201).json({question:q,reused:false});
}));
app.post('/api/questions/:id/respond',route(async(req,res)=>{
 const p=await member(req);limit('answer:'+p.id,12,60000);const text=clean(req.body.text,400);if(!text||blocked(text))throw fail('Enter a relevant observation.');
 const photo=req.body.photo||'';if(typeof photo!=='string'||photo.length>100000||(photo&&!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo)))throw fail('Photo must be a small JPEG.');
 const id=req.params.id;if(!/^[a-f0-9-]{36}$/.test(id))throw fail('Question not found.',404);
 const q=await change('questions',id,old=>{if(!old)throw fail('Question not found.',404);if(!eligible(old,p))throw fail('Check in at this location; questions must be open, and you can only answer once.',403);
 const next={...old,responses:[...old.responses,{uid:p.id,name:p.name,text,photo,createdAt:Date.now()}],ai:false,photoNote:''};next.summary=fallback(next);next.summaryCount=next.responses.length;return next;});
 const result=await summarize(q);
 const updated=await change('questions',id,old=>old.responses.length===q.responses.length?{...old,...result}:old);
 res.json(updated);
}));
app.use('/api',(req,res)=>res.status(404).json({error:'Unknown endpoint.'}));
app.use((err,req,res,next)=>{if(err.status>=500||!err.status)console.error(err.message);res.status(err.status||500).json({error:err.status?err.message:'Something went wrong. Try again.'});});
if(process.argv.includes('--production')){app.use(express.static(path.resolve('dist')));app.get('*',(req,res)=>res.sendFile(path.resolve('dist/index.html')));}else{const {createServer}=await import('vite');const vite=await createServer({server:{middlewareMode:true},appType:'spa'});app.use(vite.middlewares);}
app.listen(port,'0.0.0.0',()=>console.log('Human API: http://localhost:'+port+' | '+(firebaseEnabled?'Firebase':'local shared server')+' | Gemini '+(aiEnabled?'configured':'fallback')));
