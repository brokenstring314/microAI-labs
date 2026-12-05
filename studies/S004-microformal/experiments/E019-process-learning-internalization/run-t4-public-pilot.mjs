// A8.6 public T4 pilot. Goal-only observations; search never receives witnesses.
export function runT4Pilot(systems,compile,b005,chainPairs,{expansionBudget=4096,poolCap=18,maxNodes=512,maxFormulaDepth=64,maxProofLines=256}={}){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(x,m)=>{if(!x)throw Error(m)},I=(a,b)=>["imp",a,b],V=n=>["v",n],N=a=>I(a,["bot"]);
 const H=compile(systems().hilbert,{maxNodes,maxDepth:maxFormulaDepth,maxLines:maxProofLines}),system=H.spec;
 const full=compile(system,{maxNodes:4096,maxDepth:128,maxLines:4096});
 const nodes=t=>t[0]==="v"?1:1+t.slice(1).reduce((s,x)=>s+nodes(x),0);
 function walk(t,f){f(t);if(t[0]!=="v")t.slice(1).forEach(x=>walk(x,f))}
 function vars(t){const s=new Set();walk(t,x=>{if(x[0]==="v")s.add(x[1])});return [...s].sort()}
 const ax=(id,x,y,z)=>({op:"AX",axiom:id,subst:id==="AX2"?{"?x":x,"?y":y,"?z":z}:{"?x":x,"?y":y}}),mp=(p,q)=>({op:"MP",p,q});
 function validSymbols(t,allowed){H.check(t);return vars(t).every(v=>allowed.includes(v))}
 const budget={candidateExpansions:expansionBudget,kernelDeriveCalls:expansionBudget,proofLines:maxProofLines,formulaNodes:maxNodes,formulaDepth:maxFormulaDepth,poolCap};
 // Public task input does not contain witness, line counts, parents or family ID.
 const observation=goal=>({system,goal,allowedAtoms:vars(goal),budget});
 function score(o,submission){if(submission==null)return {status:"missing",solved:false,kernelCalls:0};
  if(!Array.isArray(submission)||!submission.length)return {status:"invalid",solved:false,kernelCalls:0};
  if(submission.length>o.budget.proofLines)return {status:"proof_line_budget_exceeded",solved:false,kernelCalls:0};
  let calls=0;const ledger=[];
  try{for(const a of submission){ok(a&&["AX","MP"].includes(a.op),"op");if(a.op==="AX"){ok(Object.keys(a).sort().join(",")==="axiom,op,subst","AX shape");for(const t of Object.values(a.subst))ok(validSymbols(t,o.allowedAtoms),"symbols")}else ok(Object.keys(a).sort().join(",")==="op,p,q","MP shape");calls++;const j=H.derive(ledger,a);ok(validSymbols(j.formula,o.allowedAtoms),"symbols");ledger.push(j)}
   if(!eq(ledger.at(-1).formula,o.goal))return {status:"wrong_goal",solved:false,kernelCalls:calls};
   // Independent certificate reconstruction and exact replay; all lines counted.
   calls+=submission.length;const c=H.certificate(submission);calls+=submission.length;ok(eq(H.verify(c),{formula:o.goal}),"replay");return {status:"solved",solved:true,kernelCalls:calls,proofLines:submission.length,certificate:c}
  }catch(e){return {status:"invalid",solved:false,kernelCalls:calls,error:String(e.message)}}
 }
 function makePool(o){const unique=new Map();walk(o.goal,t=>unique.set(J(t),t));unique.set(J(["bot"]),["bot"]);
  // Include the goal and all possible subterms by deterministic small-first truncation.
  const ordered=[...unique.values()].sort((a,b)=>nodes(a)-nodes(b)||J(a).localeCompare(J(b))),pool=[o.goal],seen=new Set([J(o.goal)]);
  const add=t=>{if(pool.length<poolCap&&!seen.has(J(t))){seen.add(J(t));pool.push(t)}};
  for(const t of ordered)add(t);const base=pool.slice().sort((a,b)=>nodes(a)-nodes(b)||J(a).localeCompare(J(b)));
  for(const a of base)for(const b of base)add(I(a,b));return pool
 }
 function predicted(a){const x=a.subst["?x"],y=a.subst["?y"],z=a.subst["?z"];return a.axiom==="AX1"?I(x,I(y,x)):a.axiom==="AX2"?I(I(x,I(y,z)),I(I(x,y),I(x,z))):I(I(N(x),N(y)),I(y,x))}
 function search(o,mode){
  const pool=makePool(o),target=J(o.goal),sub=new Set();walk(o.goal,t=>sub.add(J(t)));
  // Both arms enumerate the identical finite AX universe before selection; this
  // is external symbolic proposal work and is explicitly counted, not neural.
  function priority(t){let r=t,hops=0;while(true){if(J(r)===target)return hops===0?0:1+hops;if(r[0]!=="imp")break;r=r[2];hops++}return sub.has(J(t))?20:sub.has(J(r))?30+Math.min(hops,9):100+Math.min(100,nodes(t))}
  const axioms=[],families=[[],[],[]];for(const x of pool)for(const y of pool){families[0].push(ax("AX1",x,y));families[2].push(ax("AX3",x,y));for(const z of pool)families[1].push(ax("AX2",x,y,z))}
  for(let i=0;i<families[1].length;i++)for(const f of families)if(i<f.length)axioms.push(f[i]);
  let proposals=axioms.map((a,i)=>({a,i,rank:mode==="goal"?priority(predicted(a)):0}));if(mode==="goal")proposals.sort((a,b)=>a.rank-b.rank||a.i-b.i);
  let ai=0,qi=0,expansions=0,deriveCalls=0,duplicates=0,invalid=0,mpProposals=0,mpExpansions=0,axExpansions=0,unacceptedGoal=0,turn=0;
  const ledger=[],actions=[],byFormula=new Map(),majorByAnte=new Map(),mpQueue=[],mpSeen=new Set();
  function pushMP(p,q){const key=p+":"+q;if(mpSeen.has(key))return;mpSeen.add(key);mpProposals++;mpQueue.push({a:mp(p,q),rank:mode==="goal"?priority(ledger[q].formula[2]):0,index:mpProposals})}
  function add(a,j){const key=J(j.formula);if(byFormula.has(key)){duplicates++;return null}const i=ledger.length;ledger.push(j);actions.push(a);byFormula.set(key,i);
   for(const q of majorByAnte.get(key)??[])pushMP(i,q);
   if(j.formula[0]==="imp"){const k=J(j.formula[1]);if(!majorByAnte.has(k))majorByAnte.set(k,[]);majorByAnte.get(k).push(i);if(byFormula.has(k))pushMP(byFormula.get(k),i)}
   return i
  }
  function extract(i){const used=new Set();function visit(k){if(used.has(k))return;used.add(k);const a=actions[k];if(a.op==="MP"){visit(a.p);visit(a.q)}}visit(i);const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((x,i)=>[x,i]));return ids.map(k=>{const a=actions[k];return a.op==="MP"?mp(map.get(a.p),map.get(a.q)):a})}
  let result=null;
  while(expansions<expansionBudget&&(ai<proposals.length||qi<mpQueue.length)){
   let a;const haveAX=ai<proposals.length,haveMP=qi<mpQueue.length;
   if(haveMP&&(!haveAX||turn%2===1)){if(mode==="goal"){let b=qi;for(let k=qi+1;k<mpQueue.length;k++)if(mpQueue[k].rank<mpQueue[b].rank||mpQueue[k].rank===mpQueue[b].rank&&mpQueue[k].index<mpQueue[b].index)b=k;[mpQueue[qi],mpQueue[b]]=[mpQueue[b],mpQueue[qi]]}a=mpQueue[qi++].a;mpExpansions++}else{a=proposals[ai++].a;axExpansions++}turn++;expansions++;deriveCalls++;
   let j;try{j=H.derive(ledger,a)}catch(e){if(e.message!=="term limit")throw e;invalid++;continue}
   const i=add(a,j);if(i!==null&&eq(j.formula,o.goal)){const proof=extract(i);if(proof.length>maxProofLines){unacceptedGoal++;break}result=score(o,proof);ok(result.solved,"search certificate rejected");break}
  }
  return {status:result?"solved":unacceptedGoal?"proof_line_budget_exceeded":expansions===expansionBudget?"budget_exhausted":"finite_space_exhausted",solved:!!result,poolSize:pool.length,axProposals:proposals.length,mpProposals,expansions,axExpansions,mpExpansions,deriveCalls,scoringKernelCalls:result?.kernelCalls??0,totalKernelDerivations:deriveCalls+(result?.kernelCalls??0),uniqueJudgments:ledger.length,duplicates,invalid,proofLines:result?.proofLines??null,certificate:result?.certificate??null}
 }
 const rows=[],seen=new Set(),privateRows=[];
 function add(id,family,goal,positive,witness){const k=J(goal);ok(!seen.has(k),"duplicate target");seen.add(k);if(positive)ok(eq(full.verify(witness),{formula:goal}),"bad witness");rows.push({id,family,positive,observation:observation(goal)});privateRows.push({id,witness})}
 for(const r of b005){if(r.certificate)add("b005-"+r.id,r.family,r.goal,true,r.certificate);else{
  // Independently check existence of a Boolean countermodel, not search failure.
  const names=vars(r.goal);function evalF(t,m){return t[0]==="v"?m[t[1]]:t[0]==="bot"?false:!evalF(t[1],m)||evalF(t[2],m)}
  let cm=false;for(let k=0;k<2**names.length;k++){const m=Object.fromEntries(names.map((n,i)=>[n,!!(k&(1<<i))]));if(!evalF(r.goal,m)){cm=true;break}}ok(cm,"negative witness");add("b005-"+r.id,r.family,r.goal,false,null)
 }}
 for(const r of chainPairs)add(r.id,"chain_stress",r.goal,true,r.certificate);
 // Score two legitimate orderings of H04, wrong goal, bad dependency and over-budget.
 const h=privateRows.find(r=>r.id==="b005-H04").witness.steps.map(s=>s.action),o=rows.find(r=>r.id==="b005-H04").observation;
 ok(h[0].op==="AX"&&h[1].op==="AX","expected independent prefix");const perm=[1,0,...h.slice(2).map((_,i)=>i+2)],map=new Map(perm.map((old,i)=>[old,i])),alternative=perm.map(i=>h[i].op==="MP"?mp(map.get(h[i].p),map.get(h[i].q)):h[i]);
 const controls={reference:score(o,h),alternative:score(o,alternative),wrongGoal:score(o,[ax("AX1",V(o.allowedAtoms[0]),V(o.allowedAtoms[0]))]),badDependency:score(o,[mp(0,0)]),overBudget:score(o,Array(maxProofLines+1).fill(h[0])),missing:score(o,null)};
 ok(controls.reference.solved&&controls.alternative.solved&&!eq(h,alternative)&&Object.values(controls).filter(x=>x.solved).length===2,"scorer controls");
 const chainControl=chainPairs.map(r=>{const o=observation(r.goal),l=r.certificate.steps.map(s=>s.action),h=r.alternative?.steps.map(s=>s.action);ok(h&&!eq(l,h),"distinct chain certificate");const left=score(o,l),right=score(o,h);ok(left.solved&&right.solved,"alternate chain scorer");return {id:r.id,left:{status:left.status,proofLines:left.proofLines,kernelCalls:left.kernelCalls},right:{status:right.status,proofLines:right.proofLines,kernelCalls:right.kernelCalls}}});
 const results=[];for(const r of rows){const fixed=search(r.observation,"fixed"),goal=search(r.observation,"goal");ok(r.positive||!fixed.solved&&!goal.solved,"false positive");results.push({id:r.id,family:r.family,positive:r.positive,fixed,goal})}
 const summarize=(filter,mode)=>{const r=results.filter(filter),pos=r.filter(x=>x.positive),neg=r.filter(x=>!x.positive),stats={targets:r.length,positive:pos.length,negative:neg.length,solved:pos.filter(x=>x[mode].solved).length,falsePositive:neg.filter(x=>x[mode].solved).length,expansions:r.reduce((s,x)=>s+x[mode].expansions,0),axProposals:r.reduce((s,x)=>s+x[mode].axProposals,0),mpProposals:r.reduce((s,x)=>s+x[mode].mpProposals,0),kernelDerivations:r.reduce((s,x)=>s+x[mode].totalKernelDerivations,0),statuses:{}};for(const x of r)stats.statuses[x[mode].status]=(stats.statuses[x[mode].status]??0)+1;return stats};
 return {budget,chainControl,observations:rows.map(({id,observation})=>({id,observation})),privateLabels:rows.map(({id,positive,family})=>({id,positive,family})),controls,results,summary:Object.fromEntries(["fixed","goal"].map(mode=>[mode,{all:summarize(()=>true,mode),calibration:summarize(r=>r.family!=="chain_stress",mode),chain:summarize(r=>r.family==="chain_stress",mode)}]))}
}
