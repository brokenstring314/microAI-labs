function buildErrors(bank,alts,systems,compile){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(b,m)=>{if(!b)throw Error(m)},sys=systems().hilbert,H=compile(sys,{maxNodes:4096,maxDepth:128,maxLines:4096});
 const cfg={families:["ax_binding_claim","mp_reference","line_claim","goal_mismatch"],maxPositionsPerFamily:16,maxMutationCandidates:24,maxReferenceCandidates:64,selection:"deterministic FNV-1a rotation by parent ID and family; prefer token-multiset-preserving changes and matching formula shape",indexConvention:"zero-based proof line; goal failure has null line",seed:null,exportOrder:"FNV-1a deterministic permutation of private pair-side keys; strip ID before model input"};
 const parents=[...bank.records,...alts.records],byId=new Map(parents.map(r=>[r.id,r])),groups=new Map();for(const g of alts.splitGroups)for(const id of g.ids)groups.set(id,g.group_id);
 function hash(t){let h=2166136261;for(let i=0;i<t.length;i++)h=Math.imul(h^t.charCodeAt(i),16777619);return h>>>0}
 function rotate(xs,key){if(!xs.length)return xs;const k=hash(key)%xs.length;return [...xs.slice(k),...xs.slice(0,k)]}
 function walk(t,p=[],out=[]){if(t[0]==="v")out.push({p,name:t[1]});else for(let i=1;i<t.length;i++)walk(t[i],[...p,i],out);return out}
 function replace(t,p,name){if(!p.length)return ["v",name];const u=t.slice();u[p[0]]=replace(u[p[0]],p.slice(1),name);return u}
 function shape(t){return t[0]==="v"?"v":[t[0],...t.slice(1).map(shape)]}
 function multiset(t){const out=[];function f(t){if(t[0]==="v")out.push("v:"+t[1]);else{out.push(t[0]);for(const x of t.slice(1))f(x)}}f(t);return out.sort().join("|")}
 function rename(t,m){return t[0]==="v"?["v",m[t[1]]??t[1]]:[t[0],...t.slice(1).map(x=>rename(x,m))]}
 function renameSteps(steps,m){return steps.map(s=>({action:s.action.op==="AX"?{...s.action,subst:Object.fromEntries(Object.entries(s.action.subst).map(([k,t])=>[k,rename(t,m)]))}:s.action,judgement:{formula:rename(s.judgement.formula,m)}}))}
 function mutations(t,names,key){const leaves=rotate(walk(t),key),out=[],seen=new Set();
  function add(u,mode){const k=J(u);if(!eq(t,u)&&!seen.has(k)&&out.length<cfg.maxMutationCandidates){seen.add(k);out.push({formula:u,mode})}}
  for(let i=0;i<leaves.length&&out.length<cfg.maxMutationCandidates;i++)for(let j=i+1;j<leaves.length&&out.length<cfg.maxMutationCandidates;j++)if(leaves[i].name!==leaves[j].name)add(replace(replace(t,leaves[i].p,leaves[j].name),leaves[j].p,leaves[i].name),"swap");
  for(const a of leaves){for(const b of rotate(names,key+"n"))if(a.name!==b)add(replace(t,a.p,b),"replace_existing");if(out.length>=cfg.maxMutationCandidates)break}
  return out
 }
 const audit={replays:0,derivedLinesChecked:0,positiveCertificatesVerified:0,negativeChecks:0,repairChecks:0,mutationAttempts:0,referenceAttempts:0,referenceCandidatesScored:0};
 function check(steps,goal){audit.replays++;const ledger=[];for(let i=0;i<steps.length;i++){const s=steps[i];let j;try{H.check(s.judgement.formula);j=H.derive(ledger,s.action);audit.derivedLinesChecked++}catch(e){return {valid:false,firstError:{line:i,kind:"invalid_action",detail:String(e.message)}}}
   if(!eq(j,s.judgement))return {valid:false,firstError:{line:i,kind:"incorrect_judgement"},expected:j};ledger.push(j)}
  if(!ledger.length||!eq(ledger.at(-1).formula,goal))return {valid:false,firstError:{line:null,kind:"wrong_goal"}};
  return {valid:true,firstError:null}
 }
 function verify(steps,goal){const cert={version:2,system:sys,steps};ok(eq(H.verify(cert),{formula:goal}),"trusted replay endpoint");audit.positiveCertificatesVerified++}
 function edit(steps,i,field,value){const out=steps.slice();out[i]={...out[i],[field]:value};return out}
 function materialize(p){const parent=byId.get(p.parent);ok(parent,"missing parent");const base=parent.teacher.certificate.steps,goal=parent.teacher.endpoint;
  if(p.family==="goal_mismatch"){const target=rename(goal,p.rename);return {goal:target,positive:renameSteps(base,p.rename),negative:base}}
  return {goal,positive:base,negative:edit(base,p.line,p.field,p.value)}
 }
 const pairs=[],failures=[],skipped={},familyStats={};
 const fs=k=>familyStats[k]??=( {parentsTried:0,pairs:0,skipped:0,sameShape:0,sameMultiset:0,firstErrorKinds:{},errorQuartiles:[0,0,0,0],mpSameReferenceShape:0,mpSameReferenceMultiset:0,distinctParentsWithAlternateRepair:0});
 function increment(o,k){o[k]=(o[k]??0)+1}
 const exactTargets=new Map();for(const r of parents){const k=J(r.teacher.endpoint);if(!exactTargets.has(k))exactTargets.set(k,[]);exactTargets.get(k).push(r)}
 function accept(parent,p,features){const a=materialize(p),pos=check(a.positive,a.goal),neg=check(a.negative,a.goal);audit.negativeChecks++;
  ok(pos.valid&&!neg.valid,"invalid pair");ok(neg.firstError.line===p.line,"first error mismatch");
  const expectedKind=p.family==="mp_reference"?"invalid_action":p.family==="goal_mismatch"?"wrong_goal":"incorrect_judgement";ok(neg.firstError.kind===expectedKind,"wrong error class");
  if(expectedKind==="invalid_action")ok(neg.firstError.detail==="MP mismatch","unexpected MP failure: "+neg.firstError.detail);
  verify(a.positive,a.goal);let repaired,repair;
  if(p.family==="goal_mismatch"){repaired=renameSteps(a.negative,p.rename);repair={mode:"replace_proof",proofTransform:{rename:p.rename}}}
  else {const value=a.positive[p.line][p.field];repaired=edit(a.negative,p.line,p.field,value);repair={mode:"replace_field",line:p.line,field:p.field,value}}
  ok(check(repaired,a.goal).valid,"repair check failed");verify(repaired,a.goal);audit.repairChecks++;
  let alternative=null;
  if(p.family!=="goal_mismatch"){const candidate=(exactTargets.get(J(a.goal))??[]).find(r=>r.id!==parent.id&&r.metadata.shape!==parent.metadata.shape);
   if(candidate){verify(candidate.teacher.certificate.steps,a.goal);alternative=candidate.id}}
  const f=fs(p.family);f.pairs++;f.sameShape+=Number(features.sameShape);f.sameMultiset+=Number(features.sameMultiset);increment(f.firstErrorKinds,neg.firstError.kind);if(p.line!==null)f.errorQuartiles[Math.min(3,Math.floor(4*p.line/a.positive.length))]++;f.mpSameReferenceShape+=Number(features.mpSameReferenceShape??false);f.mpSameReferenceMultiset+=Number(features.mpSameReferenceMultiset??false);f.distinctParentsWithAlternateRepair+=Number(alternative!==null);
  pairs.push({...p,pairId:"pair-"+String(pairs.length+1).padStart(5,"0"),lineageGroup:groups.get(parent.id),lineage:[parent.id,...(alternative?[alternative]:[])],firstError:neg.firstError,repair,alternateRepairParent:alternative,features});
 }
 function tryAX(parent,names){const steps=parent.teacher.certificate.steps;const indices=rotate(steps.map((s,i)=>s.action.op==="AX"?i:-1).filter(i=>i>=0),parent.id+"ax").slice(0,cfg.maxPositionsPerFamily);
  for(const i of indices){const s=steps[i];for(const key of rotate(Object.keys(s.action.subst),parent.id+i)){const old=s.action.subst[key];for(const m of mutations(old,names,parent.id+i+key)){audit.mutationAttempts++;const a={...s.action,subst:{...s.action.subst,[key]:m.formula}},j=H.derive([],a);if(eq(j,s.judgement))continue;
    return {p:{parent:parent.id,family:"ax_binding_claim",line:i,field:"action",value:a},features:{sameShape:eq(shape(j.formula),shape(s.judgement.formula)),sameMultiset:multiset(j.formula)===multiset(s.judgement.formula),mutationMode:m.mode}}
  }}}return null}
 function tryMP(parent){const steps=parent.teacher.certificate.steps,indices=rotate(steps.map((s,i)=>s.action.op==="MP"?i:-1).filter(i=>i>=0),parent.id+"mp").slice(0,cfg.maxPositionsPerFamily);let fallback=null;
  for(const i of indices){const a=steps[i].action,ledger=steps.slice(0,i).map(s=>s.judgement),choices=[];
   for(const side of ["p","q"]){const old=steps[a[side]].judgement.formula;for(let j=0;j<i;j++)if(j!==a[side]){const t=steps[j].judgement.formula,ss=eq(shape(t),shape(old)),sm=multiset(t)===multiset(old);choices.push({a:{...a,[side]:j},ss,sm,dist:Math.abs(j-a[side])});audit.referenceCandidatesScored++}}
   choices.sort((a,b)=>Number(b.ss)-Number(a.ss)||Number(b.sm)-Number(a.sm)||a.dist-b.dist);
   for(const q of choices.slice(0,cfg.maxReferenceCandidates)){audit.referenceAttempts++;let invalid=false;try{H.derive(ledger,q.a)}catch(e){ok(e.message==="MP mismatch","unexpected reference rejection");invalid=true}if(!invalid)continue;
    const candidate={p:{parent:parent.id,family:"mp_reference",line:i,field:"action",value:q.a},features:{sameShape:true,sameMultiset:true,mpSameReferenceShape:q.ss,mpSameReferenceMultiset:q.sm,mutationMode:"wrong_prior_reference"}};
    if(q.ss&&q.sm)return candidate;if(!fallback||Number(q.ss)>Number(fallback.features.mpSameReferenceShape)||q.ss===fallback.features.mpSameReferenceShape&&Number(q.sm)>Number(fallback.features.mpSameReferenceMultiset))fallback=candidate;break;
   }
  }return fallback}
 function tryClaim(parent,names){const steps=parent.teacher.certificate.steps;const indices=rotate(steps.map((s,i)=>i),parent.id+"claim").slice(0,cfg.maxPositionsPerFamily);let fallback=null;for(const i of indices){const s=steps[i],old=s.judgement.formula;for(const m of mutations(old,names,parent.id+i+"claim")){audit.mutationAttempts++;const f={sameShape:eq(shape(old),shape(m.formula)),sameMultiset:multiset(old)===multiset(m.formula),mutationMode:m.mode},v={p:{parent:parent.id,family:"line_claim",line:i,field:"judgement",value:{formula:m.formula}},features:f};if(f.sameMultiset)return v;fallback??=v;break}}return fallback}
 function tryGoal(parent){const g=parent.teacher.endpoint,names=[...new Set(walk(g).map(x=>x.name))];if(names.length<2)return null;
  const a=rotate(names,parent.id+"goal")[0],count=n=>walk(g).filter(x=>x.name===n).length,bs=names.filter(x=>x!==a).sort((x,y)=>Number(count(y)===count(a))-Number(count(x)===count(a)));const b=bs[0],m={[a]:b,[b]:a},t=rename(g,m);ok(!eq(g,t),"unchanged target");
  return {p:{parent:parent.id,family:"goal_mismatch",line:null,rename:m},features:{sameShape:eq(shape(g),shape(t)),sameMultiset:multiset(g)===multiset(t),mutationMode:"uniform_goal_rename"}}
 }
 for(const parent of parents){ok(groups.has(parent.id),"missing lineage group");const names=[...new Set(parent.teacher.certificate.steps.flatMap(s=>walk(s.judgement.formula).map(x=>x.name)))].sort();
  for(const family of cfg.families){const f=fs(family);f.parentsTried++;const candidate=family==="ax_binding_claim"?tryAX(parent,names):family==="mp_reference"?tryMP(parent):family==="line_claim"?tryClaim(parent,names):tryGoal(parent);
   if(!candidate){f.skipped++;increment(skipped,family);continue}accept(parent,candidate.p,candidate.features)
  }
 }
 // Deterministic shuffled opaque join IDs; never expose them as model features.
 const order=pairs.flatMap((p,i)=>[{i,valid:true,key:p.pairId+":control"},{i,valid:false,key:p.pairId+":corruption"}]).sort((a,b)=>hash("a3-export-v1:"+a.key)-hash("a3-export-v1:"+b.key)||a.key.localeCompare(b.key));
 for(const [j,x] of order.entries())pairs[x.i][x.valid?"positiveId":"negativeId"]="a3-"+String(j+1).padStart(5,"0");
 const sourceParents=new Set(pairs.map(p=>p.parent));const totalRepairs=pairs.length,altRepairs=pairs.filter(p=>p.alternateRepairParent).length;
 const summary={status:"public_candidate_quarantine",neural_parameters:0,config:cfg,sourceProofs:parents.length,sourceParentsCovered:sourceParents.size,matchedPairs:pairs.length,observations:2*pairs.length,validControls:pairs.length,invalidProofObservations:pairs.length,verifiedRepairs:totalRepairs,alternateExactGoalRepairWitnesses:altRepairs,distinctAlternateRepairParents:new Set(pairs.map(p=>p.alternateRepairParent).filter(Boolean)).size,families:familyStats,audit,skipped,failures,notes:["One pair per eligible parent per family; controls can repeat across families. Counts are correlated views, not independent theorems.","AX binding claim means a legal axiom instance with a mismatched claimed formula; line claim changes the claimed judgement only. MP reference changes exactly one in-range prior reference and is required to fail MP matching. Wrong-goal records have wholly valid proof lines and a different target; no invalid line is labeled.","SameShape and sameMultiset compare the changed formula or derived claim; MP changes no formulas, so separate metrics compare original and replacement referenced premises. Goal mismatch compares the original and renamed goal.","Goal-mismatch positive is a globally renamed certificate for the SAME target as the negative. Repair changes proof, never goal. All goals are provable; no theoremhood negatives or semantic countermodels claimed.","Pair records are compact private metadata; model observations are materialized separately with no family, edit position, lineage, parent ID or answer. Exact endpoint/lineage provisional groups inherited from A2; no final split or B005/B006 audit."]};
 return {pairs,summary,materialize,order}
}
export {buildErrors};
if(typeof process!=="undefined"&&process.argv[1]){
 const {pathToFileURL}=await import("node:url"),path=await import("node:path");
 if(import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const fs=await import("node:fs"),crypto=await import("node:crypto");
  const [sourcePath,out]=process.argv.slice(2);if(!sourcePath||!out)throw Error("usage: node build-proof-errors.mjs SOURCE NEW_OUTPUT_DIR");
  const source=fs.readFileSync(sourcePath),corePath=new URL("../../../../src/microproofgen-v2/core.mjs",import.meta.url),a1Path=new URL("./build-proof-bank.mjs",import.meta.url),a2Path=new URL("./build-proof-alternatives.mjs",import.meta.url);
  const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
  if(blob(source)!=="f73bc8c59a71be1d84e97e8fb9af78971b49cbfa"||blob(fs.readFileSync(corePath))!=="d3600ec23b89358486f22786d744ebb6c649e779"||blob(fs.readFileSync(a1Path))!=="7554d3a981e1a34337ff9e6a3eb67b28ec01813f"||blob(fs.readFileSync(a2Path))!=="75c5a5798171c732ef9ab0a9344c0ac030187969")throw Error("pinned source mismatch");
  const {systems,compile}=await import(corePath.href),{buildBank}=await import(a1Path.href),{buildAlternatives}=await import(a2Path.href);
  const bank=buildBank(source.toString("utf8"),systems,compile),alts=buildAlternatives(bank,systems,compile),result=buildErrors(bank,alts,systems,compile);
  const parents=new Map([...bank.records,...alts.records].map(r=>[r.id,r]));
  fs.mkdirSync(out,{recursive:false});const files=["observations.jsonl","labels.jsonl","private-pairs.jsonl"],fds=files.map(n=>fs.openSync(path.join(out,n),"wx"));
  const write=(i,o)=>fs.writeSync(fds[i],JSON.stringify(o)+"\n");
  try{for(const x of result.order){const p=result.pairs[x.i],m=result.materialize(p),system=systems().hilbert,valid=x.valid,id=valid?p.positiveId:p.negativeId,steps=valid?m.positive:m.negative;
    write(0,{id,system,goal:m.goal,steps});write(1,{id,valid,firstError:valid?null:p.firstError,repair:valid?null:p.repair,alternateRepair:valid||!p.alternateRepairParent?null:parents.get(p.alternateRepairParent).teacher.certificate.steps})
  }for(const p of result.pairs)write(2,p)}finally{fds.forEach(fd=>fs.closeSync(fd))}
  fs.writeFileSync(path.join(out,"summary.json"),JSON.stringify(result.summary,null,2)+"\n");
  // Stream hashing instead of reading all large files simultaneously.
  const hashes=[];for(const file of fs.readdirSync(out).sort()){const h=crypto.createHash("sha256");for await(const chunk of fs.createReadStream(path.join(out,file)))h.update(chunk);hashes.push(h.digest("hex")+"  "+file)}
  fs.writeFileSync(path.join(out,"SHA256SUMS"),hashes.join("\n")+"\n");console.log(JSON.stringify(result.summary,null,2));
 }
}
