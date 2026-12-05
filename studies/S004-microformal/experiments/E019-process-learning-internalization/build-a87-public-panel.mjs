// A8.7: reuse existing proof assets, do not generate new search families.
export function buildFinalPublicPanel(deps,assets,upstream){
 const {systems,compile,buildBank,buildAlternatives,buildNDPilot,buildClassicalPilot,materializeFreshPanel,buildDifficultyPilot,auditFollowupCorrelation}=deps;
 const {ndManifest,clManifest,freshManifest,oldClusters,historical,difficulty,trainAudit,directManifest,chainManifest,balancedManifest,forkManifest,b005,b006}=assets;
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(v,m)=>{if(!v)throw Error(m)},H=compile(systems().hilbert,{maxNodes:4096,maxDepth:128,maxLines:4096}),I=(a,b)=>["imp",a,b],ax=(id,x,y,z)=>({op:"AX",axiom:id,subst:id==="AX2"?{"?x":x,"?y":y,"?z":z}:{"?x":x,"?y":y}}),mp=(p,q)=>({op:"MP",p,q});
 const bank=buildBank(upstream,systems,compile),alts=buildAlternatives(bank,systems,compile),fresh=freshManifest.records,nd=buildNDPilot(bank,alts,fresh,b005,b006,systems,compile),cl=buildClassicalPilot(bank,alts,fresh,nd.records,b005,b006,systems,compile);
 ok(eq(nd.records.map(({certificate,...r})=>r),ndManifest.records),"ND drift");ok(eq(cl.records.map(({certificate,...r})=>r),clManifest.records),"classical drift");
 const keepOld=new Set(oldClusters.clusters.flatMap(c=>c.ids)),keepNew=new Set(trainAudit.retainedIds),rows=[];
 for(const r of nd.records)if(keepOld.has(r.id))rows.push({...r,source:"ND"});
 for(const r of cl.records)if(keepOld.has(r.id))rows.push({...r,source:r.provenance.kind==="target"?"classical_target":"lemma_composition"});
 materializeFreshPanel(fresh.filter(r=>keepOld.has(r.id)),systems,compile,r=>rows.push({id:r.id,source:"fresh",family:r.metadata.panel,goal:r.V0.endpoint.formula,certificate:H.certificate(r.observation.program)}));
 ok(rows.length===546,"old rows");const diff=buildDifficultyPilot(rows,systems,compile,oldClusters.clusters);ok(eq(diff.summary,difficulty.summary)&&eq(diff.pairs,difficulty.pairs)&&eq(diff.T2,difficulty.T2),"difficulty drift");
 const originalIds=new Set(rows.map(r=>r.id));
 for(const v of diff.variants)if(keepNew.has(v.id))rows.push({id:v.id,source:"instance_"+v.panel,family:v.family,goal:v.goal,certificate:v.certificate,lineage:[v.parent]});
 materializeFreshPanel(directManifest.records.filter(r=>keepNew.has(r.id)),systems,compile,r=>rows.push({id:r.id,source:"direct_dag",family:"direct_dag",goal:r.V0.endpoint.formula,certificate:H.certificate(r.observation.program)}));
 ok(rows.length===581,"prechain count");
 const chainPairs=[],oldToNew=new Map();
 function reconstruct(r,t){const p=[],seen=new Map(),add=a=>{const k=J(a);if(!seen.has(k)){seen.set(k,p.length);p.push(a)}return seen.get(k)},ids=r.edges.map(add);
  function go(t,lo,hi){if(hi-lo===1)return ids[lo];const [k,l,q]=t,L=go(l,lo,k),R=go(q,k,hi),A=r.chain[lo],B=r.chain[k],C=r.chain[hi],j=I(B,C),lift=add(ax("AX1",j,A)),lifted=add(mp(R,lift)),dist=add(ax("AX2",A,B,C)),tail=add(mp(lifted,dist));return add(mp(L,tail))}
  ok(go(t,0,r.edges.length)===p.length-1,"root");const c=H.certificate(p);ok(eq(H.verify(c),{formula:r.goal}),"balanced goal");return c}
 const nodes=t=>t[0]==="v"?1:1+t.slice(1).reduce((s,x)=>s+nodes(x),0),fd=t=>t[0]==="v"||t.length===1?0:1+Math.max(...t.slice(1).map(fd));
 function metrics(c){const d=[],sh=[],refs=Array(c.steps.length).fill(0);let maxNodes=0,maxFormulaDepth=0,totalNodes=0,bindingNodes=0;const axioms=[0,0,0];for(const [i,s] of c.steps.entries()){const a=s.action,f=s.judgement.formula,n=nodes(f);maxNodes=Math.max(maxNodes,n);maxFormulaDepth=Math.max(maxFormulaDepth,fd(f));totalNodes+=n;if(a.op==="AX"){axioms[+a.axiom.at(-1)-1]++;d.push(0);sh.push("A");bindingNodes+=Object.values(a.subst).reduce((s,t)=>s+nodes(t),0)}else{refs[a.p]++;refs[a.q]++;d.push(1+Math.max(d[a.p],d[a.q]));sh.push("D"+sh[a.q]+sh[a.p])}}return {lines:c.steps.length,depth:d.at(-1),shape:sh.at(-1),maxNodes,maxFormulaDepth,totalNodes,bindingNodes,axioms,reusedDerived:refs.filter((v,i)=>v>1&&c.steps[i].action.op==="MP").length}}
 for(const [i,r] of chainManifest.screened.pairs.entries()){const b=balancedManifest.rows[i];ok(r.id===b.id,"balanced pair ID");const low=r.id+"-rebalanced-low",high=r.id+"-rebalanced-high";oldToNew.set(r.id+"-left",low);oldToNew.set(r.id+"-right",high);
  for(const side of ["low","high"]){const v=b.chosen[side],c=reconstruct(r,v.tree),m=metrics(c);for(const k of ["lines","depth","shape","maxNodes","maxFormulaDepth","totalNodes","bindingNodes","axioms","reusedDerived"])ok(eq(m[k],v.metrics[k]),"balanced metric "+r.id+" "+k);rows.push({id:side==="low"?low:high,source:"chain_depth",family:"chain_association",goal:r.goal,certificate:c,lineage:side==="low"?[high]:[]})}
  chainPairs.push({id:r.id,low,high})
 }
 for(const r of forkManifest.records){const c=H.certificate(r.program);ok(eq(H.verify(c),{formula:r.goal}),"fork replay");rows.push({id:r.id,source:"fork_join",family:"fork_join_B005",goal:r.goal,certificate:c,sourceId:r.sourceId})}
 ok(rows.length===635,"updated pool count");const index=new Map(rows.map((r,i)=>[r.id,i]));ok(index.size===635,"duplicate ID");
 const newCorr=auditFollowupCorrelation(rows,546),parent=rows.map((_,i)=>i);
 function find(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i}
 function join(ids){const ii=ids.map(id=>{ok(index.has(id),"lineage missing "+id);return index.get(id)});for(const i of ii.slice(1)){const a=find(ii[0]),b=find(i);if(a!==b)parent[Math.max(a,b)]=Math.min(a,b)}}
 for(const c of newCorr.motifConservativeClusters)join(c.ids);
 for(const c of historical.motifConservativeClusters)join(c.ids.map(id=>oldToNew.get(id)??id));
 join(rows.filter(r=>r.source==="direct_dag").map(r=>r.id));join(rows.filter(r=>r.source==="fork_join").map(r=>r.id));
 const comps=new Map();for(const [i,r] of rows.entries()){const k=find(i);if(!comps.has(k))comps.set(k,[]);comps.get(k).push(r.id)}
 const groups=[...comps.values()].sort((a,b)=>b.length-a.length||a[0].localeCompare(b[0])).map((ids,i)=>({id:"public-group-"+String(i+1).padStart(2,"0"),ids})),groupBy=new Map(groups.flatMap(g=>g.ids.map(id=>[id,g.id])));
 function compact(c){const used=new Set();function visit(i){if(used.has(i))return;used.add(i);const a=c.steps[i].action;if(a.op==="MP"){visit(a.p);visit(a.q)}}visit(c.steps.length-1);const map=new Map(),seen=new Map(),p=[];for(const [i,s] of c.steps.entries())if(used.has(i)){const a=s.action,b=a.op==="MP"?mp(map.get(a.p),map.get(a.q)):{op:"AX",axiom:a.axiom,subst:Object.fromEntries(Object.entries(a.subst).sort(([x],[y])=>x.localeCompare(y)))},k=J(b);if(!seen.has(k)){seen.set(k,p.length);p.push(b)}map.set(i,seen.get(k))}ok(map.get(c.steps.length-1)===p.length-1,"compact root");const out=H.certificate(p);ok(eq(H.verify(out),H.verify(c)),"compact endpoint");return out}
 const by=new Map(rows.map(r=>[r.id,r])),compactBy=new Map(),mBy=new Map();
 for(const r of rows){const c=originalIds.has(r.id)||r.source==="direct_dag"?compact(r.certificate):r.certificate;compactBy.set(r.id,c);mBy.set(r.id,metrics(c))}
 const t2=[];for(const g of groups){const choices=g.ids.filter(id=>originalIds.has(id)||by.get(id).source==="direct_dag").filter(id=>{const m=mBy.get(id);return m.lines<=73&&m.depth<=18&&m.maxNodes<=1157}).sort((a,b)=>mBy.get(a).lines-mBy.get(b).lines||a.localeCompare(b));if(choices.length)t2.push({id:choices[0],group:g.id,eligible:choices.length})}
 const panelPairs={T1:[],T2:t2,"T3-L":difficulty.pairs["T3-L"],"T3-D":chainPairs,"T3-F":[],"T3-J":difficulty.pairs["T3-J"],reuse:forkManifest.records.map(r=>({id:r.id,sourceId:r.sourceId}))};
 for(const v of difficulty.variants)if(keepNew.has(v.id))panelPairs[v.panel].push({base:v.parent,challenge:v.id});
 const selected=new Map();function mark(id,panel){ok(by.has(id),"unknown selected "+id);if(!selected.has(id))selected.set(id,new Set());selected.get(id).add(panel)}
 for(const [panel,rr] of Object.entries(panelPairs))for(const r of rr)for(const k of ["id","base","challenge","low","high"])if(r[k]&&by.has(r[k]))mark(r[k],panel);
 const candidates=[...selected].map(([id,panels])=>{const r=by.get(id),c=compactBy.get(id),m=mBy.get(id),goal=H.verify(c).formula;ok(eq(goal,r.goal),"selected goal");const contains=(t,g)=>eq(t,g)||t[0]!=="v"&&t.slice(1).some(x=>contains(x,g));const copy=c.steps.at(-1).action.op!=="MP"||c.steps.slice(0,-1).some(s=>eq(s.judgement.formula,goal))||c.steps.some(s=>s.action.op==="AX"&&Object.values(s.action.subst).some(t=>contains(t,goal)));ok(!copy,"selected copy "+id);return {id,family:r.family,source:r.source,group:groupBy.get(id),panels:[...panels],goal,metrics:m,sourceId:r.sourceId??null,certificate:c}});
 // Preserve previous group assignments even if a new graph removes an old edge.
 // Variants and matched pairs stay together in public diagnosis; not a split or iid count.
 const strip=({certificate,...r})=>r;
 return {bank,alts,candidates,manifest:{summary:{historicalPrograms:629,updatedPrograms:rows.length,oldMotifGroups:historical.motifConservativeClusters.length,recomputedMotifGroups:newCorr.motifConservativeClusters.length,finalConservativeGroups:groups.length,largest:groups[0].ids.length,selectedPrograms:candidates.length,selectedGroups:new Set(candidates.map(r=>r.group)).size,T2Representatives:t2.length,T2Groups:new Set(t2.map(r=>r.group)).size,panelUnits:Object.fromEntries(Object.entries(panelPairs).map(([k,v])=>[k,v.length]))},groups,panelPairs,selected:candidates.map(strip),notes:["Replaced 48 historical chain programs by rebalanced 48 (same targets and old group links); added six B005-derived fork programs. No new search generation. Recomputed subtree correlations, unioned all prior motif groups, and merged the direct-DAG and fork motifs conservatively. Group counts are not independent theorem families.","Selected programs compacted exactly where original A8.5 matching used compact DAGs; T2 uses <=73 lines <=18 depth <=1157 max nodes and shortest representative per updated group, not a matched train comparison.","All selected public diagnostics remain quarantined from training and independent confirmation. A separate actual training/benchmark exposure audit decides which support a restricted T2 structural claim."]}
 }
}
