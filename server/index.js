import express from 'express';import path from 'node:path';import crypto from 'node:crypto';import {promisify} from 'node:util';
import {LOCATIONS,TTL,PRESENCE,clean,validLocation,eligible,blocked,fallback,status} from './core.js';
import {firebaseEnabled,firebaseConfig,verify,get,put,change,questions,remove} from './store.js';
import {aiEnabled,classify,summarize} from './ai.js';
const app=express();const port=Number(process.env.PORT||3000);
const campus=process.env.CAMPUS_NAME||'College Campus';
if(process.env.RENDER)app.set('trust proxy',1);
app.disable('x-powered-by');app.use(express.json({limit:'160kb'}));app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');next();});
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const route=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const limits=new Map();
function limit(key,max,ms){const now=Date.now();let v=limits.get(key);if(!v||now>v.until)v={count:0,until:now+ms};v.count++;limits.set(key,v);if(v.count>max)throw fail('Too many requests. Try again shortly.',429);}
function bearer(req){return (req.headers.authorization||'').replace(/^Bearer /,'');}
const scrypt=promisify(crypto.scrypt);
const emailOf=v=>typeof v==='string'?v.trim().toLowerCase().slice(0,254):'';
async function issue(profile){const token=crypto.randomBytes(32).toString('hex');await put('sessions',hash(token),{id:profile.id,expires:Date.now()+7*86400000});return {profile,token};}
async function identity(req){const token=bearer(req);if(!token)throw fail('Sign in first.',401);if(firebaseEnabled){try{const a=await verify(token);if(!['google.com','password'].includes(a.firebase?.sign_in_provider))throw Error();return {id:a.uid,name:clean(a.name||'Member',60)};}catch{throw fail('Please sign in again.',401);}}if(!/^[a-f0-9]{64}$/.test(token))throw fail('Invalid session.',401);const session=await get('sessions',hash(token));if(!session||session.expires<=Date.now())throw fail('Session expired.',401);return {id:session.id};}
async function member(req){const i=await identity(req);const p=await get('profiles',i.id);if(p)return p;if(firebaseEnabled)return change('profiles',i.id,old=>old||{id:i.id,name:i.name,location:'',checkinUntil:0,createdAt:Date.now()});throw fail('Sign in again.',401);}
app.get('/api/config',(req,res)=>res.json({campus,locations:LOCATIONS,firebase:firebaseConfig,aiEnabled,mode:firebaseEnabled?'firebase':'shared'}));
app.get('/api/health',(req,res)=>res.json({ok:true}));
app.post('/api/register',route(async(req,res)=>{
 if(firebaseEnabled)throw fail('Use Firebase registration.',400);
 limit('auth:'+req.ip,12,60000);const email=emailOf(req.body.email),password=req.body.password,name=clean(req.body.name,60);
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||name.length<2||typeof password!=='string'||password.length<8||password.length>128)throw fail('Enter a name, valid email and password of 8–128 characters.');
 const salt=crypto.randomBytes(16).toString('hex');const digest=(await scrypt(password,salt,64)).toString('hex');const id=crypto.randomUUID();const profile={id,name,location:'',checkinUntil:0,createdAt:Date.now()};
 await change('accounts',hash(email),old=>{if(old)throw fail('An account with this email already exists.',409);return {id,salt,digest};});
 await put('profiles',id,profile);res.status(201).json(await issue(profile));
}));
app.post('/api/login',route(async(req,res)=>{
 if(firebaseEnabled)throw fail('Use Firebase sign-in.',400);
 limit('auth:'+req.ip,12,60000);const email=emailOf(req.body.email),password=req.body.password;
 if(typeof password!=='string'||password.length>128)throw fail('Invalid email or password.',401);
 const a=await get('accounts',hash(email));const digest=await scrypt(password,a?.salt||'00000000000000000000000000000000',64);
 if(!a||!crypto.timingSafeEqual(Buffer.from(a.digest,'hex'),digest))throw fail('Invalid email or password.',401);
 const profile=await get('profiles',a.id);if(!profile)throw fail('Account unavailable.',401);res.json(await issue(profile));
}));
app.post('/api/logout',route(async(req,res)=>{if(!firebaseEnabled&&/^[a-f0-9]{64}$/.test(bearer(req)))await remove('sessions',hash(bearer(req)));res.json({ok:true});}));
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
