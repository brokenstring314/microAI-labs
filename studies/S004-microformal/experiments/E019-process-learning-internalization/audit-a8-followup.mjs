// A8.4/5 multi-program and duplicate-shape exposure audit; based on pinned e9a729d76b504e65be8b59be10bea3175027d6a8
function auditFollowup(records,bank,alts,reservation,fresh,freshReservation,b005,b006,systems,compile,buildA7R,expectedFingerprint){
 const J=JSON.stringify,ok=(x,m)=>{if(!x)throw Error(m)},V=n=>["v",n];
 const ids=new Map(),terms=[],sizes=[],cache=new WeakMap();
 function intern(t){if(cache.has(t))return cache.get(t);let key,n,a,b;if(t[0]==="v"){key="v:"+t[1];n=1}else if(t[0]==="bot"){key="B";n=1}else{ok(t[0]==="imp","bad formula");a=intern(t[1]);b=intern(t[2]);key="I:"+a+":"+b;n=1+sizes[a]+sizes[b]}let i=ids.get(key);if(i===undefined){i=terms.length;terms.push(t[0]==="imp"?["imp",a,b]:t);sizes.push(n);ids.set(key,i)}cache.set(t,i);return i}
 function norm(t,m=new Map()){if(t[0]==="v"){if(!m.has(t[1]))m.set(t[1],V("a"+m.size));return m.get(t[1])}return [t[0],...t.slice(1).map(x=>norm(x,m))]}
 function alpha(t){return intern(norm(t))}
 function match(a,b,m){if(sizes[a]>sizes[b])return false;const p=terms[a],t=terms[b];if(p[0]==="v"){if(m.has(a))return m.get(a)===b;m.set(a,b);return true}return p[0]===t[0]&&(p[0]==="bot"||(match(p[1],t[1],m)&&match(p[2],t[2],m)))}
 const candidates=records.map(r=>({id:r.id,goal:alpha(r.goal),family:r.family,metrics:r.metrics})),byGoal=new Map(),hit=new Map(candidates.map(x=>[x.id,{trainEndpointAlpha:0,trainEndpointInstance:0,trainJudgementAlpha:0,trainBindingAlpha:0,trainProvenIntermediateToGoalInstance:0,fullShape:0}]));
 for(const c of candidates){if(!byGoal.has(c.goal))byGoal.set(c.goal,[]);byGoal.get(c.goal).push(c)}
 const tested=new Set(),interTested=new Set(),goalsHit=new Map(),shapes=new Map(),maxCandidateSize=Math.max(...candidates.map(c=>sizes[c.goal]));
 const baseMap=new Map([...bank.records,...alts.records].map(r=>[r.id,r.metadata.shape]));
 for(const c of candidates)for(const shape of (c.metrics.shapes??[c.metrics.shape]).filter(Boolean)){if(!shapes.has(shape))shapes.set(shape,[]);shapes.get(shape).push(c)}
 let rows=0,judgements=0,bindings=0,endpointChecks=0,interChecks=0;
 const compare=(x,y)=>match(x,y,new Map())||match(y,x,new Map());
 function checkEndpoint(x){let hits=goalsHit.get(x);if(!hits){hits=candidates.filter(c=>{endpointChecks++;return compare(x,c.goal)});goalsHit.set(x,hits)}for(const c of hits)hit.get(c.id).trainEndpointInstance++}
 function checkIntermediate(t){const a=alpha(t);for(const c of byGoal.get(a)??[])hit.get(c.id).trainJudgementAlpha++;if(sizes[a]>maxCandidateSize||interTested.has(a))return;interTested.add(a);
  for(const c of candidates){if(sizes[a]>sizes[c.goal])continue;interChecks++;if(match(a,c.goal,new Map()))hit.get(c.id).trainProvenIntermediateToGoalInstance++}}
 const x=buildA7R(bank,alts,reservation,fresh,freshReservation,b005,b006,systems,compile,{maxScale:16000,emit(row){if(row.metadata.partition!=="train")return;rows++;const g=alpha(row.V0.endpoint.formula);for(const c of byGoal.get(g)??[])hit.get(c.id).trainEndpointAlpha++;checkEndpoint(g);
  const s=baseMap.get(row.metadata.parent);for(const c of shapes.get(s)??[])hit.get(c.id).fullShape++;
  for(const line of row.V1.process){judgements++;checkIntermediate(line.formula)}
  for(const a of row.observation.program)if(a.op==="AX")for(const v of Object.values(a.subst)){bindings++;const t=alpha(v);for(const c of byGoal.get(t)??[])hit.get(c.id).trainBindingAlpha++}
 }});
 ok(rows===16000&&x.summary.fingerprintFNV1a32===expectedFingerprint,"A7R replay drift");
 const hits=[...hit].map(([id,counts])=>({id,...counts})),quarantine=hits.filter(h=>Object.entries(h).some(([k,v])=>k!=="id"&&v>0)).map(h=>h.id),kept=records.filter(r=>!quarantine.includes(r.id));
 return {summary:{status:"public_development_only",trainingRows:rows,trainReplayFingerprint:x.summary.fingerprintFNV1a32,intermediateJudgements:judgements,axiomBindings:bindings,uniqueEndpointKeys:goalsHit.size,endpointComparisons:endpointChecks,distinctIntermediatePatternsWithinSize:interTested.size,intermediateComparisons:interChecks,pilotRows:records.length,quarantined:quarantine.length,retained:kept.length,hitCounts:Object.fromEntries(Object.keys(hits[0]).filter(k=>k!=="id").map(k=>[k,hits.filter(h=>h[k]>0).length])),retainedFamilies:kept.reduce((m,r)=>(m[r.family]=(m[r.family]??0)+1,m),{}),notes:["Actual A7-R 16K primary training stream checked. Full endpoint bidirectional instance matching and forward instance from any proved nonfinal judgement to candidate goal, exact alpha judgement/binding-root exposure and full unfolded unlabeled shape. Intermediate hit counts count distinct patterns for forward instance, not rows. No semantic equivalence/arbitrary subterm exclusion. Historical archive audit still pending."]},hits,quarantine,retainedIds:kept.map(r=>r.id)}
}
export {auditFollowup};
