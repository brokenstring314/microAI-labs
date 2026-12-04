import {systems,compile} from './core.mjs';
function explore(engine,start,options={}){
 const depth=options.depth??4,states=options.states??1000,inspections=options.inspections??100000;
 if(!Number.isSafeInteger(depth)||depth<0||depth>=engine.limits.maxLines||
 !Number.isSafeInteger(states)||states<1||!Number.isSafeInteger(inspections)||inspections<1)throw Error("bad budget");
 engine.check(start);if(engine.spec.kind!=="equality")throw Error("not equality");
 const key=JSON.stringify,sk=key(start),records=new Map([[sk,{term:start,distance:0,first:new Set(),parent:null,move:null}]]),queue=[sk];
 let inspected=0,expanded=0,truncated=false;
 outer:for(let i=0;i<queue.length;i++){
  const k=queue[i],rec=records.get(k);if(rec.distance===depth)continue;
  expanded++;
  for(const m of engine.moves(rec.term)){
   if(inspected===inspections){truncated=true;break outer}inspected++;
   const nk=key(m.next),d=rec.distance+1,{next,...action}=m,first=rec.distance===0?new Set([key(action)]):rec.first;
   if(!records.has(nk)){
    if(records.size===states){truncated=true;break outer}
    records.set(nk,{term:next,distance:d,first:new Set(first),parent:k,move:action});queue.push(nk);
   }else if(records.get(nk).distance===d)for(const a of first)records.get(nk).first.add(a);
  }
 }
 function witness(goal){
  engine.check(goal);const gk=key(goal),g=records.get(gk);
  if(!g)return {status:truncated?"truncated":"not_found_within_bounds"};
  const route=[];for(let k=gk;k!==sk;){const v=records.get(k);route.push(v.move);k=v.parent}route.reverse();
  const cert=engine.certificate([{op:"REFL",term:start},...route.map((a,i)=>({op:"REWRITE",p:i,...a}))]);engine.verify(cert);
  return {status:truncated?"witness_only_truncated":"shortest_within_bounds",distance:g.distance,first:truncated?null:[...g.first].map(JSON.parse),certificate:cert};
 }
 return {records,witness,stats:{visited:records.size,expanded,inspected,truncated,depth,states,inspections,termLimits:engine.limits}};
}

function goalPairs(engine,start,options={}){
 const maxPairs=options.maxPairs??100;
 if(!Number.isSafeInteger(maxPairs)||maxPairs<0)throw Error("bad pair cap");
 const graph=explore(engine,start,options),pairs=[];
 if(graph.stats.truncated)return {pairs,stats:graph.stats};
 const targets=[...graph.records.values()].filter(x=>x.distance>0);
 let comparisons=0;
 outer:for(let i=0;i<targets.length;i++)for(let j=i+1;j<targets.length;j++){
  if(pairs.length===maxPairs)break outer;comparisons++;
  const a=targets[i],b=targets[j];if(a.distance!==b.distance||[...a.first].some(x=>b.first.has(x)))continue;
  pairs.push({system:engine.spec,start,goalA:a.term,goalB:b.term,distance:a.distance,firstA:[...a.first].map(JSON.parse),firstB:[...b.first].map(JSON.parse),certificateA:graph.witness(a.term).certificate,certificateB:graph.witness(b.term).certificate});
 }
 return {pairs,stats:{...graph.stats,comparisons,pairCap:maxPairs,pairCapReached:pairs.length===maxPairs}};
}

function discoverHilbert(engine,pool,options={}){
 const rounds=options.rounds??2,attempts=options.attempts??5000;
 if(engine.spec.kind!=="hilbert"||!Number.isSafeInteger(rounds)||rounds<0||!Number.isSafeInteger(attempts)||attempts<1)throw Error("bad budget");
 pool.forEach(t=>engine.check(t));
 const lines=[],actions=[],seen=new Set(),key=JSON.stringify;let inspected=0,truncated=false;
 function add(a){
  if(inspected===attempts||lines.length===engine.limits.maxLines){truncated=true;return}
  inspected++;let j;
  try{j=engine.derive(lines,a)}catch(e){if(["term limit","MP mismatch"].includes(e.message))return;throw e}
  if(!seen.has(key(j))){seen.add(key(j));lines.push(j);actions.push(a)}
 }
 function names(t,out){if(typeof t==="string"){out.add(t);return}if(t[0]!=="v")for(const c of t.slice(1))names(c,out)}
 for(const a of engine.spec.axioms){
  const ns=new Set();names(a.formula,ns);const vs=[...ns].sort();
  function loop(i,env){if(truncated)return;if(i===vs.length){add({op:"AX",axiom:a.id,subst:JSON.parse(key(env))});return}for(const t of pool){env[vs[i]]=t;loop(i+1,env);if(truncated)break}}
  loop(0,{});
 }
 for(let round=0;round<rounds&&!truncated;round++){
  const n=lines.length;
  for(let p=0;p<n&&!truncated;p++)for(let q=0;q<n&&!truncated;q++)add({op:"MP",p,q});
  if(lines.length===n)break;
 }
 const certificate=engine.certificate(actions);engine.verify(certificate);
 return {certificate,stats:{unique:lines.length,axiom_instances:actions.filter(a=>a.op==="AX").length,mp_conclusions:actions.filter(a=>a.op==="MP").length,inspected,truncated,rounds,attempts}};
}

