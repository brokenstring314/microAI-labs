function buildAlternatives(bank,systems,compile){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(v,m)=>{if(!v)throw Error(m)},I=(a,b)=>["imp",a,b],V=n=>["v",n],ax=(axiom,subst)=>({op:"AX",axiom,subst}),mp=(p,q)=>({op:"MP",p,q});
 const system=systems().hilbert,H=compile(system,{maxNodes:4096,maxDepth:128,maxLines:4096});
 const cfg={maxAlternativesPerEndpoint:3,maxCandidateLines:160,maxDagSourceProofs:64,maxDagSourceFormulaNodes:64,routeSelection:"source length then ID, endpoint representative minimum length then ID",seed:null};
 function alpha(t){const m=new Map();function f(u){if(u[0]==="v"){if(!m.has(u[1]))m.set(u[1],m.size);return V("a"+m.get(u[1]))}return [u[0],...u.slice(1).map(f)]}return J(f(t))}
 const nodes=t=>t[0]==="v"?1:1+t.slice(1).reduce((n,x)=>n+nodes(x),0);
 function vars(t,m=new Set()){if(t[0]==="v")m.add(t[1]);else for(const x of t.slice(1))vars(x,m);return m}
 function subst(t,e){return t[0]==="v"?(e.get(t[1])??t):[t[0],...t.slice(1).map(x=>subst(x,e))]}
 function match(p,t,e){if(p[0]==="v"){if(e.has(p[1]))return eq(e.get(p[1]),t);e.set(p[1],t);return true}return p[0]===t[0]&&p.length===t.length&&p.slice(1).every((x,i)=>match(x,t[i+1],e))}
 function instantiate(record,goal){const e=new Map();if(!match(record.teacher.endpoint,goal,e))return null;const used=vars(goal);let n=0;for(const s of record.teacher.certificate.steps)for(const x of vars(s.judgement.formula))if(!e.has(x)){let name;do{name="aux"+n++}while(used.has(name));used.add(name);e.set(x,V(name))}
  return record.teacher.certificate.steps.map(({action:a})=>a.op==="MP"?a:ax(a.axiom,Object.fromEntries(Object.entries(a.subst).map(([k,t])=>[k,subst(t,e)]))));
 }
 function structure(cert){const s=cert.steps,seen=new Map(),refs=Array(s.length).fill(0),tree=[],shape=[],depth=[],sign=[],unlabel=[];let mpCount=0;
  for(let i=0;i<s.length;i++){const a=s[i].action;if(a.op==="AX"){tree.push(a.axiom.at(-1));shape.push("A");depth.push(0)}else{mpCount++;refs[a.p]++;refs[a.q]++;tree.push("D"+tree[a.q]+tree[a.p]);shape.push("D"+shape[a.q]+shape[a.p]);depth.push(1+Math.max(depth[a.p],depth[a.q]))}}
  function visit(i){if(seen.has(i))return seen.get(i);const a=s[i].action;const d=a.op==="MP"?[visit(a.q),visit(a.p)]:null;const k=sign.length;seen.set(i,k);sign.push(d?["MP",...d]:[a.axiom]);unlabel.push(d?["MP",...d]:["AX"]);return k}visit(s.length-1);ok(seen.size===s.length,"unused proof lines");return {tree:tree.at(-1),shape:shape.at(-1),dag:J(sign),unlabeledDag:J(unlabel),depth:depth.at(-1),lines:s.length,mp:mpCount,reused:refs.filter(x=>x>1).length,reusedDerived:refs.filter((x,i)=>x>1&&s[i].action.op==="MP").length,maxFanout:Math.max(...refs)};
 }
 function verify(actions,goal){ok(actions.length<=cfg.maxCandidateLines,"candidate line limit");const cert=H.certificate(actions);ok(eq(H.verify(cert),{formula:goal}),"candidate endpoint mismatch");return cert}
 function builder(){const actions=[],ledger=[];return {actions,ledger,add(a){const j=a.op==="ASSUME"?{formula:a.formula}:H.derive(ledger,a);actions.push(a);ledger.push(j);return actions.length-1},f(i){return ledger[i].formula}}}
 function identity(b,T){const j=b.add(ax("AX1",{"?x":T,"?y":I(T,T)})),k=b.add(ax("AX2",{"?x":T,"?y":I(T,T),"?z":T})),l=b.add(mp(j,k)),m=b.add(ax("AX1",{"?x":T,"?y":T}));return b.add(mp(m,l))}
 function lift(b,i,X){return b.add(mp(i,b.add(ax("AX1",{"?x":b.f(i),"?y":X}))))}
 function applyUnder(b,X,Y,Z,xy,xyz){const d=b.add(ax("AX2",{"?x":X,"?y":Y,"?z":Z}));return b.add(mp(xy,b.add(mp(xyz,d))))}
 function discharge(b,A){const o=builder(),ids=[];for(let i=0;i<b.actions.length;i++){const a=b.actions[i],f=b.f(i);if(eq(f,A))ids.push(identity(o,A));else if(a.op==="MP")ids.push(applyUnder(o,A,b.f(a.p),f,ids[a.p],ids[a.q]));else ids.push(lift(o,o.add(a),A))}return o}
 function prune(b){const reach=new Set();function visit(i){if(reach.has(i))return;reach.add(i);const a=b.actions[i];if(a.op==="MP"){visit(a.p);visit(a.q)}}visit(b.actions.length-1);const order=[...reach].sort((a,b)=>a-b),m=new Map(order.map((v,i)=>[v,i]));return order.map(i=>{const a=b.actions[i];ok(a.op!=="ASSUME","undischarged assumption");return a.op==="MP"?mp(m.get(a.p),m.get(a.q)):a})}
 function append(b,actions){const offset=b.actions.length;for(const a of actions)b.add(a.op==="MP"?mp(a.p+offset,a.q+offset):a);return b.actions.length-1}
 function dagRoutes(record){const T=record.teacher.endpoint,used=vars(T);let name="fresh";while(used.has(name))name+="x";const X=V(name),A=I(T,I(T,X)),goal=I(A,X),original=record.teacher.certificate.steps.map(s=>s.action);
  // Route 1: use the single derived A->T line in two distinct applications of AX2.
  const b=builder(),t=append(b,original),at=lift(b,t,A),aa=identity(b,A),atx=applyUnder(b,A,T,I(T,X),at,aa);applyUnder(b,A,T,X,at,atx);
  // Route 2: independently derive the contraction lemma A->(T->X) by discharging assumptions, then use it.
  const c=builder(),h=c.add({op:"ASSUME",formula:A}),u=c.add({op:"ASSUME",formula:T});c.add(mp(u,c.add(mp(u,h))));const lemma=prune(discharge(discharge(c,T),A));
  const d=builder(),v=append(d,original),aT=lift(d,v,A),aTX=append(d,lemma);applyUnder(d,A,T,X,aT,aTX);
  return {goal,routes:[prune(b),prune(d)]};
 }
 function unfold(cert){const b=builder();function visit(i){const a=cert.steps[i].action;return a.op==="MP"?b.add(mp(visit(a.p),visit(a.q))):b.add(a)}visit(cert.steps.length-1);return b.actions}
 const src=[...bank.records].sort((a,b)=>a.metadata.lines-b.metadata.lines||a.id.localeCompare(b.id));
 const groups=new Map();for(const r of src){const k=alpha(r.teacher.endpoint);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}
 const generated=[],pairs=[],counters={endpointGroups:groups.size,patternAttempts:0,patternMatches:0,rejectedSameShape:0,rejectedDuplicateDag:0,rejectedLimitOrKernel:0,alternativeCapStops:0,dagSourcesEligible:0,dagSourcesTried:0,dagSourcesFailed:0,unfoldControlsVerified:0};const failures=[];
 function add(id,kind,goal,cert,meta){const st=structure(cert);const rec={id,observation:{system_id:system.id,goal},teacher:{endpoint:goal,certificate:cert},metadata:{role:"public_candidate_quarantine",kind,alphaEndpoint:alpha(goal),...st,...meta}};generated.push(rec);return rec}
 for(const [k,g] of groups){const anchor=g[0],goal=anchor.teacher.endpoint,base=structure(anchor.teacher.certificate),shapes=new Set([base.shape]),dags=new Set([base.unlabeledDag]),alternates=[];for(const cand of src){if(cand.id===anchor.id)continue;if(alternates.length>=cfg.maxAlternativesPerEndpoint){counters.alternativeCapStops++;break}counters.patternAttempts++;const acts=instantiate(cand,goal);if(!acts)continue;counters.patternMatches++;if(shapes.has(cand.metadata.shape)){counters.rejectedSameShape++;continue}
   try{const cert=verify(acts,goal),st=structure(cert);if(dags.has(st.unlabeledDag)){counters.rejectedDuplicateDag++;continue}ok(!shapes.has(st.shape),"shape mismatch");shapes.add(st.shape);dags.add(st.unlabeledDag);const id="alt-"+anchor.id+"-"+(alternates.length+1);add(id,"schema_instance_alternative",goal,cert,{targetAnchor:anchor.id,sourceProof:cand.id,lineage:[anchor.id,cand.id]});alternates.push(id)}catch(e){counters.rejectedLimitOrKernel++;if(failures.length<20)failures.push({anchor:anchor.id,source:cand.id,error:String(e)})}
  }if(alternates.length)pairs.push({kind:"existing_endpoint",alphaEndpoint:k,anchor:anchor.id,alternatives:alternates,existing:g.map(x=>x.id)});
 }
 // Sample evenly across eligible length-sorted A1 sources, one per normalized endpoint.
 const eligible=[...groups.values()].map(g=>g[0]).filter(r=>r.metadata.mp>0&&nodes(r.teacher.endpoint)<=cfg.maxDagSourceFormulaNodes);
 counters.dagSourcesEligible=eligible.length;const count=Math.min(cfg.maxDagSourceProofs,eligible.length),picked=Array.from({length:count},(_,i)=>eligible[Math.floor(i*(eligible.length-1)/Math.max(1,count-1))]);
 for(const r of picked){counters.dagSourcesTried++;try{const {goal,routes}=dagRoutes(r),certs=routes.map(a=>verify(a,goal)),st=certs.map(structure);ok(st[0].reusedDerived>0,"direct route fails derived reuse");ok(st[0].shape!==st[1].shape,"not distinct unfolded shapes");ok(st[0].unlabeledDag!==st[1].unlabeledDag,"not distinct DAGs");const control=verify(unfold(certs[0]),goal),cs=structure(control);ok(cs.reused===0&&cs.tree===st[0].tree&&cs.shape===st[0].shape&&cs.lines>st[0].lines,"unfold control mismatch");counters.unfoldControlsVerified++;
   const ids=certs.map((cert,i)=>add("dag-"+r.id+"-"+(i+1),i===0?"shared_direct":"contraction_lemma",goal,cert,{sourceProof:r.id,lineage:[r.id],unfoldedControlLines:i===0?cs.lines:null}).id);
   pairs.push({kind:"constructed_endpoint",alphaEndpoint:alpha(goal),source:r.id,alternatives:ids,unfoldedControlLines:cs.lines});
  }catch(e){counters.dagSourcesFailed++;if(failures.length<20)failures.push({source:r.id,error:String(e)})}
 }
 // Preserve exact goal matches, alpha groups, and lineage edges for downstream split grouping; no actual split.
 const all=[...bank.records,...generated],byId=new Map(all.map((x,i)=>[x.id,i])),parent=all.map((x,i)=>i);
 function find(x){while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x]}return x}function union(a,b){a=find(a);b=find(b);if(a!==b)parent[Math.max(a,b)]=Math.min(a,b)}
 const first=new Map();for(const [i,r] of all.entries()){const k=alpha(r.teacher.endpoint);if(first.has(k))union(i,first.get(k));else first.set(k,i);for(const id of r.metadata.lineage??[]){ok(byId.has(id),"missing lineage");union(i,byId.get(id))}}
 const comp=new Map();for(let i=0;i<all.length;i++){const k=find(i);if(!comp.has(k))comp.set(k,[]);comp.get(k).push(all[i].id)}
 const splitGroups=[...comp.values()].map((ids,i)=>({group_id:"lineage-"+String(i+1).padStart(4,"0"),ids:ids.sort()}));
 function stats(rows){const sum=k=>rows.reduce((n,r)=>n+r.metadata[k],0),distinct=k=>new Set(rows.map(r=>r.metadata[k])).size;return {records:rows.length,alphaEndpoints:distinct("alphaEndpoint"),labeledTrees:distinct("tree"),unlabeledTrees:distinct("shape"),canonicalLabeledDags:distinct("dag"),canonicalUnlabeledDags:distinct("unlabeledDag"),lines:sum("lines"),mp:sum("mp"),proofsWithReuse:rows.filter(r=>r.metadata.reused>0).length,proofsWithDerivedReuse:rows.filter(r=>r.metadata.reusedDerived>0).length,maxFanout:Math.max(0,...rows.map(r=>r.metadata.maxFanout)),maxLines:Math.max(0,...rows.map(r=>r.metadata.lines)),maxDepth:Math.max(0,...rows.map(r=>r.metadata.depth))}}
 const ex=generated.filter(r=>r.metadata.kind==="schema_instance_alternative"),dag=generated.filter(r=>r.metadata.kind!=="schema_instance_alternative"),direct=dag.filter(r=>r.metadata.kind==="shared_direct");
 const summary={status:"public_candidate_quarantine",neural_parameters:0,config:cfg,search:counters,failures,existingEndpointPairs:pairs.filter(p=>p.kind==="existing_endpoint").length,constructedEndpointPairs:pairs.filter(p=>p.kind==="constructed_endpoint").length,generated:stats(generated),schemaAlternatives:stats(ex),dagRoutes:stats(dag),directShared:stats(direct),unfoldControlTotalLines:direct.reduce((n,r)=>n+r.metadata.unfoldedControlLines,0),lineageGroups:{components:splitGroups.length,largest:Math.max(...splitGroups.map(x=>x.ids.length)),totalRecords:all.length,notes:"Exact alpha endpoint and explicit source lineage only; full skeleton/instance relations and B005/B006 audit deferred. No split."},notes:["Schema-instance alternatives reuse a different A1 proof skeleton matched to the exact anchor goal; not independent discoveries or exhaustive theorem search.","Constructed pairs are new goal families from proved T, proving (T -> (T -> X)) -> X via two different proof structures; first route reuses a derived line twice. The tree-unfold control is not counted as an alternative.","DAG signatures use ordered root traversal preserving shared references and axiom labels (or erasing labels); invariant to valid ledger linearizations.","Every retained proof replayed with E013; no new low-level operation traces, no training."]};
 return {records:generated,pairs,splitGroups,summary}
}
export {buildAlternatives};
if(typeof process!=="undefined"&&process.argv[1]){
 const {pathToFileURL}=await import("node:url"),path=await import("node:path");
 if(import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const fs=await import("node:fs"),crypto=await import("node:crypto");
  const [sourcePath,out]=process.argv.slice(2);if(!sourcePath||!out)throw Error("usage: node build-proof-alternatives.mjs SOURCE NEW_OUTPUT_DIR");
  const source=fs.readFileSync(sourcePath),corePath=new URL("../../../../src/microproofgen-v2/core.mjs",import.meta.url),a1Path=new URL("./build-proof-bank.mjs",import.meta.url);
  const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
  if(blob(source)!=="f73bc8c59a71be1d84e97e8fb9af78971b49cbfa"||blob(fs.readFileSync(corePath))!=="d3600ec23b89358486f22786d744ebb6c649e779"||blob(fs.readFileSync(a1Path))!=="7554d3a981e1a34337ff9e6a3eb67b28ec01813f")throw Error("pinned source mismatch");
  const {systems,compile}=await import(corePath.href),{buildBank}=await import(a1Path.href),result=buildAlternatives(buildBank(source.toString("utf8"),systems,compile),systems,compile);
  fs.mkdirSync(out,{recursive:false});
  for(const k of ["observation","teacher","metadata"])fs.writeFileSync(path.join(out,k+"s.jsonl"),result.records.map(r=>JSON.stringify({id:r.id,...r[k]})).join("\n")+"\n");
  for(const k of ["pairs","splitGroups","summary"])fs.writeFileSync(path.join(out,k+".json"),JSON.stringify(result[k],null,2)+"\n");
  const files=fs.readdirSync(out).sort();fs.writeFileSync(path.join(out,"SHA256SUMS"),files.map(f=>crypto.createHash("sha256").update(fs.readFileSync(path.join(out,f))).digest("hex")+"  "+f).join("\n")+"\n");
  console.log(JSON.stringify(result.summary,null,2));
 }
}
