import fs from 'node:fs'; import path from 'node:path';
const file=path.resolve('.data/state.json');
let local={profiles:{},questions:{}};
try{local=JSON.parse(fs.readFileSync(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
const persist=()=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(local),{mode:0o600});fs.renameSync(file+'.tmp',file);};
let db=null,auth=null;
const config={apiKey:process.env.FIREBASE_WEB_API_KEY||'',authDomain:process.env.FIREBASE_AUTH_DOMAIN||'',projectId:process.env.FIREBASE_PROJECT_ID||'',appId:process.env.FIREBASE_APP_ID||''};
export const firebaseEnabled=Object.values(config).every(Boolean);
export const firebaseConfig=firebaseEnabled?config:null;
if(firebaseEnabled){
 const {initializeApp,cert,applicationDefault}=await import('firebase-admin/app');
 const {getFirestore}=await import('firebase-admin/firestore');
 const {getAuth}=await import('firebase-admin/auth');
 const credential=process.env.FIREBASE_SERVICE_ACCOUNT_JSON?cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)):applicationDefault();
 const app=initializeApp({credential,projectId:config.projectId});db=getFirestore(app);auth=getAuth(app);
}
export async function verify(token){return auth?auth.verifyIdToken(token,true):null;}
const collection=kind=>db.collection('human_api_v2_'+kind);
export async function get(kind,id){if(db){const d=await collection(kind).doc(id).get();return d.exists?d.data():null;}return local[kind][id]||null;}
export async function put(kind,id,value){if(db)await collection(kind).doc(id).set(value);else{local[kind][id]=value;persist();}return value;}
export async function change(kind,id,fn){if(db){const ref=collection(kind).doc(id);return db.runTransaction(async tx=>{const doc=await tx.get(ref);const value=fn(doc.exists?doc.data():null);tx.set(ref,value);return value;});}const value=fn(local[kind][id]||null);local[kind][id]=value;persist();return value;}
export async function questions(){if(db){const snap=await collection('questions').orderBy('createdAt','desc').limit(60).get();return snap.docs.map(d=>d.data());}return Object.values(local.questions).sort((a,b)=>b.createdAt-a.createdAt).slice(0,60);}
