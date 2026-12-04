import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {systems,compile} from "../../../../src/microproofgen-v2/core.mjs";
function generate(systems,compile,previous){
 const S=systems(),J=JSON.stringify,clone=x=>JSON.parse(J(x)),eq=(a,b)=>J(a)===J(b),ok=(b,m)=>{if(!b)throw Error(m)};
 const limits={maxNodes:768,maxDepth:96,maxLines:4096},rwLimits={maxNodes:48,maxDepth:16,maxLines:4096};
 const v=n=>["v",n],p=v("p"),q=v("q"),r=v("r"),x="?x",y="?y",z="?z",w="?w",I=(a,b)=>["imp",a,b],N=a=>I(a,["bot"]),M=(a,b)=>["mul",a,b],F=a=>["f",a],G=a=>["g",a],A=(a,b)=>["add",a,b],U=(a,b)=>["join",a,b],C=(a,b)=>["comp",a,b],V=a=>["conv",a],B=a=>["neg",a],one=["id"];
 let seed=20261204>>>0;function random(){seed=(seed+0x6D2B79F5)>>>0;let t=seed;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}
 const pick=a=>a[Math.floor(random()*a.length)],shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 const catalogs={},engines=new Map(),tasks=[],proofs={},proofKeys=new Set(),negKeys=new Set(),stats={attemptedProofs:0,duplicateProofs:0,oversizeProofs:0,semanticAssignments:0,negativeAxiomAssignments:0,certReplay:0,pairedInspections:0};
 function register(s){if(catalogs[s.id])ok(eq(catalogs[s.id],s),"system collision");else catalogs[s.id]=clone(s);return s.id}
 function eng(s,lim=limits){register(s);const k=s.id+J(lim);if(!engines.has(k))engines.set(k,compile(s,lim));return engines.get(k)}
 function alpha(ts){const names=new Map();const go=t=>t[0]==="v"?["v",names.has(t[1])?names.get(t[1]):(names.set(t[1],names.size),names.get(t[1]))]:[t[0],...t.slice(1).map(go)];return J(ts.map(go))}
 function sub(t,env){if(typeof t==="string")return clone(env[t]);if(t[0]==="v")return clone(env[t[1]]??t);return [t[0],...t.slice(1).map(a=>sub(a,env))]}
 function size(t){return 1+(t[0]==="v"?0:t.slice(1).reduce((s,x)=>s+size(x),0))}
 function depth(t){return t[0]==="v"||t.length===1?0:1+Math.max(...t.slice(1).map(depth))}
 function names(ts){const ns=new Set();function walk(t){if(t[0]==="v")ns.add(t[1]);else t.slice(1).forEach(walk)}ts.forEach(walk);return [...ns].sort()}
 function semH(t,e){return t[0]==="v"?e[t[1]]:t[0]==="bot"?false:!semH(t[1],e)||semH(t[2],e)}
 function semR(t,e){const op=t[0];if(op==="v")return e[t[1]];if(op==="id")return 9;const a=semR(t[1],e);if(op==="neg")return 15^a;if(op==="conv")return (a&1)|((a&2)<<1)|((a&4)>>1)|(a&8);const b=semR(t[2],e);if(op==="join")return a|b;let n=0;for(let i=0;i<2;i++)for(let j=0;j<2;j++)for(let k=0;k<2;k++)if((a&(1<<(2*i+j)))&&(b&(1<<(2*j+k))))n|=1<<(2*i+k);return n}
 function eachEnv(ns,base,fn){const env={};function loop(i){if(i===ns.length)return fn({...env})!==false;for(let n=0;n<base;n++){env[ns[i]]=n;if(!loop(i+1))return false}return true}return loop(0)}
 function add(family,type,group,observation,label,meta={}){const id=family+"-"+String(tasks.filter(t=>t.family===family).length+1).padStart(4,"0");tasks.push({id,family,type,group,observation,label,meta});return id}
 function prove(family,group,s,actions,source){
  stats.attemptedProofs++;const e=eng(s);let cert;
  try{cert=e.certificate(actions)}catch(err){if(err.message==="term limit"||err.message==="line limit"){stats.oversizeProofs++;return null}throw err}
  const j=e.verify(cert);stats.certReplay++;
  const ts=family==="H"?[j.formula]:[j.lhs,j.rhs],k=s.id+alpha(ts);
  if(proofKeys.has(k)){stats.duplicateProofs++;return null}proofKeys.add(k);
  if(family==="H")eachEnv(names(ts),2,env=>{stats.semanticAssignments++;ok(semH(j.formula,env),"Hilbert semantic mismatch")});
  if(family==="R"){
   const ns=names(ts);if(ns.length<=3)eachEnv(ns,16,env=>{stats.semanticAssignments++;ok(semR(j.lhs,env)===semR(j.rhs,env),"RA semantic mismatch")});
   else for(let i=0;i<128;i++){const env=Object.fromEntries(ns.map(n=>[n,Math.floor(random()*16)]));stats.semanticAssignments++;ok(semR(j.lhs,env)===semR(j.rhs,env),"RA semantic sample mismatch")}
  }
  const proofRef="W"+String(Object.keys(proofs).length+1).padStart(4,"0");proofs[proofRef]={system:s.id,certificate:cert};
  const rules=[...new Set(actions.map(a=>a.axiom??a.op))],meta={witnessLines:actions.length,witnessSteps:family==="H"?actions.length:actions.length-1,termNodes:Math.max(...ts.map(size)),termDepth:Math.max(...ts.map(depth)),maxWitnessNodes:Math.max(...cert.steps.flatMap(s=>s.judgement.formula?[size(s.judgement.formula)]:[size(s.judgement.lhs),size(s.judgement.rhs)])),ruleCount:rules.length,rules,source};
  const obs=family==="H"?{system:s.id,goal:j.formula}:{system:s.id,start:j.lhs,goal:j.rhs};
  return add(family,"derive",group,obs,{proofRef,provable:true},meta);
 }
 // Deterministic formula enumeration, plus ten distinct Hilbert template families.
 function hterm(d){if(!d||random()<.32)return pick([p,q,r,["bot"]]);return I(hterm(d-1),hterm(d-1))}
 const H=S.hilbert,ax=(axiom,subst)=>({op:"AX",axiom,subst}),mp=(p,q)=>({op:"MP",p,q});
 const Htemplates=previous.filter(t=>t.family==="H");
 ok(Htemplates.length===10,"missing H templates");
 for(const t of Htemplates){
  let n=0;for(let i=0;i<350&&n<12;i++){
   const env={p:hterm(2+(i%2)),q:hterm(2),r:hterm(2)};
   const as=t.certificate.steps.map(s=>{const a=clone(s.action);if(a.op==="AX")a.subst=Object.fromEntries(Object.entries(a.subst).map(([k,t])=>[k,sub(t,env)]));return a});
   if(prove("H",t.group,H,as,"E014-template:"+t.id))n++;
  }ok(n===12,"H coverage "+t.id+" "+n);
 }
 // Fresh Hilbert constructions: proof of T, followed by iterated AX1/MP lifting, and composition via MP.
 for(const mode of ["iterated_weakening","modus_ponens_chain"]){
  let n=0;for(let i=0;i<300&&n<20;i++){
   const a=hterm(2),b=hterm(2),c=hterm(2),t=I(a,I(b,a));let acts=[ax("AX1",{"?x":a,"?y":b})],goal=t;
   if(mode==="iterated_weakening"){for(let j=0;j<2+i%4;j++){const u=hterm(2),k=acts.length;acts.push(ax("AX1",{"?x":goal,"?y":u}),mp(k-1,k));goal=I(u,goal)}}
   else {const f=I(c,I(a,c)),k=acts.length;acts.push(ax("AX1",{"?x":c,"?y":a}),ax("AX1",{"?x":f,"?y":t}),mp(k,k+1),mp(0,k+2));goal=f}
   if(prove("H",mode,H,acts,"constructed"))n++;
  }ok(n===20,"H additional "+mode);
 }
 function negative(family,group,s,ts,model){
  const k=s.id+alpha(ts);if(negKeys.has(k)||proofKeys.has(k))return null;negKeys.add(k);register(s);
  return add(family,"countermodel",group,family==="H"?{system:s.id,goal:ts[0]}:{system:s.id,start:ts[0],goal:ts[1]},{provable:false,countermodel:model},{termNodes:Math.max(...ts.map(size)),termDepth:Math.max(...ts.map(depth))})
 }
 let hn=0;for(let i=0;i<3000&&hn<80;i++){const t=hterm(2+i%4);let env=null;eachEnv(names([t]),2,e=>{if(!semH(t,e)){env=e;return false}});if(env&&negative("H","non_tautology",H,[t],{assignment:env}))hn++}ok(hn===80,"H negative");
 // Equational systems: actual different laws, not one universal algebra.
 const law=(id,lhs,rhs)=>({id,lhs,rhs}),mk=(id,axioms,signature={mul:2})=>({id,kind:"equality",signature,axioms});
 const laws=[
 law("COMM",M(x,y),M(y,x)),law("ASSOC",M(M(x,y),z),M(x,M(y,z))),law("IDEM",M(x,x),x),
 law("LEFT",M(x,y),x),law("RIGHT",M(x,y),y),law("MEDIAL",M(M(x,y),M(z,w)),M(M(x,z),M(y,w))),
 law("LD",M(x,M(y,z)),M(M(x,y),M(x,z))),law("RD",M(M(x,y),z),M(M(x,z),M(y,z))),
 law("FLEX",M(M(x,y),x),M(x,M(y,x))),law("LALT",M(M(x,x),y),M(x,M(x,y))),
 law("RALT",M(M(x,y),y),M(x,M(y,y))),law("CYCLE",M(x,M(y,z)),M(y,M(z,x)))
 ];
 const eqWorlds=laws.map(a=>mk("eq-"+a.id,[a]));eqWorlds.push(mk("eq-semigroup",[laws[0],laws[1]]),mk("eq-semilattice",[laws[0],laws[1],laws[2]]),mk("eq-flex-alt",[laws[8],laws[9],laws[10]]),mk("eq-distributive",[laws[6],laws[7]]),mk("eq-involution",[law("INV",F(F(x)),x)],{f:1,g:1}),mk("eq-left-unit",[law("LU",M(["e"],x),x)],{mul:2,e:0}),mk("eq-right-unit",[law("RU",M(x,["e"]),x)],{mul:2,e:0}),mk("eq-two-operation",[law("LDIST",M(x,A(y,z)),A(M(x,y),M(x,z))),law("AASSOC",A(A(x,y),z),A(x,A(y,z)))],{mul:2,add:2}));
 function metaNames(a){return [...new Set(J(a).match(/\?[A-Za-z][A-Za-z0-9_]*/g)??[])]}
 function term(s,d){if(d<=0||random()<.4)return pick([p,q,r,...Object.keys(s.signature).filter(k=>s.signature[k]===0).map(k=>[k])]);const op=pick(Object.keys(s.signature));return [op,...Array.from({length:s.signature[op]},()=>term(s,d-1))]}
 function contextual(s,t,d){for(let i=0;i<d;i++){const ops=Object.keys(s.signature).filter(k=>s.signature[k]>0);if(!ops.length)break;const op=pick(ops),arity=s.signature[op],pos=Math.floor(random()*arity),args=Array.from({length:arity},(_,j)=>j===pos?t:term(s,1));t=[op,...args]}return t}
 function walks(family,s,count,group,attempts=1200){
  const e=eng(s,rwLimits);let n=0;
  for(let i=0;i<attempts&&n<count;i++){
   const a=pick(s.axioms),env=Object.fromEntries(metaNames(a).map(k=>[k,term(s,i%3)]));
   let t=sub(random()<.65?a.lhs:a.rhs,env);t=contextual(s,t,i%3);if(size(t)>36||depth(t)>12)continue;
   const start=t,actions=[{op:"REFL",term:start}],seen=new Set([J(t)]),want=1+i%6;
   for(let j=0;j<want;j++){
    const ms=e.moves(t).filter(m=>!seen.has(J(m.next))&&size(m.next)<=36);if(!ms.length)break;
    const choice=pick(ms),{next,...act}=choice;actions.push({op:"REWRITE",p:actions.length-1,...act});t=next;seen.add(J(t))
   }
   if(actions.length<2||eq(start,t))continue;
   if(prove(family,group,s,actions,"bounded-rewrite-walk"))n++;
  }ok(n===count,"walk coverage "+s.id+" "+n);
 }
 for(const s of eqWorlds)walks("E",s,10,s.id);
 // All pairwise nonimplications on two-element magmas are certified by an actual model.
 function mag(t,e,tab){return t[0]==="v"?e[t[1]]:tab[2*mag(t[1],e,tab)+mag(t[2],e,tab)]}
 function lawTerms(a){const env=Object.fromEntries(metaNames(a).map(k=>[k,v(k.slice(1))]));return [sub(a.lhs,env),sub(a.rhs,env)]}
 const lawModels=new Map();
 for(const a of laws){const ts=lawTerms(a),good=[];for(let k=0;k<16;k++){const tab=Array.from({length:4},(_,i)=>(k>>i)&1);let pass=true;eachEnv(names(ts),2,e=>{stats.negativeAxiomAssignments++;if(mag(ts[0],e,tab)!==mag(ts[1],e,tab)){pass=false;return false}});if(pass)good.push(tab)}lawModels.set(a.id,good)}
 for(const a of laws)for(const b of laws){if(a.id===b.id)continue;const ts=lawTerms(b);let model=null;
  for(const table of lawModels.get(a.id)){let env=null;eachEnv(names(ts),2,e=>{if(mag(ts[0],e,table)!==mag(ts[1],e,table)){env=e;return false}});if(env){model={baseSize:2,table,assignment:env,targetLaw:b.id};break}}
  if(model)negative("E","axiom_nonimplication",eqWorlds.find(s=>s.id==="eq-"+a.id),ts,model)
 }
 // Relation algebra: ten actual primitive families, multi-rule/context walks and derived identities from R04-R07.
 const RA=S.relation;
 for(const a of RA.axioms){let n=0;for(let i=0;i<300&&n<10;i++){
  const env=Object.fromEntries(metaNames(a).map(k=>[k,term(RA,i%3)])),lhs=sub(a.lhs,env),rhs=sub(a.rhs,env);
  if(eq(lhs,rhs)||Math.max(size(lhs),size(rhs))>48)continue;
  const acts=[{op:"REFL",term:lhs},{op:"REWRITE",p:0,axiom:a.id,direction:"forward",path:[],subst:env}];
  if(prove("R","primitive-"+a.id,RA,acts,"schema-instance"))n++;
 }ok(n===10,"RA primitive "+a.id)}
 walks("R",RA,60,"multi_rule_context_walk",1800);
 for(const t of previous.filter(t=>t.family==="R"&&["R04","R05","R06","R07"].includes(t.id))){
  let n=0;for(let i=0;i<300&&n<10;i++){
   const env={p:term(RA,2),q:term(RA,2),r:term(RA,2)};
   const acts=t.certificate.steps.map(s=>{const a=clone(s.action);if(a.op==="REFL")a.term=sub(a.term,env);else if(a.op==="REWRITE")a.subst=Object.fromEntries(Object.entries(a.subst).map(([k,t])=>[k,sub(t,env)]));return a});
   if(prove("R","derived-"+t.group,RA,acts,"E014-template:"+t.id))n++;
  }ok(n===10,"RA derived "+t.id)
 }
 let rn=0;for(let i=0;i<2500&&rn<80;i++){
  const a=term(RA,2+i%3),b=term(RA,2+i%3);if(eq(a,b)||size(a)+size(b)<4)continue;const ns=names([a,b]);let env=null;
  for(let k=0;k<100;k++){const e=Object.fromEntries(ns.map(n=>[n,Math.floor(random()*16)]));if(semR(a,e)!==semR(b,e)){env=e;break}}
  if(env&&negative("R","finite_relation_countermodel",RA,[a,b],{baseSize:2,relationMasks:env}))rn++;
 }ok(rn===80,"R negatives");
 // Add selection/repair tasks from verified proofs. Explicitly hide witnesses from observations;
 // prefixRef + prefixLength denotes public proof prefix, not future lines.
 function candidateKey(a){return J(a)}
 for(const family of ["H","E","R"]){
  const base=shuffle(tasks.filter(t=>t.family===family&&t.type==="derive"&&proofs[t.label.proofRef].certificate.steps.length>=2));
  for(const task of base.slice(0,60)){
   const {proofRef}=task.label,{certificate:c}=proofs[proofRef],s=c.system,e=eng(s),idx=family==="H"?Math.max(1,c.steps.findIndex(a=>a.action.op==="MP")):1;
   const prefix=c.steps.slice(0,idx).map(x=>x.judgement),target=c.steps[idx].judgement,correct=c.steps[idx].action,candidates=[correct];
   if(family==="H"){
    for(let j=0;j<12;j++)candidates.push(mp(Math.floor(random()*idx),Math.floor(random()*idx)));
    candidates.push(mp(idx,0),ax("AX1",{"?x":p,"?y":q}),ax("AX1",{"?x":p}));
   }else{
    const t=prefix[correct.p].rhs;for(const {next,...a} of shuffle(e.moves(t)).slice(0,8))candidates.push({op:"REWRITE",p:correct.p,...a});
    candidates.push({...correct,path:[99]}, {...correct,axiom:"NOT_PRESENT"},{...correct,subst:{}});
   }
   const cs=shuffle([...new Map(candidates.map(a=>[candidateKey(a),a])).values()]);
   const legal=[],matches=[];for(let j=0;j<cs.length;j++){try{const jg=e.derive(prefix,cs[j]);legal.push(j);if(eq(jg,target))matches.push(j)}catch(err){if(!(err instanceof Error))throw err}}
   ok(matches.length&&legal.length<cs.length,"bad action selection");
   add(family,"complete_step",task.group,{system:s.id,prefixRef:proofRef,prefixLength:idx,target,candidates:cs},{legalIndices:legal,targetIndices:matches},{sourceTask:task.id,candidateCount:cs.length});
   // Two certificate-check tasks per selected proof, one valid and one with a corrupted claimed conclusion.
   // Ref plus edit describes actual certificate; verifier replay used for the label.
   const bad=clone(c);const last=bad.steps.at(-1);if(family==="H")last.judgement.formula=I(last.judgement.formula,last.judgement.formula);else last.judgement.rhs=family==="R"?V(last.judgement.rhs):[...last.judgement.rhs,"invalid"];
   let rejected=false;try{e.verify(bad)}catch{rejected=true}ok(rejected,"tampered cert accepted");e.verify(c);stats.certReplay+=2;
   add(family,"verify_certificate",task.group,{system:s.id,certificateRef:proofRef,edit:null},{valid:true},{sourceTask:task.id});
   add(family,"verify_certificate",task.group,{system:s.id,certificateRef:proofRef,edit:{line:c.steps.length-1,judgement:last.judgement}},{valid:false,firstInvalidLine:c.steps.length-1},{sourceTask:task.id});
  }
 }
 // Axiom-schema matching: independent structural matcher, repeated meta-variable consistency.
 function match(pattern,t,env){if(typeof pattern==="string"){if(Object.hasOwn(env,pattern))return eq(env[pattern],t);env[pattern]=t;return true}if(pattern[0]==="v")return eq(pattern,t);return pattern[0]===t[0]&&pattern.length===t.length&&pattern.slice(1).every((a,i)=>match(a,t[i+1],env))}
 for(const [family,worlds] of [["H",[H]],["E",eqWorlds],["R",[RA]]]){
  const used=new Set();let n=0;
  for(let i=0;i<3000&&n<90;i++){
   const s=pick(worlds),a=pick(s.axioms),pattern=family==="H"?a.formula:pick([a.lhs,a.rhs]),env=Object.fromEntries(metaNames(pattern).map(k=>[k,family==="H"?hterm(2):term(s,2)]));
   const candidate=i%2===0?sub(pattern,env):(family==="H"?hterm(3):term(s,3));
   const key=s.id+"|"+J(pattern)+"|"+alpha([candidate]);if(used.has(key))continue;used.add(key);
   const bindings={};const yes=match(pattern,candidate,bindings);
   // Bound schema instances are independently replayed if all axiom variables are bound.
   if(yes&&metaNames(a).every(n=>Object.hasOwn(bindings,n))){eng(s).certificate([ax(a.id,bindings)]);stats.certReplay++}
   add(family,"schema_match","local_structure",{system:s.id,axiom:a.id,pattern,term:candidate},{matches:yes,...(yes?{bindings}: {})},{termNodes:size(candidate)});n++;
  }ok(n===90,"schema coverage "+family);
 }
 // Matched goal/axiom switches. Exact bounded BFS first-action sets.
 function exact(s,start,goal,max=15000){
  const e=eng(s,rwLimits),sk=J(start),gk=J(goal),map=new Map([[sk,{t:start,d:0,f:new Set(),path:[]}]]),Q=[sk];let D=Infinity,processed=0;
  for(let i=0;i<Q.length;i++){const node=map.get(Q[i]);if(node.d>=D||node.d>=8)break;for(const {next,...a} of e.moves(node.t)){if(++processed>max)return null;const k=J(next),first=node.d===0?new Set([J(a)]):node.f;if(!map.has(k)){map.set(k,{t:next,d:node.d+1,f:new Set(first),path:[...node.path,a]});Q.push(k)}else if(map.get(k).d===node.d+1)for(const f of first)map.get(k).f.add(f);if(k===gk)D=map.get(k).d}}
  stats.pairedInspections+=processed;if(!Number.isFinite(D))return null;const a=map.get(gk),certificate=e.certificate([{op:"REFL",term:start},...a.path.map((m,i)=>({op:"REWRITE",p:i,...m}))]);ok(eq(e.verify(certificate),{lhs:start,rhs:goal}),"pair proof");stats.certReplay++;
  return {distance:D,first:[...a.f].map(JSON.parse),processed}
 }
 function pair(family,kind,a,b,group){register(a.system);register(b.system);const A=exact(a.system,a.start,a.goal),B=exact(b.system,b.start,b.goal);if(!A||!B||A.distance!==B.distance||A.first.some(x=>B.first.some(y=>eq(x,y))))return false;
  ok(eq(a.start,b.start),"pair starts");if(kind==="axiom_switch")ok(eq(a.goal,b.goal)&&eq(eng(a.system,rwLimits).moves(a.start),eng(b.system,rwLimits).moves(b.start)),"switch observations");
  add(family,kind,group,{a:{system:a.system.id,start:a.start,goal:a.goal},b:{system:b.system.id,start:b.start,goal:b.goal}},{a:A,b:B},{distance:A.distance});return true
 }
 for(let i=0;i<24;i++){
  const d=2+i%5,ns=shuffle(Array.from({length:2*d+3},(_,j)=>"c"+j)),[start,l,r,goal,dead]=ns.slice(0,5),ls=ns.slice(5,5+d-2),rs=ns.slice(5+d-2,5+2*(d-2)),extra=ns.at(-1);
  const sig=Object.fromEntries(ns.map(n=>[n,0])),t=n=>[n],edge=(id,a,b)=>law(id,t(a),t(b)),chain=(prefix,arr)=>arr.slice(1).map((n,j)=>edge(prefix+j,arr[j],n));
  const shared=[edge("L",start,l),edge("R",start,r)],LA=[...shared,...chain("X",[l,...ls,goal]),...chain("Y",[r,...rs,dead])],LB=[...shared,...chain("X",[l,...ls,dead]),...chain("Y",[r,...rs,goal])];
  const A=mk("pair-"+i+"-A",LA,sig),B=mk("pair-"+i+"-B",LB,sig);
  ok(pair("E","axiom_switch",{system:A,start:t(start),goal:t(goal)},{system:B,start:t(start),goal:t(goal)},"graph_depth_"+d),"eq axiom pair");
  ok(pair("E","goal_switch",{system:A,start:t(start),goal:t(goal)},{system:A,start:t(start),goal:t(dead)},"graph_depth_"+d),"eq goal pair");
 }
 const usedRA=new Set();let np=0;
 for(let i=0;i<600&&np<30;i++){
  const a=term(RA,1+i%2),b=term(RA,1+(i+1)%2);const start=U(V(V(a)),C(b,one)),g1=U(a,C(b,one)),g2=U(V(V(a)),b);
  const k=alpha([start,g1,g2]);if(usedRA.has(k)||size(start)>24)continue;usedRA.add(k);
  if(pair("R","goal_switch",{system:RA,start,goal:g1},{system:RA,start,goal:g2},"independent_contexts"))np++;
 }ok(np===30,"RA pairs");
 // For Hilbert, same verified ledger, two different one-step target conclusions.
 let hp=0;
 for(const task of shuffle(tasks.filter(t=>t.family==="H"&&t.type==="derive"))){
  if(hp===24)break;const ref=task.label.proofRef,c=proofs[ref].certificate,e=eng(H),n=Math.min(c.steps.length,12),prefix=c.steps.slice(0,n).map(s=>s.judgement),options=[];
  for(let p=0;p<n;p++)for(let q=0;q<n;q++){const a=mp(p,q);try{const j=e.derive(prefix,a);options.push({action:a,judgement:j})}catch{}}
  const f=c.steps[0].judgement.formula,extra=[ax("AX1",{"?x":f,"?y":p}),ax("AX1",{"?x":f,"?y":q}),ax("AX1",{"?x":p,"?y":f})];
  for(const a of extra)try{options.push({action:a,judgement:e.derive(prefix,a)})}catch{}
  const gs=[...new Map(options.map(o=>[J(o.judgement),o.judgement])).values()];if(gs.length<2)continue;
  const A=gs[0],B=gs[1],cs=shuffle([...options.map(o=>o.action),mp(n,0)]),la=[],lb=[];
  for(let i=0;i<cs.length;i++)try{const j=e.derive(prefix,cs[i]);if(eq(j,A))la.push(i);if(eq(j,B))lb.push(i)}catch{}
  ok(la.length&&lb.length&&!la.some(i=>lb.includes(i)),"H pair");add("H","goal_switch","same_proof_ledger",{system:H.id,prefixRef:ref,prefixLength:n,candidates:cs,goalA:A,goalB:B},{a:la,b:lb},{distance:1,sourceTask:task.id});hp++;
 }ok(hp===24,"H pair count");
 const counts={},groups={};for(const t of tasks){counts[t.family]??={};counts[t.family][t.type]=(counts[t.family][t.type]??0)+1;const g=t.family+"/"+t.group;groups[g]=(groups[g]??0)+1}
 const labels={};for(const t of tasks.filter(t=>t.type==="schema_match")){labels[t.family]??={yes:0,no:0};labels[t.family][t.label.matches?"yes":"no"]++}
 const baseline={};for(const t of tasks.filter(t=>t.type==="complete_step")){const a=baseline[t.family]??={n:0,fixed:0,firstLegal:0};a.n++;a.fixed+=Number(t.label.targetIndices.includes(0));a.firstLegal+=Number(t.label.targetIndices.includes(t.label.legalIndices[0]))}
 for(const family of ["H","E","R"]){const pr=tasks.filter(t=>t.family===family&&t.type==="derive");const bins={};for(const t of pr){const n=t.meta.witnessSteps,k=n<=1?"0-1":n<=3?"2-3":n<=7?"4-7":n<=15?"8-15":"16+";bins[k]=(bins[k]??0)+1}baseline[family].proofLengthBins=bins}
 return {config:{version:"B006-v0.1",status:"public_calibration",seed:20261204,limits,rwLimits,source:"E014 proof templates; deterministic generated tasks; no external corpus imported"},catalogs,tasks,proofs,summary:{total:tasks.length,proofs:Object.keys(proofs).length,systems:Object.keys(catalogs).length,counts,groups,matchBalance:labels,baseline,stats}};
}
export {generate};
const previous=["H","R"].flatMap(f=>readFileSync(new URL("../E014-formal-difficulty-pilot/cases-"+f+".jsonl",import.meta.url),"utf8").trim().split("\n").map(JSON.parse)).filter(x=>x.certificate);
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(generate(systems,compile,previous)));
