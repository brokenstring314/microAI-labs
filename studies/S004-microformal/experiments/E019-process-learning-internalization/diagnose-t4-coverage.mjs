// A8.6 T4 diagnostic: proposal coverage vs scheduling. Privileged arms are NOT T4 scores.
export function diagnoseT4(systems,compile,b005,chainManifest,rebalanced,old,{budget=4096,closureCap=100000}={}){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(x,m)=>{if(!x)throw Error(m)},I=(a,b)=>["imp",a,b],N=a=>I(a,["bot"]);
 const H=compile(systems().hilbert,{maxNodes:512,maxDepth:64,maxLines:256}),full=compile(systems().hilbert,{maxNodes:4096,maxDepth:128,maxLines:4096});
 const nodes=t=>t[0]==="v"?1:1+t.slice(1).reduce((s,x)=>s+nodes(x),0);
 function walk(t,f){f(t);if(t[0]!=="v")t.slice(1).forEach(x=>walk(x,f))}
 const vars=t=>{const s=new Set();walk(t,x=>{if(x[0]==="v")s.add(x[1])});return [...s].sort()};
 const ax=(id,x,y,z)=>({op:"AX",axiom:id,subst:id==="AX2"?{"?x":x,"?y":y,"?z":z}:{"?x":x,"?y":y}}),mp=(p,q)=>({op:"MP",p,q});
 function reconstruct(r,t){const program=[],seen=new Map(),add=a=>{const k=J(a);if(!seen.has(k)){seen.set(k,program.length);program.push(a)}return seen.get(k)},ids=r.edges.map(add);
  function go(t,lo,hi){if(hi-lo===1)return ids[lo];const [k,l,q]=t,L=go(l,lo,k),R=go(q,k,hi),A=r.chain[lo],B=r.chain[k],C=r.chain[hi],j=I(B,C),lift=add(ax("AX1",j,A)),lifted=add(mp(R,lift)),dist=add(ax("AX2",A,B,C)),tail=add(mp(lifted,dist));return add(mp(L,tail))}
  ok(go(t,0,r.edges.length)===program.length-1,"root");const c=full.certificate(program);ok(eq(full.verify(c),{formula:r.goal}),"goal");return c}
 const rows=b005.map(r=>({id:"b005-"+r.id,group:"calibration",goal:r.goal,references:r.certificate?[r.certificate]:[]}));
 for(const [i,r] of chainManifest.screened.pairs.entries()){const b=rebalanced.rows[i];ok(r.id===b.id,"id");rows.push({id:r.id,group:"chain",goal:r.goal,references:[reconstruct(r,b.chosen.low.tree),reconstruct(r,b.chosen.high.tree)]})}
 function makePool(goal){const u=new Map();walk(goal,t=>u.set(J(t),t));u.set(J(["bot"]),["bot"]);const cmp=(a,b)=>nodes(a)-nodes(b)||J(a).localeCompare(J(b)),pool=[goal],seen=new Set([J(goal)]),add=t=>{if(pool.length<18&&!seen.has(J(t))){seen.add(J(t));pool.push(t)}};for(const t of [...u.values()].sort(cmp))add(t);const base=pool.slice().sort(cmp);for(const a of base)for(const b of base)add(I(a,b));return pool}
 function refInfo(c,pool,goal){ok(eq(full.verify(c),{formula:goal}),"reference replay");const bindings=new Map(),actions=new Map(),p=new Set(pool.map(J)),alphabet=new Set(vars(goal));let slots=0,hitSlots=0,axLines=0,coveredAXLines=0;const outside=new Set();
  for(const s of c.steps)if(s.action.op==="AX"){const a=s.action;axLines++;actions.set(J(a),a);let covered=true;for(const t of Object.values(a.subst)){const k=J(t);bindings.set(k,t);slots++;if(p.has(k))hitSlots++;else covered=false;for(const v of vars(t))if(!alphabet.has(v))outside.add(v)}if(covered)coveredAXLines++}
  const missing=[...bindings].filter(([k])=>!p.has(k)).map(([,t])=>t);let admissible=false;
  try{const cert=H.certificate(c.steps.map(s=>s.action));admissible=eq(H.verify(cert),{formula:goal})&&!outside.size}catch{}
  return {metrics:{lines:c.steps.length,uniqueBindings:bindings.size,coveredUniqueBindings:bindings.size-missing.length,bindingSlots:slots,coveredSlots:hitSlots,axLines,coveredAXLines,allBindingsCovered:missing.length===0,admissible,foreignAtoms:[...outside]},missing,actions:[...actions.values()]}}
 function predicted(a){const x=a.subst["?x"],y=a.subst["?y"],z=a.subst["?z"];return a.axiom==="AX1"?I(x,I(y,x)):a.axiom==="AX2"?I(I(x,I(y,z)),I(I(x,y),I(x,z))):I(I(N(x),N(y)),I(y,x))}
 // Exact original ordering and scheduling, optional privileged pool/actions.
 // Full closure uses all AX proposals then FIFO MP until fixed point or cap.
 function search(goal,pool,mode,{extra=[],limit=budget,closure=false,privilegedFirst=false,referenceActions=[]}={}){
  const target=J(goal),sub=new Set();walk(goal,t=>sub.add(J(t)));
  function priority(t){let r=t,hops=0;while(true){if(J(r)===target)return hops===0?0:1+hops;if(r[0]!=="imp")break;r=r[2];hops++}return sub.has(J(t))?20:sub.has(J(r))?30+Math.min(hops,9):100+Math.min(100,nodes(t))}
  const n=pool.length,n2=n*n,n3=n2*n,total=n3+2*n2;
  // Enumerate in the same order as the original. Store only the first limit
  // candidates per priority (no search can consume more), not the entire cube.
  const buckets=new Map();let ranked=0;const push=(a,rank)=>{if(!buckets.has(rank))buckets.set(rank,[]);const b=buckets.get(rank);if(b.length<limit)b.push(a)};
  const refSet=new Set(referenceActions.map(J)),expandedRefs=new Set();
  let universe=0;const poolKeys=new Set(pool.map(J));const additional=extra.filter(a=>Object.values(a.subst).some(t=>!poolKeys.has(J(t))));
  const addProposal=a=>{universe++;if(mode==="goal"){ranked++;push(a,priority(predicted(a)))}else if(universe<=limit)push(a,0)};
  if(privilegedFirst)for(const a of additional)addProposal(a);
  for(let i=0;i<n3;i++){if(i<n2){const x=pool[Math.floor(i/n)],y=pool[i%n];addProposal(ax("AX1",x,y));}const x=pool[Math.floor(i/n2)],y=pool[Math.floor(i/n)%n],z=pool[i%n];addProposal(ax("AX2",x,y,z));if(i<n2){const x=pool[Math.floor(i/n)],y=pool[i%n];addProposal(ax("AX3",x,y))}}
  if(!privilegedFirst)for(const a of additional)addProposal(a);
  ok(universe===total+additional.length,"AX universe");
  // Privileged sparse injection as a separate arm: no ordering oracle unless
  // explicitly marked. This mode is not a model result.
  const proposals=[...buckets.keys()].sort((a,b)=>a-b).flatMap(k=>buckets.get(k)).slice(0,limit);
  let ai=0,qi=0,expansions=0,invalid=0,duplicates=0,mpProposals=0,mpExpansions=0,axExpansions=0,turn=0,goalOverBudget=false;
  const ledger=[],actions=[],byFormula=new Map(),majorByAnte=new Map(),mpQueue=[],mpSeen=new Set();
  function pushMP(p,q){const key=p+":"+q;if(mpSeen.has(key))return;mpSeen.add(key);mpProposals++;mpQueue.push({a:mp(p,q),rank:mode==="goal"?priority(ledger[q].formula[2]):0,index:mpProposals})}
  function add(a,j){const key=J(j.formula);if(byFormula.has(key)){duplicates++;return null}const i=ledger.length;ledger.push(j);actions.push(a);byFormula.set(key,i);for(const q of majorByAnte.get(key)??[])pushMP(i,q);if(j.formula[0]==="imp"){const k=J(j.formula[1]);if(!majorByAnte.has(k))majorByAnte.set(k,[]);majorByAnte.get(k).push(i);if(byFormula.has(k))pushMP(byFormula.get(k),i)}return i}
  function extract(i){const used=new Set();function visit(k){if(used.has(k))return;used.add(k);const a=actions[k];if(a.op==="MP"){visit(a.p);visit(a.q)}}visit(i);const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((x,i)=>[x,i]));return ids.map(k=>{const a=actions[k];return a.op==="MP"?mp(map.get(a.p),map.get(a.q)):a})}
  let proof=null,scoreCalls=0;
  while(expansions<limit&&(ai<proposals.length||qi<mpQueue.length)){
   let a;const haveAX=ai<proposals.length,haveMP=qi<mpQueue.length;
   if(haveMP&&(!haveAX||!closure&&turn%2===1)){if(mode==="goal"){let b=qi;for(let k=qi+1;k<mpQueue.length;k++)if(mpQueue[k].rank<mpQueue[b].rank||mpQueue[k].rank===mpQueue[b].rank&&mpQueue[k].index<mpQueue[b].index)b=k;[mpQueue[qi],mpQueue[b]]=[mpQueue[b],mpQueue[qi]]}a=mpQueue[qi++].a;mpExpansions++}else{a=proposals[ai++];axExpansions++;const k=J(a);if(refSet.has(k))expandedRefs.add(k)}turn++;expansions++;
   let j;try{j=H.derive(ledger,a)}catch(e){if(e.message!=="term limit")throw e;invalid++;continue}
   const i=add(a,j);if(i!==null&&eq(j.formula,goal)){const p=extract(i);if(p.length>256){goalOverBudget=true;break}const c=H.certificate(p);scoreCalls+=p.length;ok(eq(H.verify(c),{formula:goal}),"goal verify");scoreCalls+=p.length;proof=p;break}
  }
  const exhausted=ai===universe&&qi===mpQueue.length;
  return {status:proof?"solved":goalOverBudget?"proof_line_budget_exceeded":exhausted?"finite_space_exhausted":"budget_exhausted",solved:!!proof,poolSize:n,axUniverse:universe,rankedAX:ranked,expansions,axExpansions,mpExpansions,mpProposals,invalid,duplicates,uniqueJudgments:ledger.length,referenceAXExpanded:expandedRefs.size,referenceAXTotal:refSet.size,closureComplete:exhausted&&!proof&&!goalOverBudget,scoringDeriveCalls:scoreCalls,proofLines:proof?.length??null,program:proof}
 }
 const previous=new Map(old.results.map(r=>[r.id,r])),details=[];
 for(const r of rows){const pool=makePool(r.goal),refs=r.references.map(c=>refInfo(c,pool,r.goal)),first=refs[0],opt=first?.metrics.admissible;
  const baseFixed=search(r.goal,pool,"fixed",{referenceActions:first?.actions}),baseGoal=search(r.goal,pool,"goal",{referenceActions:first?.actions});
  for(const [a,b] of [[baseFixed,previous.get(r.id).fixed],[baseGoal,previous.get(r.id).goal]])for(const k of ["status","expansions","axExpansions","mpExpansions","mpProposals","duplicates","invalid","proofLines"])ok(eq(a[k],b[k]),"baseline drift "+r.id+" "+k);
  const saturation=baseFixed.solved||baseGoal.solved?null:search(r.goal,pool,"fixed",{limit:closureCap,closure:true,referenceActions:first?.actions});
  let augmentedFixed=null,augmentedGoal=null,sparseFixed=null,oracle=null;
  if(opt){
   const aug=[...pool,...first.missing],refActs=first.actions;
   augmentedFixed=search(r.goal,aug,"fixed",{referenceActions:refActs});augmentedGoal=search(r.goal,aug,"goal",{referenceActions:refActs});
   sparseFixed=search(r.goal,pool,"fixed",{extra:refActs,privilegedFirst:true,referenceActions:refActs});
   // Oracle action sequence uses exact witnessed actions, including MP refs;
   // counts each proposed action and its derive call; no candidate generation.
   const actions=r.references[0].steps.map(s=>s.action),ledger=[];let calls=0;
   for(const a of actions){calls++;ledger.push(H.derive(ledger,a))}
   ok(calls<=budget&&eq(ledger.at(-1),{formula:r.goal}),"oracle");const cert=H.certificate(actions);ok(eq(H.verify(cert),{formula:r.goal}),"oracle replay");oracle={status:"solved",expansions:calls,deriveCalls:calls,scoringDeriveCalls:2*calls,proofLines:calls}
  }
  details.push({id:r.id,group:r.group,positive:refs.length>0,referenceCoverage:refs.map(x=>x.metrics),missingBindings:first?.missing??[],baseFixed,baseGoal,saturation,augmentedFixed,augmentedGoal,sparseFixed,oracle})
 }
 const summary={budget,closureCap,baselineReplayed:details.length*2,groups:{}};
 for(const group of ["calibration","chain","all"]){const rr=details.filter(r=>group==="all"||r.group===group),pos=rr.filter(r=>r.positive),fail=pos.filter(r=>!r.baseFixed.solved&&!r.baseGoal.solved);
  const sum=(xs,key)=>({eligible:xs.filter(x=>x[key]!==null).length,solved:xs.filter(x=>x[key]?.solved||x[key]?.status==="solved").length,expansions:xs.reduce((s,x)=>s+(x[key]?.expansions??0),0)});
  summary.groups[group]={targets:rr.length,positives:pos.length,referenceAdmissible:pos.filter(x=>x.referenceCoverage[0].admissible).length,referenceAllBindingsCovered:pos.filter(x=>x.referenceCoverage[0].allBindingsCovered).length,anyWitnessCovered:pos.filter(x=>x.referenceCoverage.some(v=>v.allBindingsCovered)).length,baselineUnsolved:fail.length,unsolvedReferenceMissing:fail.filter(x=>!x.referenceCoverage[0].allBindingsCovered).length,originalClosureSolved:fail.filter(x=>x.saturation?.solved).length,originalClosureExhausted:fail.filter(x=>x.saturation?.closureComplete).length,originalClosureUnresolved:fail.filter(x=>!x.saturation?.solved&&!x.saturation?.closureComplete).length,bindingCoverage:{unique:[pos.reduce((s,x)=>s+x.referenceCoverage[0].coveredUniqueBindings,0),pos.reduce((s,x)=>s+x.referenceCoverage[0].uniqueBindings,0)],axLines:[pos.reduce((s,x)=>s+x.referenceCoverage[0].coveredAXLines,0),pos.reduce((s,x)=>s+x.referenceCoverage[0].axLines,0)]},augmentedFixed:sum(pos,"augmentedFixed"),augmentedGoal:sum(pos,"augmentedGoal"),sparseFixed:sum(pos,"sparseFixed"),oracle:sum(pos,"oracle"),unsolvedAugmentedFixed:sum(fail,"augmentedFixed"),unsolvedAugmentedGoal:sum(fail,"augmentedGoal"),unsolvedSparseFixed:sum(fail,"sparseFixed")}
 }
 return {summary,details,notes:["The witness coverage is sufficient for that reference only; missing binding is not by itself impossibility. Exact finite-space closure is separately tested with a larger 100k diagnostic cap, not the original 4096 score.","Augmented pool includes private reference bindings; sparse injection puts missing exact reference AX actions first; sequence oracle provides AX and MP references. All are privileged diagnostic arms, not autonomous search scores.","Fixed and goal arms retain original proposal/MP order and 4096 expansion limit; original baseline counts checked rowwise. Full AX generation/ranking work counted separately; not compute-matched. Scoring replay calls separate. No negative theoremhood conclusion from bounded search."]};
}