function searchSmoke(systems,compile,explore,goalPairs,discoverHilbert){
 const s=systems(),p=["v","p"],q=["v","q"],I=(a,b)=>["imp",a,b],C=(a,b)=>["comp",a,b],V=a=>["conv",a];
 const checks=[],assert=(b,m)=>{if(!b)throw Error(m)},test=(n,f)=>{f();checks.push(n)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const base={id:"toy",kind:"equality",signature:{a:0,b:0,c:0,d:0},axioms:[]}, law=(id,l,r)=>({id,lhs:[l],rhs:[r]}),a=["a"],b=["b"],c=["c"],d=["d"];
 const diamond=compile({...base,id:"diamond",axioms:[law("ab","a","b"),law("ac","a","c"),law("bd","b","d"),law("cd","c","d")]});
 let diamondResult,pairResult,hilbertResult,relationResult,cf;
 test("both shortest first actions in diamond",()=>{diamondResult=explore(diamond,a,{depth:2,states:10}).witness(d);assert(diamondResult.distance===2&&diamondResult.first.length===2,"diamond labels");assert(same(diamond.verify(diamondResult.certificate).rhs,d),"certificate")});
 test("depth and state caps never imply impossibility",()=>{assert(explore(diamond,a,{depth:1}).witness(d).status==="not_found_within_bounds","depth");const g=explore(diamond,a,{depth:3,states:2});assert(g.stats.truncated&&g.witness(b).first===null,"truncated labels");assert(explore(diamond,a,{inspections:1}).stats.truncated,"inspection cap")});
 test("paired goals have disjoint first actions",()=>{pairResult=goalPairs(diamond,a,{depth:2,states:10,maxPairs:10});assert(pairResult.pairs.length===1,"pair count");const x=pairResult.pairs[0];assert(x.distance===1&&x.firstA.length===1&&x.firstB.length===1&&!same(x.firstA,x.firstB),"pair labels");assert(same(diamond.verify(x.certificateA).rhs,x.goalA)&&same(diamond.verify(x.certificateB).rhs,x.goalB),"pair proof")});
 test("same goal, same initial actions, different axioms",()=>{
  const left=compile({...base,id:"left-world",axioms:[law("ab","a","b"),law("ac","a","c"),law("bd","b","d")]}),right=compile({...base,id:"right-world",axioms:[law("ab","a","b"),law("ac","a","c"),law("cd","c","d")]});
  const l=explore(left,a,{depth:3}).witness(d),r=explore(right,a,{depth:3}).witness(d);
  assert(same(left.moves(a),right.moves(a))&&l.distance===2&&r.distance===2&&l.first[0].axiom==="ab"&&r.first[0].axiom==="ac","counterfactual");cf={left:l,right:r};
 });
 test("Hilbert pool discovery replays",()=>{const h=compile(s.hilbert);hilbertResult=discoverHilbert(h,[p,q,I(p,p)],{rounds:2,attempts:5000});assert(hilbertResult.stats.mp_conclusions>0&&h.verify(hilbertResult.certificate),"no derivations")});
 test("relation algebra bounded reachable goal",()=>{const ra=compile(s.relation,{maxNodes:12,maxDepth:6});const x=V(C(p,q)),y=C(V(q),V(p));relationResult=explore(ra,x,{depth:1,states:1000}).witness(y);assert(relationResult.status==="shortest_within_bounds"&&relationResult.distance===1&&relationResult.first.some(a=>a.axiom==="RA9"),"relation goal");assert(same(ra.verify(relationResult.certificate).rhs,y),"relation proof")});
 return {summary:{tests:checks.length,checks,diamond_distance:diamondResult.distance,diamond_first_actions:diamondResult.first.length,paired_goals:pairResult.pairs.length,hilbert:hilbertResult.stats,relation_distance:relationResult.distance,trainable_parameters:0},examples:{diamond:diamondResult,paired:pairResult,counterfactual:cf,hilbert:hilbertResult,relation:relationResult}};
}
export {explore,goalPairs,discoverHilbert,searchSmoke};
