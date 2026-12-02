// Reproduce with Node >=18: node evaluate.mjs checkpoint.pt cases.jsonl > metrics.json
import {readFileSync} from 'node:fs';
function run(bytes,data){
 const start=Date.now(),dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),weights=[];let end=bytes.length-22;while(dv.getUint32(end,true)!==0x06054b50)end--;let p=dv.getUint32(end+16,true);
 for(let i=0;i<dv.getUint16(end+10,true);i++){const n=dv.getUint16(p+28,true),e=dv.getUint16(p+30,true),c=dv.getUint16(p+32,true),o=dv.getUint32(p+42,true),name=String.fromCharCode(...bytes.slice(p+46,p+46+n));const pos=o+30+dv.getUint16(o+26,true)+dv.getUint16(o+28,true),size=dv.getUint32(p+24,true);if(/\/data\/[0-6]$/.test(name)){if(dv.getUint16(p+10,true)!==0)throw Error("compressed");weights[+name.slice(-1)]=Float32Array.from({length:size/4},(_,i)=>dv.getFloat32(pos+4*i,true))}p+=46+n+e+c}
 if(weights.map(w=>w.length).join(",")!=="384,2304,6912,144,144,48,1")throw Error("shape");
 const [emb,wi,wh,bi,bh,head,bias]=weights, H=48, f=Math.fround;
 const input=Array.from({length:24},(_,tok)=>Float32Array.from({length:144},(_,j)=>{let s=0;for(let k=0;k<16;k++)s+=wi[j*16+k]*emb[tok*16+k];return f(s+bi[j])}));
 let calls=0;
 function gru(h,tok){calls++;const v=new Float32Array(H), x=input[tok], a=new Float32Array(144);
 for(let j=0;j<144;j++){let s=0,off=j*H;for(let k=0;k<H;k++)s+=wh[off+k]*h[k];a[j]=f(s+bh[j])}
 for(let j=0;j<H;j++){const r=f(1/(1+Math.exp(-f(x[j]+a[j])))),z=f(1/(1+Math.exp(-f(x[j+48]+a[j+48])))),n=f(Math.tanh(f(x[j+96]+f(r*a[j+96]))));v[j]=f(n+f(z*f(h[j]-n)))}
 return v}
 function score(h){let s=0;for(let k=0;k<H;k++)s+=head[k]*h[k];return f(s+bias[0])}
 const nat=n=>"S".repeat(n)+"0",tok={"0":3,S:4,"+":5,x:6,y:7,z:8};
 function parse(s){let i=0;function read(){const c=s[i++];if(c==="S")return [c,read()];if(c==="+")return [c,read(),read()];if("0xyz".includes(c))return [c];throw Error("parse")}const t=read();if(i!==s.length)throw Error("extra");return t}
 function str(t){return t[0]+t.slice(1).map(str).join("")}
 function paths(t,path="",out=[]){out.push({path,node:t,rule:t[0]==="+"?(t[2][0]==="0"?9:t[2][0]==="S"?10:0):0});if(t[0]==="S")paths(t[1],path+"I",out);if(t[0]==="+"){paths(t[1],path+"L",out);paths(t[2],path+"R",out)}return out}
 function rewrite(t,rule,path){if(path){const i=path[0]==="R"?2:1;const u=t.slice();u[i]=rewrite(t[i],rule,path.slice(1));return u}if(t[0]!=="+"||!(rule===9&&t[2][0]==="0"||rule===10&&t[2][0]==="S"))throw Error("invalid");return rule===9?t[1]:["S",["+",t[1],t[2][1]]]}
 function numeral(t){let n=0;while(t[0]==="S"){n++;t=t[1]}return t[0]==="0"?n:null}
 const prefixes=new Map(), cache=new Map(),pt={I:14,L:12,R:13};
 function evaluate(t,alpha,zero=false){const term=str(t),key=alpha.join(",")+":"+Number(zero)+":"+term;let old=cache.get(key);if(old)return old;
 const [x,y]=alpha,pkey=alpha.join(",")+":"+Number(zero);let h=prefixes.get(pkey);
 if(!h){h=new Float32Array(H);const pre=[1,19,9,5,16,x,18,3,17,15,x,2,10,5,16,x,18,4,16,y,17,17,15,4,16,5,16,x,18,y,17,17,23,20];for(const z of pre)h=gru(h,zero?0:z);prefixes.set(pkey,h)}
 for(const z of term)h=gru(h,tok[z]);h=gru(h,21);
 const ps=paths(t), suffix=[new Map(),new Map()], result=[];
 for(let i=0;i<2;i++)suffix[i].set("",gru(h,9+i));
 for(const item of ps){for(let i=0;i<2;i++){const rule=9+i,p=item.path,m=suffix[i];let u;if(p==="")u=gru(m.get(""),11);else{u=gru(m.get(p.slice(0,-1)),pt[p.slice(-1)]);m.set(p,u)}result.push({rule,path:p,legal:rule===item.rule,logit:score(gru(u,22))})}}
 let best=result[0];for(const z of result)if(z.logit>best.logit)best=z;
 const gold=result.filter(z=>z.legal), max=(xs)=>xs.reduce((m,x)=>Math.max(m,x.logit),-Infinity), g=max(gold), bad=max(result.filter(z=>!z.legal));
 const v={best,gold,entries:result.length,margin:g-bad,rule_at_gold:gold.some(z=>z.logit>result.find(a=>a.path===z.path&&a.rule!==z.rule).logit),path_at_rule:gold.some(z=>z.logit>=max(result.filter(a=>a.rule===z.rule))),same_depth_margin:gold.length===1?g-max(result.filter(a=>!a.legal&&a.path.length===gold[0].path.length)):null};
 cache.set(key,v);return v}
 function rollout(term,alpha,expected,teacher=false){let t=parse(term),steps=0,correct=0,entries=0,first=null;const trace=[];while(steps<512){const ps=paths(t),leg=ps.filter(z=>z.rule);if(!leg.length)break;const q=evaluate(t,alpha);entries+=q.entries;if(q.best.legal)correct++;else if(first===null)first=steps;if(!teacher&&!q.best.legal)return {success:false,steps,attempts:steps+1,correct,first,entries,reason:"invalid",trace};const act=teacher?leg[0]:q.best;trace.push([act.rule,act.path]);t=rewrite(t,act.rule,act.path);steps++}
 let verify=parse(term);for(const [r,p] of trace)verify=rewrite(verify,r,p);const success=numeral(t)===expected&&numeral(verify)===expected;return {success,steps,attempts:steps,correct,first,entries,reason:success?"complete":"limit_or_not_numeral",trace}}
 // Calibration using exact R004 greedy protocol, original train and validation.
 const calibration={};for(const [name,lo,hi,alpha] of [["train",0,8,[6,7]],["validation",9,12,[7,8]],["test",13,20,[8,7]]]){let n=0,ok=0,steps=0,entries=0;for(let a=lo;a<=hi;a++)for(let b=lo;b<=hi;b++){const r=rollout("+"+nat(a)+nat(b),alpha,a+b);n++;ok+=Number(r.success);steps+=r.steps;entries+=r.entries}calibration[name]={n,ok,steps,entries}}
 const records=data.trim().split("\n").map(JSON.parse), rows=[];
 for(const r of records){const q=evaluate(parse(r.term),r.alpha);const row={id:r.id,panel:r.panel,cell:r.cell,mode:r.mode,pair:r.pair??null,term_seen:r.term_seen_in_R004_train,top1:Number(q.best.legal),rule_at_gold:Number(q.rule_at_gold),path_at_rule:Number(q.path_at_rule),margin:q.margin,chosen:[q.best.rule,q.best.path],gold:q.gold.map(a=>[a.rule,a.path]),same_depth_margin:Number.isFinite(q.same_depth_margin)?q.same_depth_margin:null,initial_candidates:q.entries};
 if(r.mode==="rollout"){const a=rollout(r.term,r.alpha,r.expected_sum);row.rollout=a;const tf=rollout(r.term,r.alpha,r.expected_sum,true);row.teacher={correct:tf.correct,attempts:tf.attempts,first:tf.first,entries:tf.entries,verified:tf.success};}
 rows.push(row)}
 function aggregate(rs){const g=rs.filter(r=>r.rollout),sum=(xs,fn)=>xs.reduce((s,r)=>s+fn(r),0);return {n:rs.length,top1:sum(rs,r=>r.top1),rule_at_gold:sum(rs,r=>r.rule_at_gold),path_at_rule:sum(rs,r=>r.path_at_rule),rollout_n:g.length,complete:sum(g,r=>Number(r.rollout.success)),teacher_correct:sum(g,r=>r.teacher.correct),teacher_attempts:sum(g,r=>r.teacher.attempts),verified_steps:sum(g,r=>r.rollout.steps),greedy_attempts:sum(g,r=>r.rollout.attempts),candidate_entries:sum(g,r=>r.rollout.entries)}}
 const panels={},cells={},pairs={};for(const r of rows){(panels[r.panel]??=[]).push(r);(cells[r.panel+"/"+r.cell]??=[]).push(r);if(r.pair)(pairs[r.panel+"/"+r.pair]??=[]).push(r)}
 const paired={};for(const [k,rs] of Object.entries(pairs)){const p=k.split("/")[0],v=paired[p]??={groups:0,all_top1_correct:0,all_complete:0,rollout_groups:0};v.groups++;v.all_top1_correct+=Number(rs.every(r=>r.top1));if(rs.every(r=>r.rollout)){v.rollout_groups++;v.all_complete+=Number(rs.every(r=>r.rollout.success))}}
 return {calibration,panels:Object.fromEntries(Object.entries(panels).map(([k,v])=>[k,aggregate(v)])),cells:Object.fromEntries(Object.entries(cells).map(([k,v])=>[k,aggregate(v)])),paired,rows,meta:{parameters:9937,optimizer_updates:0,arithmetic:"JS scalar dot products accumulated in Float64, Float32 rounding at intermediate gates and hidden states; not native PyTorch",gru_transitions:calls,unique_scored_states:cache.size,elapsed_ms:Date.now()-start}}
}
console.log(JSON.stringify(run(readFileSync(process.argv[2]),readFileSync(process.argv[3],'utf8')),null,2));
