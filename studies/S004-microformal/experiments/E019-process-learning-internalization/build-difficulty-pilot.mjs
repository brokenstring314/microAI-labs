// A8.4/5 public pilot. No claims of sealed or independent rows.
// All proof transformations are verified by the original E013 kernel.
export function buildDifficultyPilot(rows, systems, compile, oldClusters) {
 const H=compile(systems().hilbert,{maxNodes:4096,maxDepth:128,maxLines:4096});
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(x,m)=>{if(!x)throw Error(m)};
 const nodes=t=>t[0]==="v"?1:1+t.slice(1).reduce((n,x)=>n+nodes(x),0);
 const depth=t=>t[0]==="v"||t.length===1?0:1+Math.max(...t.slice(1).map(depth));
 const walk=(t,f)=>{f(t);if(t[0]!=="v")t.slice(1).forEach(x=>walk(x,f))};
 const atoms=t=>{let s=new Set();walk(t,x=>{if(x[0]==="v")s.add(x[1])});return s};
 const alpha=t=>{let m=new Map();function f(x){if(x[0]==="v"){if(!m.has(x[1]))m.set(x[1],m.size);return ["v","a"+m.get(x[1])]}return [x[0],...x.slice(1).map(f)]}return J(f(t))};
 const contains=(t,g)=>eq(t,g)||t[0]!=="v"&&t.slice(1).some(x=>contains(x,g));
 const shortcut=(c,g)=>c.steps.at(-1).action.op!=="MP"||c.steps.slice(0,-1).some(s=>eq(s.judgement.formula,g))||c.steps.some(s=>s.action.op==="AX"&&Object.values(s.action.subst).some(x=>contains(x,g)));
 const canon=a=>a.op==="AX"?{op:"AX",axiom:a.axiom,subst:Object.fromEntries(Object.entries(a.subst).sort(([a],[b])=>a.localeCompare(b)))}:a;
 function compact(c){
  const used=new Set();function visit(i){if(used.has(i))return;used.add(i);const a=c.steps[i].action;if(a.op==="MP"){visit(a.p);visit(a.q)}}
  visit(c.steps.length-1);const map=new Map(),seen=new Map(),out=[];
  for(let i=0;i<c.steps.length;i++)if(used.has(i)){const a=c.steps[i].action,b=a.op==="MP"?{op:"MP",p:map.get(a.p),q:map.get(a.q)}:canon(a),k=J(b);if(!seen.has(k)){seen.set(k,out.length);out.push(b)}map.set(i,seen.get(k))}
  ok(map.get(c.steps.length-1)===out.length-1,"compact final duplicate");const d=H.certificate(out);
  ok(eq(H.verify(d),H.verify(c)),"compact endpoint");return d
 }
 function metrics(c){let ds=[],refs=Array(c.steps.length).fill(0),a=[0,0,0],vs=new Set(),maxNodes=0,maxFormulaDepth=0;
  for(const [i,s] of c.steps.entries()){const t=s.judgement.formula,x=s.action;maxNodes=Math.max(maxNodes,nodes(t));maxFormulaDepth=Math.max(maxFormulaDepth,depth(t));for(const v of atoms(t))vs.add(v);if(x.op==="AX"){a[Number(x.axiom.slice(2))-1]++;ds.push(0)}else{refs[x.p]++;refs[x.q]++;ds.push(1+Math.max(ds[x.p],ds[x.q]))}}
  let ax=a.reduce((x,y)=>x+y,0),goal=c.steps.at(-1).judgement.formula;return {lines:c.steps.length,depth:ds.at(-1),maxNodes,maxFormulaDepth,atoms:vs.size,goalNodes:nodes(goal),axioms:a,axiomShares:a.map(n=>n/ax),reusedDerived:refs.filter((n,i)=>n>1&&c.steps[i].action.op==="MP").length}
 }
 const bin=m=>m.lines>73?(m.depth>18?"long_deep":"long"):(m.depth>18?"deep":"structural");
 const cluster=new Map();oldClusters.forEach((c,i)=>c.ids.forEach(id=>{ok(!cluster.has(id),"duplicate cluster id");cluster.set(id,i+1)}));
 const all=[],controls=[],variants=[],rejected={copy:0,bounds:0,noContrast:0,duplicate:0},seenGoals=new Set(rows.map(r=>alpha(r.goal)));
 for(const r of rows){
  ok(cluster.has(r.id),"unknown cluster "+r.id);ok(eq(H.verify(r.certificate),{formula:r.goal}),"original certificate "+r.id);
  const c=compact(r.certificate),raw=metrics(r.certificate),m=metrics(c);
  ok(!shortcut(c,r.goal),"compaction shortcut "+r.id);
  const row={id:r.id,source:r.source,family:r.family,cluster:cluster.get(r.id),goal:r.goal,raw,compact:m};
  all.push({row,c});
  if(raw.lines>m.lines)controls.push({id:r.id,raw:raw.lines,compact:m.lines,depth:m.depth,rawDepth:raw.depth,rawReuse:raw.reusedDerived,compactReuse:m.reusedDerived,rawAxioms:raw.axioms,compactAxioms:m.axioms,rawMaxNodes:raw.maxNodes,compactMaxNodes:m.maxNodes,crosses73:raw.lines>73&&m.lines<=73});
 }
 function substProof(c,atom,replacement){function sub(t){return t[0]==="v"?t[1]===atom?replacement:t:[t[0],...t.slice(1).map(sub)]}const out=H.certificate(c.steps.map(s=>s.action.op==="MP"?s.action:{...s.action,subst:Object.fromEntries(Object.entries(s.action.subst).map(([k,v])=>[k,sub(v)]))}));ok(eq(H.verify(out),{formula:sub(c.steps.at(-1).judgement.formula)}),"substitution endpoint");return out}
 // One baseline per (source, family, existing conservative component), not iid.
 const usedFamilies=new Set(), bases=all.filter(x=>bin(x.row.compact)==="structural").sort((a,b)=>a.row.compact.lines-b.row.compact.lines||a.row.id.localeCompare(b.row.id));
 const variantAttempts={T1:0,"T3-F":0};
 for(const {row,c} of bases){
  let key=row.source+"|"+row.family+"|"+row.cluster;if(usedFamilies.has(key))continue;usedFamilies.add(key);
  const vars=[...atoms(row.goal)].sort(),m=row.compact;
  for(const panel of ["T1","T3-F"]){variantAttempts[panel]++;let chosen=null;
   for(const atom of vars){let replacement=["v",atom];
    for(let k=1;k<=(panel==="T1"?1:10);k++){replacement=["imp",replacement,replacement];let d;
     try{d=substProof(c,atom,replacement)}catch(e){if(/bound|limit|node|depth|size/i.test(String(e))){rejected.bounds++;break}throw e}
     const g=d.steps.at(-1).judgement.formula,v=metrics(d);
     if(shortcut(d,g)){rejected.copy++;continue}
     if(v.lines!==m.lines||v.depth!==m.depth||v.atoms!==m.atoms||!eq(v.axioms,m.axioms)||v.reusedDerived!==m.reusedDerived)throw Error("non-formula contrast");
     const good=panel==="T1"?v.maxNodes/m.maxNodes<=1.25&&v.goalNodes/m.goalNodes<=1.25&&v.maxNodes<=1157:v.maxNodes>1157&&v.maxNodes/m.maxNodes>=2;
     if(!good)continue;const ag=alpha(g);if(seenGoals.has(ag)){rejected.duplicate++;continue}
     chosen={id:"a85-"+panel.toLowerCase()+"-"+row.id,parent:row.id,panel,source:row.source,family:row.family,cluster:row.cluster,atom,replacement,goal:g,metrics:v,baseMetrics:m,certificate:d};break
    }if(chosen)break
   }
   if(chosen){seenGoals.add(alpha(chosen.goal));variants.push(chosen)}else rejected.noContrast++;
  }
 }
 const ratio=(a,b)=>Math.max(a,b)/Math.max(1,Math.min(a,b));
 // Match on actual compact DAG, not raw tree. No silent tolerance relaxation.
 const limits={maxNodesRatio:1.5,goalNodesRatio:1.5,maxFormulaDepthDelta:2,atomsDelta:2,axiomShareDelta:0.12,depthDeltaL:2,lineDeltaD:12,lineRatioD:1.2,minLengthRatioL:1.25,minDepthDeltaD:3,capPerClusterPair:4};
 function common(a,b){return a.source===b.source&&ratio(a.compact.maxNodes,b.compact.maxNodes)<=limits.maxNodesRatio&&ratio(a.compact.goalNodes,b.compact.goalNodes)<=limits.goalNodesRatio&&Math.abs(a.compact.maxFormulaDepth-b.compact.maxFormulaDepth)<=limits.maxFormulaDepthDelta&&Math.abs(a.compact.atoms-b.compact.atoms)<=limits.atomsDelta&&a.compact.axiomShares.every((x,i)=>Math.abs(x-b.compact.axiomShares[i])<=limits.axiomShareDelta)&&(a.compact.reusedDerived>0)===(b.compact.reusedDerived>0)}
 const baseline=all.map(x=>x.row).filter(r=>bin(r.compact)==="structural"),pairs={},feasible={};
 for(const panel of ["T3-L","T3-D","T3-J"]){let edges=[];
  for(const a of baseline)for(const {row:b} of all){let x=a.compact,y=b.compact,k=bin(y);if(!common(a,b))continue;
   if(panel==="T3-L"&&(k!=="long"||Math.abs(x.depth-y.depth)>limits.depthDeltaL||y.lines/x.lines<limits.minLengthRatioL))continue;
   if(panel==="T3-D"&&(k!=="deep"||Math.abs(x.lines-y.lines)>limits.lineDeltaD||ratio(x.lines,y.lines)>limits.lineRatioD||y.depth-x.depth<limits.minDepthDeltaD))continue;
   if(panel==="T3-J"&&k!=="long_deep")continue;
   let cost=Math.abs(Math.log(x.maxNodes/y.maxNodes))+Math.abs(Math.log(x.goalNodes/y.goalNodes))+Math.abs(x.maxFormulaDepth-y.maxFormulaDepth)/4+Math.abs(x.atoms-y.atoms)/4+x.axiomShares.reduce((s,v,i)=>s+Math.abs(v-y.axiomShares[i]),0)+Number(a.family!==b.family)+ (panel==="T3-L"?Math.abs(x.depth-y.depth)/3:panel==="T3-D"?Math.abs(x.lines-y.lines)/12:0);
   edges.push({base:a.id,challenge:b.id,baseCluster:a.cluster,challengeCluster:b.cluster,source:a.source,sameFamily:a.family===b.family,cost:+cost.toFixed(6)})
  }
  edges.sort((a,b)=>a.cost-b.cost||a.base.localeCompare(b.base)||a.challenge.localeCompare(b.challenge));
  const used=new Set(),counts=new Map(),selected=[];
  for(const e of edges){const k=[e.baseCluster,e.challengeCluster].sort((a,b)=>a-b).join(":");if(used.has(e.base)||used.has(e.challenge)||(counts.get(k)??0)>=limits.capPerClusterPair)continue;used.add(e.base);used.add(e.challenge);counts.set(k,(counts.get(k)??0)+1);selected.push(e)}
  pairs[panel]=selected;feasible[panel]={edges:edges.length,uniqueBase:new Set(edges.map(e=>e.base)).size,uniqueChallenge:new Set(edges.map(e=>e.challenge)).size,selected:selected.length,clusterPairs:counts.size,sameFamily:selected.filter(e=>e.sameFamily).length}
 }
 // T2 preliminary candidates: one representative per old conservative cluster,
 // only within the training length/depth boundary. Not a matched train comparison.
 const reps=new Map();for(const r of baseline.sort((a,b)=>a.compact.lines-b.compact.lines||a.id.localeCompare(b.id)))if(!reps.has(r.cluster))reps.set(r.cluster,r.id);
 function counts(k){let s={structural:0,long:0,deep:0,long_deep:0};for(const {row} of all)s[bin(row[k])]++;return s}
 return {summary:{status:"public_pilot_not_frozen",originalRows:rows.length,verifiedOriginal:rows.length,verifiedCompact:rows.length,rawBins:counts("raw"),compactBins:counts("compact"),shortened:controls.length,lengthCrossing:controls.filter(r=>r.crosses73).length,rawLines:all.reduce((n,x)=>n+x.row.raw.lines,0),compactLines:all.reduce((n,x)=>n+x.row.compact.lines,0),oldComponents:oldClusters.length,limits,feasible,T2Representatives:reps.size,variantAttempts,variantCounts:Object.fromEntries(["T1","T3-F"].map(p=>[p,variants.filter(v=>v.panel===p).length])),variantRejected:rejected,notes:["Exact action/dependency hash-cons and root reachability; not shortest proof.","Old large-subtree components inherited as conservative grouping, no new independence claim.","Same-source matching, greedy no within-panel row reuse, capped component-pair representation; not maximum matching or iid. Across panels overlap allowed and must be reported.","T1/T3-F use public held-out program parents, not deliberately familiar training skeletons; new instances are quarantined until exposure audit. T2 is a candidate representative list only."]},rows:all.map(x=>x.row),controls,pairs,T2:[...reps.values()],variants};
}
