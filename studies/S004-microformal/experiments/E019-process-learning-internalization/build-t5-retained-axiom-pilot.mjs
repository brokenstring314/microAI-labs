// Supplemental T5 nonempty retained axiom-set contrast from public B006.
// Positive labels use archived proof replay; negatives finite algebra witnesses.
export function buildRetainedAxiomT5(systems,compile,data,archive){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(v,m)=>{if(!v)throw Error(m)},nodes=t=>t[0]==="v"?1:1+t.slice(1).reduce((s,x)=>s+nodes(x),0);
 const vars=t=>typeof t==="string"?[t]:t[0]==="v"?[t[1]]:t.slice(1).flatMap(vars);
 const unique=a=>[...new Set(a)],assignment=(xs,k,n)=>{const m={};for(const x of xs){m[x]=k%n;k=Math.floor(k/n)}return m};
 function evaluate(s,T,n,left,right,cm=null){const ev=(t,m)=>typeof t==="string"?m[t]:t[0]==="v"?m[t[1]]:T[ev(t[1],m)*n+ev(t[2],m)];let axChecks=0,targetChecks=0;
  for(const a of s.axioms){const names=unique([...vars(a.lhs),...vars(a.rhs)]);for(let k=0;k<n**names.length;k++){axChecks++;const m=assignment(names,k,n);if(ev(a.lhs,m)!==ev(a.rhs,m))return {valid:false,axChecks,targetChecks,countermodel:null}}}
  const names=unique([...vars(left),...vars(right)]),cases=cm?[cm]:Array.from({length:n**names.length},(_,k)=>assignment(names,k,n));for(const m of cases){targetChecks++;if(ev(left,m)!==ev(right,m))return {valid:true,axChecks,targetChecks,countermodel:{baseSize:n,table:T,assignment:m}}}
  return {valid:true,axChecks,targetChecks,countermodel:null}
 }
 const selected=[],seen=new Set(),obs=[],labels=[],pairs=[];
 for(const r of archive.filter(r=>r.type==="axiom_switch_validity")){const a=r.observation.a,b=r.observation.b,sa=data.catalogs[a.system],sb=data.catalogs[b.system];if(!sb?.axioms.length||seen.has(r.meta.removedAxiom)||!eq(sa.signature,{mul:2})||!eq(sb.signature,{mul:2}))continue;
  const generated=data.tasks.find(x=>x.id===r.id);ok(eq(generated,r),"archive row drift");const proof=data.proofs[r.label.a.proofRef].certificate,goal={lhs:a.start,rhs:a.goal},K=compile(sa,{maxNodes:768,maxDepth:96,maxLines:4096});ok(eq(K.verify(proof),goal),"archived positive");
  const s1={...sa,id:"t5r-eq-retained"},s2={...sb,id:"t5r-eq-retained"},actions=proof.steps.map(s=>s.action),K1=compile(s1,{maxNodes:768,maxDepth:96,maxLines:4096});ok(eq(K1.verify(K1.certificate(actions)),goal),"remapped proof");
  const cm=r.label.b.countermodel,v=evaluate(s2,cm.table,cm.baseSize,b.start,b.goal,cm.assignment);ok(v.valid&&v.countermodel&&v.axChecks>0,"retained model");
  const pair="t5r-retained-"+r.id,ids=[pair+"-a",pair+"-b"];obs.push({id:ids[0],observation:{task:"equality_entailment",system:s1,left:a.start,right:a.goal}},{id:ids[1],observation:{task:"equality_entailment",system:s2,left:b.start,right:b.goal}});labels.push({id:ids[0],pair,task:"equality_entailment",systemFamily:"E",family:r.meta.removedAxiom,value:true,program:actions},{id:ids[1],pair,task:"equality_entailment",systemFamily:"E",family:r.meta.removedAxiom,value:false,countermodel:cm});pairs.push({id:pair,task:"equality_entailment",systemFamily:"E",family:r.meta.removedAxiom,ids,source:r.id,retainedAxioms:sb.axioms.map(a=>a.id)});
  selected.push({source:r.id,removed:r.meta.removedAxiom,retained:sb.axioms.map(a=>a.id),witnessLines:actions.length,axiomValuations:v.axChecks});seen.add(r.meta.removedAxiom);
 }
 ok(selected.length===5,"five retained-law groups");
 // Goal-only symbolic baseline: find genuine two-element countermodel first;
 // else bounded target-ordered rewrite search. Never classify exhaustion as false.
 function predict(o){let tables=0,axChecks=0,targetChecks=0,expansions=0,moveCalls=0,proof=null;
  for(let bits=0;bits<16;bits++){tables++;const T=Array.from({length:4},(_,i)=>(bits>>i)&1),v=evaluate(o.system,T,2,o.left,o.right);axChecks+=v.axChecks;targetChecks+=v.targetChecks;if(v.countermodel)return {value:false,status:"countermodel",countermodel:v.countermodel,tables,axChecks,targetChecks,expansions,moveCalls}}
  const H=compile(o.system,{maxNodes:64,maxDepth:24,maxLines:256}),queue=[{term:o.left,parent:-1,move:null,depth:0}],visited=new Set([J(o.left)]),target=J(o.right);let head=0,found=J(o.left)===target?0:null;const distance=(a,b)=>eq(a,b)?0:a[0]!==b[0]||a[0]==="v"?1+Math.abs(nodes(a)-nodes(b)):1+a.slice(1).reduce((s,x,i)=>s+distance(x,b[i+1]),0);
  while(found===null&&head<queue.length&&expansions<4096){let best=head;for(let j=head+1;j<queue.length;j++){const a=queue[j],b=queue[best];if(a.rank<b.rank)best=j} // queue indices must be stable; select via separate pending indices below
   break
  }
  const states=queue,pending=[0];while(found===null&&pending.length&&expansions<4096){let k=0;for(let j=1;j<pending.length;j++){const a=states[pending[j]],b=states[pending[k]];if(a.depth+distance(a.term,o.right)<b.depth+distance(b.term,o.right))k=j}const i=pending.splice(k,1)[0],s=states[i];moveCalls++;for(const m of H.moves(s.term)){if(expansions===4096)break;expansions++;const key=J(m.next);if(visited.has(key))continue;visited.add(key);const n=states.length;states.push({term:m.next,parent:i,move:m,depth:s.depth+1});pending.push(n);if(key===target){found=n;break}}}
  if(found!==null){const path=[];while(states[found].parent>=0){path.push(states[found].move);found=states[found].parent}path.reverse();const program=[{op:"REFL",term:o.left},...path.map(({next,...a},i)=>({op:"REWRITE",p:i,...a}))];const c=H.certificate(program);ok(eq(H.verify(c),{lhs:o.left,rhs:o.right}),"baseline proof");proof=program}
  return {value:proof?true:null,status:proof?"solved":expansions===4096?"budget_exhausted":"finite_space_exhausted",tables,axChecks,targetChecks,expansions,moveCalls,proof}
 }
 const results=obs.map(({id,observation})=>({id,...predict(observation)}));
 return {observations:obs,labels,pairs,results,summary:{pairs:pairs.length,rows:obs.length,selected,correct:results.filter(r=>r.value===labels.find(l=>l.id===r.id).value).length,pairsCorrect:pairs.filter(p=>p.ids.every(id=>results.find(r=>r.id===id).value===labels.find(l=>l.id===id).value)).length,baselineAxiomValuations:results.reduce((s,r)=>s+r.axChecks,0),baselineTargetValuations:results.reduce((s,r)=>s+r.targetChecks,0),baselineRewriteExpansions:results.reduce((s,r)=>s+r.expansions,0)},notes:["Existing B006 public calibration, not new independent families. All reduced systems retain >=1 axiom. Archived positives independently kernel verified; finite algebra negatives verified under every retained axiom. Goal-only baseline uses finite model enumeration and bounded rewrite search; unknown is not false."]}
}
