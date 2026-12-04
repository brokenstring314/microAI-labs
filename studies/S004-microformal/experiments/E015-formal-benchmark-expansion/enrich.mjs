import {readFileSync} from "node:fs";
import {systems,compile} from "../../../../src/microproofgen-v2/core.mjs";
// Import generator without its CLI side effect via base module (see README).
function enrich(base,compile,previous){
 const J=JSON.stringify,copy=x=>JSON.parse(J(x)),eq=(a,b)=>J(a)===J(b),ok=(b,m)=>{if(!b)throw Error(m)};
 const limits=base.config.limits,systems=base.catalogs,proofs=base.proofs,tasks=base.tasks,engines=new Map(),counts={};
 function engine(id){if(!engines.has(id))engines.set(id,compile(systems[id],limits));return engines.get(id)}
 function add(family,type,group,observation,label,meta){const id=family+"-"+String(tasks.filter(t=>t.family===family).length+1).padStart(4,"0");tasks.push({id,family,type,group,observation,label,meta});counts[family+"/"+type]=(counts[family+"/"+type]??0)+1}
 const original=[...tasks];
 // Add forward calculation of a consequence from a verified ledger and a supplied valid action.
 for(const family of ["H","E","R"]){
  let n=0;
  for(const t of original.filter(t=>t.family===family&&t.type==="derive")){
   if(n===60)break;const ref=t.label.proofRef,c=proofs[ref].certificate,e=engine(t.observation.system),len=c.steps.length;
   const i=len<=1?0:(t.meta.ruleCount===1?len-1:Math.floor(len/2));
   const prefix=c.steps.slice(0,i).map(s=>s.judgement),step=c.steps[i],j=e.derive(prefix,step.action);
   ok(eq(j,step.judgement),"forward judgement");
   add(family,"forward_inference",t.group,{system:t.observation.system,prefixRef:ref,prefixLength:i,action:step.action},{judgement:j},{sourceTask:t.id,op:step.action.op});n++;
  }ok(n===60,"forward coverage")
 }
 // Well-formed hard negative: replace the action with another legal action, leave the
 // old conclusion unchanged. All prior lines replay; the claimed conclusion is false for this action.
 let hard=0;
 for(const t of original.filter(t=>t.type==="complete_step")){
  const o=t.observation,i=o.prefixLength,other=t.label.legalIndices.find(j=>!t.label.targetIndices.includes(j));if(other===undefined)continue;
  const c=copy(proofs[o.prefixRef].certificate),e=engine(o.system),replacement=o.candidates[other];
  const j=e.derive(c.steps.slice(0,i).map(s=>s.judgement),replacement);
  ok(!eq(j,c.steps[i].judgement),"not a hard negative");c.steps[i].action=copy(replacement);
  // Check only the prefix before the mutation, and reject the corrupted certificate.
  const prefix={...c,steps:c.steps.slice(0,i)};e.verify(prefix);let rejected=false;try{e.verify(c)}catch{rejected=true}ok(rejected,"hard negative accepted");
  add(t.family,"verify_certificate","well_formed_wrong_action",{system:o.system,certificateRef:o.prefixRef,edit:{line:i,action:replacement}},{valid:false,firstInvalidLine:i},{sourceTask:t.meta.sourceTask,sourceCompletion:t.id,alternativeActionLegal:true});hard++;
 }
 // Matched, algebraic validity counterfactual: delete an actual axiom and exhibit
 // a finite model of all retained axioms refuting the identical target.
 function names(ts){const s=new Set();function walk(t){if(t[0]==="v")s.add(t[1]);else t.slice(1).forEach(walk)}ts.forEach(walk);return [...s].sort()}
 function bind(t){return typeof t==="string"?["v",t.slice(1)]:t[0]==="v"?t:[t[0],...t.slice(1).map(bind)]}
 function evalT(t,env,tab){return t[0]==="v"?env[t[1]]:tab[2*evalT(t[1],env,tab)+evalT(t[2],env,tab)]}
 function all(ns,fn){const env={};function loop(i){if(i===ns.length)return fn({...env})!==false;for(let n=0;n<2;n++){env[ns[i]]=n;if(!loop(i+1))return false}return true}return loop(0)}
 const tables=Array.from({length:16},(_,k)=>Array.from({length:4},(_,j)=>(k>>j)&1));
 function models(axioms){return tables.filter(tab=>axioms.every(a=>{const ts=[bind(a.lhs),bind(a.rhs)];return all(names(ts),env=>evalT(ts[0],env,tab)===evalT(ts[1],env,tab))}))}
 let checked=0,assignments=0,withModel=0;
 for(const t of original.filter(t=>t.family==="E"&&t.type==="derive")){
  const s=systems[t.observation.system];if(!eq(s.signature,{mul:2}))continue;
  const ts=[t.observation.start,t.observation.goal];const ms=models(s.axioms);if(ms.length)withModel++;
  for(const tab of ms)all(names(ts),env=>{assignments++;ok(evalT(ts[0],env,tab)===evalT(ts[1],env,tab),"equational semantic proof");return true});checked++;
 }
 let switchCount=0;const max=60,seen=new Set(),worlds=new Set();
 // Round-robin by system to avoid consuming all examples from the first few law families.
 const by=new Map();for(const t of original.filter(t=>t.family==="E"&&t.type==="derive")){if(!by.has(t.observation.system))by.set(t.observation.system,[]);by.get(t.observation.system).push(t)}
 outer:for(let index=0;index<10;index++)for(const ts of by.values()){
  const t=ts[index];if(!t)continue;const o=t.observation,s=systems[o.system];if(!eq(s.signature,{mul:2}))continue;
  const terms=[o.start,o.goal];
  for(const ax of t.meta.rules.filter(r=>s.axioms.some(a=>a.id===r))){
   const remaining=s.axioms.filter(a=>a.id!==ax),worldId=s.id+"-without-"+ax;
   let model=null;for(const table of models(remaining)){let env=null;all(names(terms),a=>{if(evalT(terms[0],a,table)!==evalT(terms[1],a,table)){env=a;return false}});if(env){model={baseSize:2,table,assignment:env};break}}
   if(!model)continue;const k=J([o.system,worldId,terms]);if(seen.has(k))continue;seen.add(k);
   const reduced={...s,id:worldId,axioms:remaining};if(systems[worldId])ok(eq(systems[worldId],reduced),"ablation conflict");else systems[worldId]=reduced;engine(worldId);worlds.add(worldId);
   add("E","axiom_switch_validity","law_ablation",{a:{system:s.id,start:o.start,goal:o.goal},b:{system:worldId,start:o.start,goal:o.goal}},{a:{provable:true,proofRef:t.label.proofRef},b:{provable:false,countermodel:model}},{sourceTask:t.id,removedAxiom:ax});switchCount++;if(switchCount>=max)break outer;break;
  }
 }
 ok(switchCount>=30,"too few law ablation pairs");
 // Recompute counts, report alpha-overlap with historical positive tasks in H and RA.
 function alpha(ts){const m=new Map();function go(t){if(t[0]==="v"){if(!m.has(t[1]))m.set(t[1],m.size);return ["v",m.get(t[1])]}return [t[0],...t.slice(1).map(go)]}return J(ts.map(go))}
 const prior=new Set(previous.map(t=>t.system.id+"|"+alpha(t.family==="H"?[t.goal]:[t.start,t.goal])));
 const overlap={H:0,E:0,R:0},exactOverlap={H:0,E:0,R:0};
 const exactPrior=new Set(previous.map(t=>t.system.id+"|"+J(t.family==="H"?[t.goal]:[t.start,t.goal])));
 for(const t of original.filter(t=>t.type==="derive")){const o=t.observation,ts=t.family==="H"?[o.goal]:[o.start,o.goal];if(prior.has(o.system+"|"+alpha(ts)))overlap[t.family]++;if(exactPrior.has(o.system+"|"+J(ts)))exactOverlap[t.family]++}
 const byType={},byGroup={};for(const t of tasks){byType[t.family]??={};byType[t.family][t.type]=(byType[t.family][t.type]??0)+1;const k=t.family+"/"+t.group;byGroup[k]=(byGroup[k]??0)+1}
 base.summary={...base.summary,total:tasks.length,systems:Object.keys(systems).length,counts:byType,groups:byGroup,expansion:{added:counts,hardNegativeCount:hard,ablationPairCount:switchCount,ablationWorlds:worlds.size,equationalProofsSemanticallyChecked:checked,equationalProofsWithTwoElementModels:withModel,equationalSemanticAssignments:assignments,priorExactOverlap:exactOverlap,priorAlphaOverlapSameSystemId:overlap}};
 base.config.version="B006-v0.2";return base
}

function materialize(data,task){
 const J=JSON.stringify,copy=x=>JSON.parse(J(x)),o=copy(task.observation);
 function sys(id){const {id:_,...s}=data.catalogs[id];return copy(s)}
 function sub(o){
  if(typeof o.system==="string")o.system=sys(o.system);
  if(o.prefixRef){const cert=data.proofs[o.prefixRef].certificate;o.prefix=copy(cert.steps.slice(0,o.prefixLength));delete o.prefixRef;delete o.prefixLength}
  if(o.certificateRef){const c=copy(data.proofs[o.certificateRef].certificate);if(o.edit){const {line,judgement,action}=o.edit;if(judgement)c.steps[line].judgement=judgement;if(action)c.steps[line].action=action}o.certificate={version:c.version,steps:c.steps};delete o.certificateRef;delete o.edit}
  if(o.a&&o.b){sub(o.a);sub(o.b)}
  return o
 }
 return {type:task.type,observation:sub(o)}
}
export {enrich,materialize};
