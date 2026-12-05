// A8.5 follow-up: deliberately shared derived lemma, two branches, explicit join.
// This is one construction family, not an independent benchmark.
export function buildForkJoinPilot(systems,compile,calibration){
 const H=compile(systems().hilbert,{maxNodes:4096,maxDepth:128,maxLines:4096}),J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(v,m)=>{if(!v)throw Error(m)};
 const I=(a,b)=>["imp",a,b],V=n=>["v",n],node=t=>t[0]==="v"?1:1+t.slice(1).reduce((s,x)=>s+node(x),0);
 const ax=(axiom,x,y,z)=>({op:"AX",axiom,subst:axiom==="AX2"?{"?x":x,"?y":y,"?z":z}:{"?x":x,"?y":y}}),mp=(p,q)=>({op:"MP",p,q});
 const contains=(f,g)=>eq(f,g)||f[0]!=="v"&&f.slice(1).some(t=>contains(t,g));
 function build(r){
  ok(eq(H.verify(r.certificate),{formula:r.goal}),"source certificate");
  const program=[],seen=new Map(),map=new Map(),add=a=>{const k=J(a);if(!seen.has(k)){seen.set(k,program.length);program.push(a)}return seen.get(k)};
  function src(i){if(map.has(i))return map.get(i);const a=r.certificate.steps[i].action,b=a.op==="MP"?mp(src(a.p),src(a.q)):a,k=add(b);map.set(i,k);return k}
  const L=r.goal,l=src(r.certificate.steps.length-1);ok(program[l].op==="MP","shared lemma must be derived");
  // F and G are distinct theorems, both proved using the very same ledger entry L.
  const d=V("u"),e=V("v"),z=V("w"),F=I(d,L),G=I(e,L),K=I(F,I(G,z)),goal=I(K,z);
  function lift(i,A,B){return add(mp(i,add(ax("AX1",A,B))))}
  const f=lift(l,L,d),g=lift(l,L,e),kf=lift(f,F,K),kg=lift(g,G,K);
  // Five-line identity for K; no teacher-provided assumption or extra theorem.
  const i1=add(ax("AX1",K,K)),i2=add(ax("AX1",K,I(K,K))),i3=add(ax("AX2",K,I(K,K),K)),i4=add(mp(i2,i3)),kk=add(mp(i1,i4));
  // K->K and K->F imply K->(G->z); combine with K->G for final K->z.
  const j1=add(mp(kk,add(ax("AX2",K,F,I(G,z))))),j2=add(mp(kf,j1));
  const j3=add(mp(j2,add(ax("AX2",K,G,z)))),root=add(mp(kg,j3));
  ok(root===program.length-1,"root");const c=H.certificate(program);ok(eq(H.verify(c),{formula:goal}),"endpoint");
  function ancestors(i,s=new Set()){if(s.has(i))return s;s.add(i);const a=program[i];if(a.op==="MP"){ancestors(a.p,s);ancestors(a.q,s)}return s}
  const used=ancestors(root),af=ancestors(kf),ag=ancestors(kg),ref=Array(program.length).fill(0),dep=[];
  for(const [i,a] of program.entries())if(a.op==="MP"){ref[a.p]++;ref[a.q]++;dep.push(1+Math.max(dep[a.p],dep[a.q]))}else dep.push(0);
  ok(used.size===program.length,"dead steps after hash-consing");ok(af.has(l)&&ag.has(l)&&!af.has(g)&&!ag.has(f),"not a real fork");ok(used.has(kf)&&used.has(kg)&&used.has(f)&&used.has(g)&&ref[l]>=2,"not a real join");
  ok(!c.steps.slice(0,-1).some(s=>eq(s.judgement.formula,goal))&&!program.some(a=>a.op==="AX"&&Object.values(a.subst).some(t=>contains(t,goal))),"goal copy");
  return {id:"a85-fork-"+r.id,sourceId:r.id,goal,certificate:c,metrics:{lines:program.length,depth:dep.at(-1),maxNodes:Math.max(...c.steps.map(s=>node(s.judgement.formula))),totalNodes:c.steps.reduce((n,s)=>n+node(s.judgement.formula),0),reusedDerived:ref.filter((v,i)=>v>1&&program[i].op==="MP").length,lemmaUses:ref[l],sharedLemmaIndex:l,branchF:f,branchG:g,liftedF:kf,liftedG:kg,join:root,allRootReachable:true,independentBranchPaths:true}}
 }
 const source=calibration.filter(r=>["H04","H05","H06","H07","H08","H10"].includes(r.id));ok(source.length===6,"source selection");
 const records=source.map(build);return {records,summary:{status:"quarantined_public_fork_join_diagnostic",rows:records.length,verified:records.length,realForkJoin:records.length,source:"B005 public calibration; same construction motif, no independent-family claim",notes:["All AX/MP lines survive exact action/dependency hash-consing and are ancestors of the final root. Both branches transitively depend on a shared derived lemma and neither depends on the other branch output. Both branch outputs are final-root ancestors. This tests supplied-program reuse, not minimal proof necessity or autonomous search.","No new training, full source/legacy/benchmark/augmentation independence audit, or scored OOD admission. B005-derived controls are calibration only."]}}
}
