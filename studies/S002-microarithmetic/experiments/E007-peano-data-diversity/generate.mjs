import {readFileSync,writeFileSync} from 'node:fs';
import {library} from '../E006-microproofgen/src/core.mjs';
function build(lib,spec,d003,cfg){
 const t0=Date.now(),sys=lib.compile(spec),rng=lib.random(cfg.seed),K=lib.key;
 const nat=n=>n?["S",nat(n-1)]:["Z"],pick=xs=>xs[Math.floor(rng()*xs.length)],rand=(a,b)=>a+Math.floor(rng()*(b-a+1));
 const families=["ROOT","INNER","LEFT","RIGHT","BOTH"],rules=["ADD_ZERO","ADD_SUCC"],cells=families.flatMap(f=>rules.map(r=>f+"/"+r));
 const counts={inverse_candidates:0,certificates_checked:0,attempts:0,stalled:0,rollout_rejects:0,local_rejects:0};
 const assert=(b,m)=>{if(!b)throw Error(m)};
 const val=t=>t[0]==="Z"?0:t[0]==="S"?1+val(t[1]):val(t[1])+val(t[2]);
 function prefix(s){let i=0;function p(){const c=s[i++];if(c==="0")return ["Z"];if(c==="S")return ["S",p()];if(c==="+")return ["A",p(),p()];throw Error("not ground")}const t=p();assert(i===s.length,"trailing");return t}
 function fam(t,p){let L=false,R=false;for(const i of p){if(t[0]==="A"){if(i===0)L=true;else R=true}t=t[i+1]}return !p.length?"ROOT":L&&R?"BOTH":L?"LEFT":R?"RIGHT":"INNER"}
 function stateClosure(start,cap){const seen=new Set(),pending=[start];let edges=0;while(pending.length){const t=pending.pop(),k=K(t);if(seen.has(k))continue;seen.add(k);if(seen.size>cap)throw Error("closure cap");const acts=sys.legal(t);if(!acts.length){assert(K(t)===K(nat(val(start))),"terminal");continue}for(const a of acts){pending.push(sys.apply(t,a));edges++}}return {seen,edges}}
 const diagnostic=new Set();let diagnosticEdges=0,openSkipped=0;
 for(const r of d003){if(/[xyz]/.test(r.term)){openSkipped++;continue}const c=stateClosure(prefix(r.term),cfg.maxReachableStatesPerStart);diagnosticEdges+=c.edges;for(const k of c.seen){diagnostic.add(k);assert(diagnostic.size<=cfg.maxDiagnosticStates,"diagnostic cap")}}
 const isNonterminal=k=>k.includes('"A"'),diagInputs=new Set([...diagnostic].filter(isNonterminal)),held={validation:new Set(),test:new Set()},heldStarts=new Set(),rollout=[],local=[],localUsed=new Set();
 assert(Math.max(...Object.values(cfg.rolloutGoals).flat(),...cfg.trainGoals)+1<=cfg.maxDepth,"normal goal exceeds expansion depth budget");
 function sample(goal,steps){if(++counts.attempts>cfg.maxGenerationAttempts)throw Error("generation attempt cap: "+JSON.stringify({counts,rollouts:rollout.length,local:local.length}));const g=lib.generate(sys,nat(goal),{steps,maxNodes:cfg.maxNodes,maxDepth:cfg.maxDepth},rng,counts);if(!g)counts.stalled++;return g}
 for(const split of ["validation","test"]){const goals=cfg.rolloutGoals[split];let n=0;while(n<cfg.rolloutPerSplit){const goal=goals[n%goals.length],g=sample(goal,rand(...cfg.rolloutSteps));if(!g)continue;const k=K(g.certificate.start);if(heldStarts.has(k)||diagInputs.has(k)||g.complexity.symbols.A<2){counts.rollout_rejects++;continue}let c;try{c=stateClosure(g.certificate.start,cfg.maxReachableStatesPerStart)}catch(e){if(String(e).includes("closure cap")){counts.rollout_rejects++;continue}throw e}
 const inputs=[...c.seen].filter(isNonterminal),other=split==="validation"?"test":"validation";if(inputs.some(k=>held[other].has(k))){counts.rollout_rejects++;continue}
 for(const k of inputs)held[split].add(k);heldStarts.add(k);rollout.push({id:"Q"+String(rollout.length+1).padStart(4,"0"),split,goal_value:goal,certificate:g.certificate,reachable_nonterminal_states:inputs.length,reachable_edges:c.edges});n++}}
 const heldAll=new Set([...held.validation,...held.test]);
 const alphaTrain=[[6,7],[7,6],[6,8],[8,6]],alphaEval=[[6,7],[7,6],[6,8],[8,6],[7,8],[8,7]];
 for(const [split,N] of [["train",cfg.trainGroups],["validation",cfg.localValidationGroups],["test",cfg.localTestGroups]]){
 const quota=Object.fromEntries(cells.map((c,i)=>[c,Math.floor(N/cells.length)+Number(i<N%cells.length)])),filled=Object.fromEntries(cells.map(c=>[c,0]));let n=0;
 while(n<N){const g=sample(rand(...cfg.trainGoals),rand(...cfg.trainReverseSteps));if(!g)continue;const pool=[];
 for(const l of g.labels){const k=K(l.term);if(localUsed.has(k)||heldAll.has(k)||diagInputs.has(k))continue;for(const a of l.legal_actions){const cell=fam(l.term,a.path)+"/"+a.rule;if(filled[cell]<quota[cell])pool.push({l,a,cell,k})}}
 if(!pool.length){counts.local_rejects++;continue}const min=Math.min(...pool.map(v=>filled[v.cell]/quota[v.cell])),v=pick(pool.filter(v=>filled[v.cell]/quota[v.cell]===min));
 const cs=sys.candidates(v.l.term),legal=new Set(v.l.legal_actions.map(K)),pos=cs.map((a,i)=>legal.has(K(a))?i:-1).filter(i=>i>=0),teacher=cs.findIndex(a=>K(a)===K(v.a));
 assert(pos.includes(teacher),"teacher missing");local.push({id:"L"+String(local.length+1).padStart(4,"0"),split,cell:v.cell,term:v.l.term,alpha:pick(split==="train"?alphaTrain:alphaEval),teacher_index:teacher,positive_indices:pos,candidate_count:cs.length});localUsed.add(v.k);filled[v.cell]++;n++}
 }
 function direct(t,p=[],out=[]){if(t[0]==="A"&&["Z","S"].includes(t[2][0]))out.push({rule:t[2][0]==="Z"?"ADD_ZERO":"ADD_SUCC",path:p,direction:"forward"});t.slice(1).forEach((c,i)=>direct(c,[...p,i],out));return out}
 function directStep(t,a){if(a.path.length){const i=a.path[0],u=t.slice();assert(i>=0&&i<t.length-1,"direct path");u[i+1]=directStep(u[i+1],{...a,path:a.path.slice(1)});return u}assert(t[0]==="A","direct add");if(a.rule==="ADD_ZERO"){assert(t[2][0]==="Z","direct zero");return t[1]}assert(a.rule==="ADD_SUCC"&&t[2][0]==="S","direct succ");return ["S",["A",t[1],t[2][1]]]}
 const perSplit={};for(const r of local){const cs=sys.candidates(r.term),expected=new Set(direct(r.term).map(K));assert(cs.length===r.candidate_count,"count");assert(K(cs.map((a,i)=>expected.has(K(a))?i:-1).filter(i=>i>=0))===K(r.positive_indices),"labels");assert(r.positive_indices.includes(r.teacher_index),"teacher");assert(r.cell===fam(r.term,cs[r.teacher_index].path)+"/"+cs[r.teacher_index].rule,"cell");const x=perSplit[r.split]??={groups:0,candidate_entries:0,positive_actions:0,multi_positive:0,cells:{},positive_cells:{}};x.groups++;x.candidate_entries+=cs.length;x.positive_actions+=r.positive_indices.length;x.multi_positive+=Number(r.positive_indices.length>1);x.cells[r.cell]=(x.cells[r.cell]||0)+1;for(const i of r.positive_indices){const a=cs[i],c=fam(r.term,a.path)+"/"+a.rule;x.positive_cells[c]=(x.positive_cells[c]||0)+1}}
 for(const r of rollout){let t=r.certificate.start;for(const s of r.certificate.steps){assert(K(t)===K(s.before),"before");t=directStep(t,s.action);assert(K(t)===K(s.after),"after");assert(val(t)===r.goal_value,"sum")}assert(K(t)===K(nat(r.goal_value)),"goal")}
 const overlap=(a,b)=>[...a].filter(k=>b.has(k)).length,localSets=Object.fromEntries(["train","validation","test"].map(s=>[s,new Set(local.filter(r=>r.split===s).map(r=>K(r.term)))]));
 const train=localSets.train,allLocal=new Set(local.map(r=>K(r.term)));
 const audit={train_vs_D003_reachable:overlap(train,diagInputs),all_local_vs_D003_reachable:overlap(allLocal,diagInputs),all_local_vs_holdout_reachable:overlap(allLocal,heldAll),local_cross_split:overlap(localSets.train,localSets.validation)+overlap(localSets.train,localSets.test)+overlap(localSets.validation,localSets.test),holdout_cross_split_reachable:overlap(held.validation,held.test),holdout_vs_D003_reachable:overlap(heldAll,diagInputs),D003_ground_reachable_nonterminal:diagInputs.size,D003_open_skipped:openSkipped,D003_edges_enumerated:diagnosticEdges,holdout_reachable_nonterminal:{validation:held.validation.size,test:held.test.size}};
 assert(audit.all_local_vs_D003_reachable===0&&audit.all_local_vs_holdout_reachable===0&&audit.local_cross_split===0&&audit.holdout_cross_split_reachable===0,"leak");
 assert(local.length===cfg.trainGroups+cfg.localValidationGroups+cfg.localTestGroups,"local size");assert(rollout.length===2*cfg.rolloutPerSplit,"rollout size");
 return {local,rollout,summary:{status:"pass",per_split:perSplit,rollouts:{validation:rollout.filter(r=>r.split==="validation").length,test:rollout.filter(r=>r.split==="test").length,certificate_steps:rollout.reduce((s,r)=>s+r.certificate.steps.length,0)},audit,counters:counts,elapsed_ms:Date.now()-t0}};
}
const spec=JSON.parse(readFileSync(new URL('../E006-microproofgen/src/peano.json',import.meta.url),'utf8'));
const cfg=JSON.parse(readFileSync(new URL('./config.json',import.meta.url),'utf8'));
const d003=readFileSync(process.argv[2],'utf8').trim().split('\n').map(JSON.parse);
const out=build(library(),spec,d003,cfg);
for(const [name,rs] of [['local.jsonl',out.local],['rollout.jsonl',out.rollout]]){const data=rs.map(x=>JSON.stringify(x)).join('\n')+'\n',p=process.argv[3]+'/'+name;if(process.argv[4]==='--check'){if(readFileSync(p,'utf8')!==data)throw Error('corpus mismatch '+name)}else writeFileSync(p,data,{flag:'wx'})}
console.log(JSON.stringify(out.summary,null,2));
