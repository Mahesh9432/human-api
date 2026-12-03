export const LOCATIONS = [
 {id:'library',name:'Library',description:'Study seats & books',icon:'book'},
 {id:'canteen',name:'Canteen',description:'Crowd & waiting time',icon:'food'},
 {id:'parking',name:'Parking',description:'Spaces & availability',icon:'car'},
 {id:'lab',name:'Computer lab',description:'Computers & access',icon:'lab'},
 {id:'office',name:'College office',description:'Hours & queues',icon:'office'},
 {id:'bus',name:'Bus stop',description:'Campus transport',icon:'bus'}
];
export const TTL = 10*60*1000, PRESENCE = 30*60*1000;
export const clean=(v,n=400)=>typeof v==='string'?v.trim().slice(0,n):'';
export const validLocation=id=>LOCATIONS.some(l=>l.id===id);
export function infer(text){
 const x=text.toLowerCase(); const patterns={library:/library|reading room|ग्रंथालय|लायब्ररी/,canteen:/canteen|cafeteria|mess|कॅन्टीन|कैंटीन/,parking:/parking|पार्किंग/,lab:/lab|computer|प्रयोगशाळा/,office:/office|administration|कार्यालय/,bus:/\bbus\b|बस/};
 const matches=Object.keys(patterns).filter(k=>patterns[k].test(x));
 return matches.length===1?matches[0]:'';
}
export function blocked(text){return /\b(stalk|track (him|her|someone)|home address|phone number|password|private photo|where is (he|she)|where does .* live)\b/i.test(text);}
export function eligible(q,p,now=Date.now()){return q.expiresAt>now&&q.authorId!==p.id&&p.location===q.location&&p.checkinUntil>now&&!q.responses.some(r=>r.uid===p.id)&&q.responses.length<8;}
export function status(q,now=Date.now()){
 const responses=q.responses||[]; if(!responses.length)return q.expiresAt<=now?'Expired · unanswered':'Awaiting response';
 const vals=responses.map(r=>r.text.trim().toLowerCase().replace(/[.!?]+$/,''));
 const unique=new Set(vals);
 if(unique.size===1&&vals.length>=2)return 'Community-confirmed';
 if(vals.length===1)return 'Single observation';
 return 'Multiple observations · not confirmed';
}
export function fallback(q){const r=q.responses;if(!r.length)return '';return r.length===1?r[0].text:r.every(x=>x.text.trim().toLowerCase()===r[0].text.trim().toLowerCase())?r[0].text:'Community observations: '+r.map(x=>x.text).join(' · ');}
export function publicQuestion(q){return {...q,responses:q.responses.map(({uid,...r})=>({...r,uid}))};}
