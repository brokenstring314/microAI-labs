function auditIndependence(bank,alts,errors,cf,buildScale,systems,compile,b005,benchmark,{maxScale=16000,phase="all"}={}){
 const J=JSON.stringify,ok=(x,m)=>{if(!x)throw Error(m)},eq=(a,b)=>J(a)===J(b),parts=["train","dev","ood"],terms=[],ids=new Map(),size=[];
 function intern(k,t,n){if(ids.has(k))return ids.get(k);const id=terms.length;ids.set(k,id);terms.push(t);size.push(n);return id}
 function ground(t){return Array.isArray(t)&&(t[0]==="v"&&t.length===2&&typeof t[1]==="string"||t[0]==="bot"&&t.length===1||t[0]==="imp"&&t.length===3&&ground(t[1])&&ground(t[2]))}
 function term(t){if(t[0]==="v")return intern("v:"+t[1],t,1);if(t[0]==="bot")return intern("bot",t,1);ok(t[0]==="imp","not ground Hilbert formula");const a=term(t[1]),b=term(t[2]);return intern("i:"+a+":"+b,["imp",a,b],1+size[a]+size[b])}
 function norm(t,m=new Map()){if(t[0]==="v"){if(!m.has(t[1]))m.set(t[1],m.size);return ["v","a"+m.get(t[1])]}return [t[0],...t.slice(1).map(x=>norm(x,m))]}
 const alpha=t=>term(norm(t));
 function match(p,t,m){if(size[p]>size[t])return false;const a=terms[p],b=terms[t];if(a[0]==="v"){if(m.has(p))return m.get(p)===t;m.set(p,t);return true}return a[0]===b[0]&&(a[0]==="bot"||(match(a[1],b[1],m)&&match(a[2],b[2],m)))}
 const instance=(a,b)=>match(a,b,new Map());
 function canonical(program){const visited=new Map(),actions=[],dag=[],udag=[],trees=[],bind=[],m=new Map();let reuse=0;
  function visit(i){if(visited.has(i)){reuse++;return visited.get(i)}const a=program[i];ok(a,"invalid index");let x,y;if(a.op==="MP"){x=visit(a.q);y=visit(a.p)}const z=actions.length;visited.set(i,z);
   if(a.op==="MP"){actions.push({op:"MP",p:y,q:x});dag.push(["MP",x,y]);udag.push(["MP",x,y]);trees.push("D"+trees[x]+trees[y])}
   else{ok(a.op==="AX","non Hilbert action");const subst=Object.fromEntries(Object.keys(a.subst).sort().map(k=>[k,a.subst[k]]));actions.push({op:"AX",axiom:a.axiom,subst});dag.push([a.axiom]);udag.push(["AX"]);trees.push(a.axiom.at(-1));for(const t of Object.values(subst))bind.push(term(norm(t,m)))}return z}
  visit(program.length-1);const am=new Map(),aa=actions.map(a=>a.op==="MP"?a:{...a,subst:Object.fromEntries(Object.entries(a.subst).map(([k,t])=>[k,norm(t,am)]))});
  return {exact:J(actions),alpha:J(aa),dag:J(dag),udag:J(udag),tree:trees.at(-1),shape:trees.at(-1).replace(/[123]/g,"A"),bind,subtrees:[...new Set(trees.slice(0,-1).filter(t=>t.startsWith("D")))],reuse}
 }
 function programInstance(a,b){if(a.dag!==b.dag||a.bind.length!==b.bind.length)return false;const m=new Map();return a.bind.every((x,i)=>match(x,b.bind[i],m))}
 function push(m,k,v){if(!m.has(k))m.set(k,[]);m.get(k).push(v)}
 function digest(s){let a=2166136261,b=0x9e3779b9;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619)>>>0;b=Math.imul(b^s.charCodeAt(i),0x85ebca6b)>>>0}return a.toString(16).padStart(8,"0")+b.toString(16).padStart(8,"0")}
 const base=[...bank.records,...alts.records],idx=new Map(base.map((x,i)=>[x.id,i])),groups=new Map();for(const g of alts.splitGroups)for(const id of g.ids)groups.set(id,g.group_id);
 const contains=(t,x)=>eq(t,x)||t[0]!=="v"&&t.slice(1).some(y=>contains(y,x));
 const recs=base.map(r=>{const ss=r.teacher.certificate.steps,g=r.teacher.endpoint,diag=ss.at(-1).action.op!=="MP"||ss.slice(0,-1).some(s=>eq(s.judgement.formula,g))||ss.some(s=>s.action.op==="AX"&&Object.values(s.action.subst).some(t=>contains(t,g)));
  return {id:r.id,group:groups.get(r.id),ep:alpha(g),raw:term(g),c:canonical(ss.map(x=>x.action)),diag,family:r.metadata.origin==="native"?"native:"+r.metadata.family:["shared_direct","contraction_lemma"].includes(r.metadata.kind)?"constructed-contraction":null}
 });
 const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;return h};
 const ood=new Set(base.filter((r,i)=>!recs[i].diag&&(r.metadata.lines>39||(r.metadata.proofDepth??r.metadata.depth)>=17)).map(r=>groups.get(r.id)));
 const groupPart=new Map(alts.splitGroups.map(g=>[g.group_id,ood.has(g.group_id)?"ood":hash("a6-dev:"+g.group_id)%10===0?"dev":"train"]));for(const r of recs)r.partition=groupPart.get(r.group);
 const splits=Object.fromEntries(parts.map(p=>[p,[]])),inter=Object.fromEntries(parts.map(p=>[p,new Set()])),needScale=phase==="all"||phase==="scale"||phase.startsWith("benchmark");
 const scale=needScale?buildScale(bank,alts,systems,compile,{maxScale,emit(row){const m=row.metadata,goal=row.V0.endpoint.formula,p=m.split;for(const s of row.V1.process)inter[p].add(alpha(s.formula));splits[p].push({id:row.id,parent:m.parent,group:m.group,ep:alpha(goal),raw:term(goal),c:canonical(row.observation.program),lines:row.observation.program.length,bucket:m.bucket})}}):null;
 if(scale){ok(scale.summary.audit.kernelFailures===0,"A6 replay failure");ok(maxScale!==16000||scale.summary.fingerprintFNV1a32==="a88a441a","A6 fingerprint drift");ok(scale.groupManifest.every(g=>groupPart.get(g.group)===g.partition),"partition reconstruction mismatch")}
 function compare(A,B){const S=(xs,f)=>new Set(xs.map(f)),count=(f,s)=>A.filter(x=>s.has(f(x))).length,intersection=(a,b)=>[...a].filter(x=>b.has(x)).length;
  const bEp=S(B,x=>x.ep),bByDag=new Map();for(const y of B)push(bByDag,y.c.dag,y);
  const memo=new Map(),hitB=new Set();let forward=0,reverse=0,nonalpha=0,any=0,pf=0,pr=0,pn=0,pa=0;
  for(const x of A){let v=memo.get(x.ep);if(!v){v={f:false,r:false,n:false};for(const y of bEp){const f=instance(x.ep,y),r=instance(y,x.ep);if(f||r){v.f||=f;v.r||=r;v.n||=x.ep!==y;hitB.add(y)}}memo.set(x.ep,v)}forward+=+v.f;reverse+=+v.r;nonalpha+=+v.n;any+=+(v.f||v.r);
   let f=false,r=false,n=false;for(const y of bByDag.get(x.c.dag)??[]){const a=programInstance(x.c,y.c),b=programInstance(y.c,x.c);if(a||b){f||=a;r||=b;n||=x.c.alpha!==y.c.alpha}}pf+=+f;pr+=+r;pn+=+n;pa+=+(f||r)
  }
  const metrics={A:A.length,B:B.length,exactEndpointRowsA:count(x=>x.raw,S(B,x=>x.raw)),alphaEndpointRowsA:count(x=>x.ep,bEp),endpointInstanceForwardRowsA:forward,endpointInstanceReverseRowsA:reverse,endpointNonAlphaInstanceRowsA:nonalpha,endpointAnyInstanceRowsA:any,distinctEndpointInstancesBHit:hitB.size,programInstanceForwardRowsA:pf,programInstanceReverseRowsA:pr,programNonAlphaInstanceRowsA:pn,programAnyInstanceRowsA:pa};
  for(const k of ["exact","alpha","dag","udag","tree","shape"])metrics[k+"ProgramOrStructureRowsA"]=count(x=>x.c[k],S(B,x=>x.c[k]));
  const sA=new Set(A.flatMap(x=>x.c.subtrees)),sB=new Set(B.flatMap(x=>x.c.subtrees));metrics.sharedProperLabeledSubtrees=intersection(sA,sB);metrics.sharedProperUnlabeledSubtrees=intersection(new Set([...sA].map(t=>t.replace(/[123]/g,"A"))),new Set([...sB].map(t=>t.replace(/[123]/g,"A"))));return metrics
 }
 const splitAudit={};if(phase==="all"||phase==="scale")for(const [a,b] of [["train","dev"],["train","ood"],["dev","ood"]]){const x=compare(splits[a],splits[b]);x.sharedAlphaIntermediateFormulas=[...inter[a]].filter(t=>inter[b].has(t)).length;x.distinctIntermediatesA=inter[a].size;x.distinctIntermediatesB=inter[b].size;splitAudit[a+"_"+b]=x}
 if(phase==="scale")return {summary:{phase,source:{rows:parts.reduce((n,p)=>n+splits[p].length,0),fingerprint:scale.summary.fingerprintFNV1a32},splitAudit}};
 // Group connectivity at increasing stringency.
 const parent=recs.map((_,i)=>i);function find(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i}function union(i,j){i=find(i);j=find(j);if(i!==j)parent[Math.max(i,j)]=Math.min(i,j)}
 function joinBy(fn){const m=new Map();for(const [i,r] of recs.entries()){const k=fn(r);if(k==null)continue;if(m.has(k))union(i,m.get(k));else m.set(k,i)}}
 function comps(){const m=new Map();for(const [i,r] of recs.entries())push(m,find(i),r);return [...m.values()].sort((a,b)=>b.length-a.length)}
 function describe(){const c=comps(),mixed=c.filter(a=>new Set(a.map(x=>x.partition)).size>1);return {components:c.length,largest:c[0].length,largestCore:c[0].filter(x=>!x.diag).length,largestByPartition:Object.fromEntries(parts.map(p=>[p,c[0].filter(x=>x.partition===p).length])),mixedComponents:mixed.length,recordsInMixedComponents:mixed.reduce((n,a)=>n+a.length,0),coreInMixedComponents:mixed.reduce((n,a)=>n+a.filter(x=>!x.diag).length,0),largest15:c.slice(0,15).map(a=>a.length)}}
 let graph={},strictGroups=[];if(phase==="all"||phase==="groups"){joinBy(x=>x.group);graph={lineage:describe()};joinBy(x=>x.family);graph.plusKnownFamilies=describe();joinBy(x=>x.c.shape);graph.plusUnlabeledTree=describe();
 let coreEdges=0,diagEdges=0;for(let i=0;i<recs.length;i++)for(let j=0;j<i;j++)if(!recs[i].diag&&!recs[j].diag&&(instance(recs[i].ep,recs[j].ep)||instance(recs[j].ep,recs[i].ep))){coreEdges++;union(i,j)}
 graph.plusCoreEndpointInstances=describe();
 for(let i=0;i<recs.length;i++)for(let j=0;j<i;j++)if((recs[i].diag||recs[j].diag)&&(instance(recs[i].ep,recs[j].ep)||instance(recs[j].ep,recs[i].ep))){diagEdges++;union(i,j)}
 graph.plusAllEndpointInstances=describe();graph.edgeCounts={coreEndpointInstancePairs:coreEdges,additionalDiagnosticEndpointPairs:diagEdges};
 strictGroups=comps().map(c=>c.map(x=>x.id));}
 if(phase==="groups")return {summary:{phase,strictGrouping:graph,source:{base:recs.length,core:recs.filter(x=>!x.diag).length}},strictGroups};
 // Historical benchmarks: ground formula targets, source proof endpoints, and full witness program comparisons.
 function walk(x,out){if(ground(x)){out.push(x);return}if(Array.isArray(x))for(const y of x)walk(y,out);else if(x&&typeof x==="object")for(const y of Object.values(x))walk(y,out)}
 function bench(rows,proofs,tag){const target=new Set(),raw=new Set(),context=new Set(),programs=new Map(),byType={};
  function targetAdd(t,type){if(!ground(t))return;target.add(alpha(t));raw.add(term(t));(byType[type]??=new Set()).add(alpha(t))}
  for(const x of rows){const o=x.observation??x,l=x.label??{},type=x.type??(x.certificate?"derive":"countermodel");for(const t of [o.goal,o.term,o.target?.formula,o.goalA?.formula,o.goalB?.formula,l.judgement?.formula,o.edit?.judgement?.formula])targetAdd(t,type);
   const refs=[l.proofRef,o.prefixRef,o.certificateRef].filter(Boolean),certs=x.certificate?[x.certificate]:[...new Set(refs)].map(id=>proofs[id].certificate);
   for(const c of certs){const g=c.steps.at(-1).judgement.formula;targetAdd(g,"source_proof_endpoint");const sig=canonical(c.steps.map(s=>s.action));programs.set(sig.alpha,{id:tag+"-"+programs.size,ep:alpha(g),raw:term(g),c:sig});for(const s of c.steps)context.add(alpha(s.judgement.formula))}
   const visible=[];walk(o,visible);for(const t of visible)context.add(alpha(t));
  }return {target,raw,context,programs:[...programs.values()],byType,rows:rows.length}
 }
 const B5=phase==="all"||phase==="benchmark5"?bench(b005,{},"B005"):null,B6=phase==="all"||phase==="benchmark6"?bench(benchmark.tasks.filter(t=>t.family==="H"),benchmark.proofs,"B006"):null;
 function benchmarkCompare(A,B){const memo=new Map();let any=0,fwd=0,rev=0;for(const x of A){let v=memo.get(x.ep);if(!v){let f=false,r=false;for(const y of B.target){f||=instance(x.ep,y);r||=instance(y,x.ep);if(f&&r)break}v={f,r};memo.set(x.ep,v)}any+=+(v.f||v.r);fwd+=+v.f;rev+=+v.r}
  const c=compare(A,B.programs);const witnessTargets=new Set(B.programs.map(x=>x.ep));return {positiveWitnessEndpointAlphaRows:A.filter(x=>witnessTargets.has(x.ep)).length,positiveWitnessEndpointInstanceRows:c.endpointAnyInstanceRowsA,positiveWitnessEndpointNonAlphaInstanceRows:c.endpointNonAlphaInstanceRowsA,positiveWitnessEndpointInstanceForwardRows:c.endpointInstanceForwardRowsA,positiveWitnessEndpointInstanceReverseRows:c.endpointInstanceReverseRowsA,benchmarkRows:B.rows,distinctAlphaTargets:B.target.size,distinctWitnessPrograms:B.programs.length,distinctContextFormulas:B.context.size,exactEndpointRows:A.filter(x=>B.raw.has(x.raw)).length,alphaEndpointRows:A.filter(x=>B.target.has(x.ep)).length,endpointInstanceAnyRows:any,endpointInstanceForwardRows:fwd,endpointInstanceReverseRows:rev,endpointOccursInContextRows:A.filter(x=>B.context.has(x.ep)).length,alphaWitnessProgramRows:c.alphaProgramOrStructureRowsA,witnessProgramNonAlphaInstanceRows:c.programNonAlphaInstanceRowsA,witnessLabeledTreeRows:c.treeProgramOrStructureRowsA,witnessUnlabeledTreeRows:c.shapeProgramOrStructureRowsA,sharedProperLabeledSubtrees:c.sharedProperLabeledSubtrees,alphaEndpointRowsByTaskType:Object.fromEntries(Object.entries(B.byType).map(([k,s])=>[k,A.filter(x=>s.has(x.ep)).length]))}
 }
 const historicalBenchmarks={};for(const [k,B] of [["B005",B5],["B006",B6]])if(B)historicalBenchmarks[k]=Object.fromEntries(parts.map(p=>[p,benchmarkCompare(splits[p],B)]));
 if(phase.startsWith("benchmark"))return {summary:{phase,source:{rows:parts.reduce((n,p)=>n+splits[p].length,0),fingerprint:scale.summary.fingerprintFNV1a32},historicalBenchmarks}};
 // Exact and alpha-normalized auxiliary comparisons with hash indexing and full equality on every hash hit.
 function normObject(x,m=new Map()){if(Array.isArray(x)){if(x[0]==="v")return norm(x,m);return x.map(y=>normObject(y,m))}if(x&&typeof x==="object")return Object.fromEntries(Object.keys(x).sort().map(k=>[k,normObject(x[k],m)]));return x}
 function auxiliaryAudit(items,materialize,counts){const exact=new Map(),al=new Map(),stats={rows:0,byPartition:counts,crossExactObservations:0,crossAlphaObservations:0,exactLabelConflicts:0,duplicateExactRows:0,hashCollisions:0};
  for(const it of items){const {o,label,part}=materialize(it);stats.rows++;stats.byPartition[part]++;for(const [kind,map] of [["exact",exact],["alpha",al]]){const text=J(kind==="alpha"?normObject(o):o),key=digest(text),list=map.get(key)??[];let hit=null;
    for(const v of list){const prev=materialize(v),other=J(kind==="alpha"?normObject(prev.o):prev.o);if(other===text){hit=prev;break}stats.hashCollisions++}
    if(hit){if(hit.part!==part)stats[kind==="exact"?"crossExactObservations":"crossAlphaObservations"]++;if(kind==="exact"){stats.duplicateExactRows++;if(!eq(hit.label,label))stats.exactLabelConflicts++}}
    else push(map,key,it)
   }
  }return stats
 }
 const pairItems=errors.pairs.flatMap(p=>[{p,valid:true},{p,valid:false}]),parentPart=id=>groupPart.get(groups.get(id)),a3=auxiliaryAudit(pairItems,({p,valid})=>{const m=errors.materialize(p);return {o:{goal:m.goal,steps:valid?m.positive:m.negative},label:valid,part:parentPart(p.parent)}},{train:0,dev:0,ood:0});
 a3.crossPairLineage=errors.pairs.filter(p=>new Set(p.lineage.map(parentPart)).size!==1).length;
 const cfPart=r=>r.metadata.lineage.length?parentPart(r.metadata.lineage[0]):"quarantine",byCF=new Map(cf.records.map(r=>[r.id,r])),a4=auxiliaryAudit(cf.records,r=>({o:r.observation,label:r.teacher,part:cfPart(r)}),{train:0,dev:0,ood:0,quarantine:0});
 a4.crossPanelLineage=cf.panels.filter(p=>new Set(p.members.map(id=>cfPart(byCF.get(id)))).size!==1).length;
 // Non-neural shortcut baselines: no hidden teacher information.
 let validCorrect=0,invalidCorrect=0,both=0;for(const p of errors.pairs){const m=errors.materialize(p),a=eq(m.positive.at(-1).judgement.formula,m.goal),b=eq(m.negative.at(-1).judgement.formula,m.goal);validCorrect+=+a;invalidCorrect+=+!b;both+=+(a&&!b)}
 const go=cf.records.filter(r=>r.observation.task==="goal_conditioned_mp"),reach=go.filter(r=>r.teacher.reachableInOneMP),prem=cf.records.filter(r=>r.observation.task==="premise_entailment");
 const shortcutBaselines={A3EndpointEquality:{rows:pairItems.length,correct:validCorrect+invalidCorrect,validCorrect,invalidCorrect,bothCorrectPairs:both,pairs:errors.pairs.length},A4AlwaysReachable:{rows:go.length,correct:reach.length},A4FixedLastImplication:{reachableRows:reach.length,correctReference:reach.filter(r=>r.teacher.legalGoalActions.some(a=>a.q===r.observation.prefix.length-1)).length},A4AlwaysEntailed:{rows:prem.length,correct:prem.filter(r=>r.teacher.entailed).length}};
 if(phase==="auxiliary")return {summary:{phase,auxiliary:{A3:a3,A4:a4},shortcutBaselines}};
 function termArray(id){const t=terms[id];return t[0]==="imp"?["imp",termArray(t[1]),termArray(t[2])]:t}
 const legacyFingerprints=Object.fromEntries(["dev","ood"].map(p=>[p,[...new Set(splits[p].map(x=>x.ep))].map(id=>digest(J(termArray(id)))).sort()]));
 const summary={status:"blocked_not_frozen",neural_parameters:0,config:{maxScale,gate:"strict independence requires no cross-partition exact/alpha/full-skeleton or systematic instance links; proper shared subproofs reported; public benchmarks calibration only"},source:{baseRecords:recs.length,coreRecords:recs.filter(x=>!x.diag).length,A6Rows:parts.reduce((n,p)=>n+splits[p].length,0),A6Fingerprint:scale.summary.fingerprintFNV1a32,B005HilbertRows:b005.length,B006HilbertRows:benchmark.tasks.filter(t=>t.family==="H").length,B006Total:benchmark.tasks.length},splitAudit,strictGrouping:graph,historicalBenchmarks,auxiliary:{A3:a3,A4:a4},shortcutBaselines,notes:["Instance relation is directed uniform substitution of each pattern atom with a concrete formula, consistent across occurrences. Both directions checked; not two-sided unification or semantic equivalence. Program comparison canonicalizes rooted ordered DAG dependencies, ignores independent line linearization, retains axiom labels; one shared binding map.","Strict stress grouping merges explicit source lineage, native/constructed families, full unlabeled trees and endpoint instance relations, including diagnostics. Shared proper subproofs measured, not merged.","Benchmark compares all ground Hilbert targets, source witnesses and visible concrete context; schema templates with typed metavariables not treated as ground formulas. Other systems are out of this comparison scope. A3/A4 auxiliary rows inherit source partition; synthetic premise panels quarantined.","A6 candidate replay only; no sealed independent confirmation, full legacy archive comparison, final split, training or native CLI export claimed."]};
 return {summary,strictGroups,legacyFingerprints}
}
export {auditIndependence};
if(typeof process!=="undefined"&&process.argv[1]){
 const {pathToFileURL}=await import("node:url"),path=await import("node:path");
 if(import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const fs=await import("node:fs"),crypto=await import("node:crypto"),[sourcePath,out,phase="all"]=process.argv.slice(2);if(!sourcePath||!out)throw Error("usage: node audit-independence.mjs SOURCE NEW_OUTPUT_DIR");
  const local=n=>new URL(n,import.meta.url),names=["build-proof-bank.mjs","build-proof-alternatives.mjs","build-proof-errors.mjs","build-proof-counterfactuals.mjs","build-scale-panels.mjs"],files=names.map(n=>local("./"+n)),core=local("../../../../src/microproofgen-v2/core.mjs"),caseFiles=["H","E","R"].map(x=>local("../E014-formal-difficulty-pilot/cases-"+x+".jsonl")),gen=local("../E015-formal-benchmark-expansion/generate.mjs"),en=local("../E015-formal-benchmark-expansion/enrich.mjs"),arch=local("../E015-formal-benchmark-expansion/archive-H.jsonl"),source=fs.readFileSync(sourcePath),blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
  const expected=["7554d3a981e1a34337ff9e6a3eb67b28ec01813f","75c5a5798171c732ef9ab0a9344c0ac030187969","a5551c8dbacb1f4755180dc34fde9c3662c685f1","497ff91e6611241eb09d124e7f5e3561ff0e0e32","d0c785b7e7ed8cb3dbcddc91999427aa0a3d1134","d3600ec23b89358486f22786d744ebb6c649e779","8fad89a534b683bf710a7777f60c80521fb0eda5","b7bbe2a5a3c3b3df51a1cc4158147f033eece4e7","fa80b9cc351d5a7206d65788a2b79c21b11d71a5","2c755a692c452d76e665009482ed99ac6383a6a9","2f1530964c7834269765a19f2db4cd8350139d54","aaadf3539ee72a5f4d7b8fd409572205c887881f","f73bc8c59a71be1d84e97e8fb9af78971b49cbfa"];
  if([...files,core,...caseFiles,gen,en,arch].map(x=>fs.readFileSync(x)).concat([source]).some((x,i)=>blob(x)!==expected[i]))throw Error("pinned input mismatch");
  const [{buildBank},{buildAlternatives},{buildErrors},{buildCounterfactuals},{buildScalePanels}]=await Promise.all(files.map(f=>import(f.href))),{systems,compile}=await import(core.href),{generate}=await import(gen.href),{enrich}=await import(en.href),parse=f=>fs.readFileSync(f,"utf8").trim().split("\n").map(JSON.parse),prior=caseFiles.flatMap(parse).filter(t=>t.certificate),benchmark=enrich(generate(systems,compile,prior),compile,prior);
  if(JSON.stringify(benchmark.tasks.filter(t=>t.family==="H"))!==JSON.stringify(parse(arch)))throw Error("B006 archive drift");
  const bank=buildBank(source.toString("utf8"),systems,compile),alts=buildAlternatives(bank,systems,compile),errors=buildErrors(bank,alts,systems,compile),cf=buildCounterfactuals(bank,alts,systems,compile);
  const result=auditIndependence(bank,alts,errors,cf,buildScalePanels,systems,compile,parse(caseFiles[0]),benchmark,{phase});fs.mkdirSync(out,{recursive:false});for(const k of Object.keys(result))fs.writeFileSync(path.join(out,k+".json"),JSON.stringify(result[k],null,2)+"\n");const hashes=fs.readdirSync(out).sort().map(n=>crypto.createHash("sha256").update(fs.readFileSync(path.join(out,n))).digest("hex")+"  "+n);fs.writeFileSync(path.join(out,"SHA256SUMS"),hashes.join("\n")+"\n");console.log(JSON.stringify(result.summary,null,2));
 }
}
