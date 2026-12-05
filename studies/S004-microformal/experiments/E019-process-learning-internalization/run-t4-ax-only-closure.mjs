// Privileged AX-only diagnostic. No teacher MP instructions enter closure.
export function runAXOnlyClosure(systems,compile,b005,chainManifest,rebalanced,{budget=4096}={}){
 const H=compile(systems().hilbert,{maxNodes:512,maxDepth:64,maxLines:256}),J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(v,m)=>{if(!v)throw Error(m)},I=(a,b)=>["imp",a,b],ax=(id,x,y,z)=>({op:"AX",axiom:id,subst:id==="AX2"?{"?x":x,"?y":y,"?z":z}:{ "?x":x,"?y":y}}),mp=(p,q)=>({op:"MP",p,q});
 function witness(r,t){const out=[],seen=new Map(),add=a=>{const k=J(a);if(!seen.has(k)){seen.set(k,out.length);out.push(a)}return seen.get(k)},ids=r.edges.map(add);function go(t,lo,hi){if(hi-lo===1)return ids[lo];const [k,l,q]=t,L=go(l,lo,k),R=go(q,k,hi),A=r.chain[lo],B=r.chain[k],C=r.chain[hi],j=I(B,C),lift=add(ax("AX1",j,A)),lifted=add(mp(R,lift)),dist=add(ax("AX2",A,B,C)),tail=add(mp(lifted,dist));return add(mp(L,tail))}ok(go(t,0,r.edges.length)===out.length-1,"root");return H.certificate(out)}
 const rows=b005.filter(r=>r.certificate).map(r=>({id:"b005-"+r.id,group:"calibration",goal:r.goal,c:r.certificate}));
 for(const [i,r] of chainManifest.screened.pairs.entries()){const b=rebalanced.rows[i];ok(r.id===b.id,"id");rows.push({id:r.id,group:"chain",goal:r.goal,c:witness(r,b.chosen.low.tree)})}
 function closure(goal,actions){
  // Sort canonically; no reference order, MP parent indices or judgments passed in.
  const axiomActions=[...new Map(actions.map(a=>[J(a),a])).entries()].sort(([a],[b])=>a.localeCompare(b)).map(([,a])=>a);
  const ledger=[],program=[],by=new Map(),majors=new Map(),queue=[],mpKeys=new Set();let expansions=0,axCalls=0,mpCalls=0,duplicates=0,head=0,goalIndex=null;
  function queueMP(p,q){const k=p+":"+q;if(!mpKeys.has(k)){mpKeys.add(k);queue.push(mp(p,q))}}
  function insert(a,j){const k=J(j.formula);if(by.has(k)){duplicates++;return}const i=ledger.length;by.set(k,i);ledger.push(j);program.push(a);if(eq(j.formula,goal))goalIndex=i;
   for(const q of majors.get(k)??[])queueMP(i,q);if(j.formula[0]==="imp"){const m=J(j.formula[1]);if(!majors.has(m))majors.set(m,[]);majors.get(m).push(i);if(by.has(m))queueMP(by.get(m),i)}}
  for(const a of axiomActions){if(expansions===budget||goalIndex!==null)break;expansions++;axCalls++;insert(a,H.derive(ledger,a))}
  while(goalIndex===null&&head<queue.length&&expansions<budget){const a=queue[head++];expansions++;mpCalls++;insert(a,H.derive(ledger,a))}
  let proof=null,verifyCalls=0;if(goalIndex!==null){const used=new Set();function visit(i){if(used.has(i))return;used.add(i);const a=program[i];if(a.op==="MP"){visit(a.p);visit(a.q)}}visit(goalIndex);const ids=[...used].sort((a,b)=>a-b),map=new Map(ids.map((x,i)=>[x,i]));const p=ids.map(i=>program[i].op==="MP"?mp(map.get(program[i].p),map.get(program[i].q)):program[i]);if(p.length<=256){const c=H.certificate(p);ok(eq(H.verify(c),{formula:goal}),"closure verification");proof=p;verifyCalls=2*p.length}}
  return {status:proof?"solved":goalIndex!==null?"proof_line_budget_exceeded":expansions===budget?"budget_exhausted":"finite_space_exhausted",solved:!!proof,axiomCandidates:axiomActions.length,expansions,axCalls,mpCalls,mpProposals:queue.length,duplicates,verificationCalls:verifyCalls,proofLines:proof?.length??null,program:proof}
 }
 const details=rows.map(r=>{ok(eq(H.verify(r.c),{formula:r.goal}),"reference");const a=r.c.steps.map(s=>s.action).filter(a=>a.op==="AX");return {id:r.id,group:r.group,referenceLines:r.c.steps.length,...closure(r.goal,a)}});
 const summary={};for(const g of ["calibration","chain","all"]){const rr=details.filter(r=>g==="all"||r.group===g);summary[g]={targets:rr.length,solved:rr.filter(r=>r.solved).length,expansions:rr.reduce((s,r)=>s+r.expansions,0),axiomCalls:rr.reduce((s,r)=>s+r.axCalls,0),mpCalls:rr.reduce((s,r)=>s+r.mpCalls,0),maxExpansions:Math.max(...rr.map(r=>r.expansions)),verificationCalls:rr.reduce((s,r)=>s+r.verificationCalls,0)}}
 return {summary,details,notes:["Privileged reference AX action set only; exact teacher MP references and reference ordering removed before search. Not a goal-only baseline. The diagnostic removes distractors as well as ensuring coverage.","All attempted AX and MP actions charged to 4096 expansions; certificate construction and verification calls separate. Exact goal and original kernel bounds. No theoremhood claims from failure."]};
}
