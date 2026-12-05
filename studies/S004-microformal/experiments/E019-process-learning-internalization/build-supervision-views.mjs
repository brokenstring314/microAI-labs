function buildSupervisionViews(bank,alts,errors,cf,systems,compile,emit=()=>{}){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(b,m)=>{if(!b)throw Error(m)},sys=systems().hilbert,H=compile(sys,{maxNodes:4096,maxDepth:128,maxLines:4096}),axioms=new Map(sys.axioms.map(a=>[a.id,a.formula]));
 const parentMap=new Map([...bank.records,...alts.records].map(r=>[r.id,r])),groups=new Map();for(const g of alts.splitGroups)for(const id of g.ids)groups.set(id,g.group_id);
 const cfg={views:["V0","V1","V2"],V3:"deferred",primaryTask:"execute_hidden_judgements",maxNodes:4096,maxDepth:128,maxLines:4096,observation:"one canonical observation shared by all views; join IDs not features",seed:null};
 const stats={},primaryPanels={core:{rows:0,V0:{jsonTokens:0,jsonChars:0},V1:{jsonTokens:0,jsonChars:0},V2:{jsonTokens:0,jsonChars:0}},diagnostic:{rows:0,V0:{jsonTokens:0,jsonChars:0},V1:{jsonTokens:0,jsonChars:0},V2:{jsonTokens:0,jsonChars:0}}},audit={primaryCertificates:0,primaryDuplicatePrograms:0,primaryConflictingEndpoints:0,primaryEndpointEqualsBinding:0,primaryEndpointOccursInBinding:0,primaryEndpointOccursEarlier:0,primaryFinalAX:0,primaryCoreEligible:0,primaryDiagnosticOnly:0,primaryDiagnosticReasons:{binding_copy:0,final_axiom:0,repeated_endpoint:0},partialTemplatesChecked:0,verifiedFinalAXInstances:0,verificationLabelsChecked:0,verificationErrorLocationsChecked:0,verificationRepairsChecked:0,premiseWitnesses:0,premiseCountermodels:0,goalActionSetsChecked:0,goalOrderedPairsInspected:0,goalLegalActions:0,alignedRows:0};
 const obsPrograms=new Map(),goalContexts=new Map();let next=0,checksum=2166136261;
 // Token proxy counts JSON strings/numbers/booleans/null and punctuation, including object keys;
 // not model-tokenizer tokens. All exported input data are ASCII; bytes are JSON payload length only.
 function jsonTokens(x){if(x===null||typeof x!=="object")return 1;if(Array.isArray(x))return 2+Math.max(0,x.length-1)+x.reduce((n,t)=>n+jsonTokens(t),0);const v=Object.values(x);return 2+Math.max(0,v.length-1)+2*v.length+v.reduce((n,t)=>n+jsonTokens(t),0)}
 function recordStat(task){return stats[task]??={rows:0,observations:{jsonTokens:0,jsonChars:0},V0:{jsonTokens:0,jsonChars:0},V1:{jsonTokens:0,jsonChars:0},V2:{jsonTokens:0,jsonChars:0},additionalIntermediateLines:0,additionalPartialTemplates:0,V2IdenticalToV1:0}}
 function measure(x,m){const str=J(x);m.jsonTokens+=jsonTokens(x);m.jsonChars+=str.length;return str}
 function add(task,observation,endpoint,process,partial,meta){
  const id="a5-"+String(++next).padStart(6,"0"),o={task,system:sys,...observation},v0={endpoint},v1={endpoint,process},v2=partial.length?{endpoint,process,axiomPartials:partial}:v1;
  ok(eq(v0.endpoint,v1.endpoint)&&eq(v0.endpoint,v2.endpoint),"endpoint alignment");
  const st=recordStat(task);st.rows++;st.additionalIntermediateLines+=process.length;st.additionalPartialTemplates+=partial.length;st.V2IdenticalToV1+=Number(!partial.length);audit.alignedRows++;
  const strings=[measure(o,st.observations),measure(v0,st.V0),measure(v1,st.V1),measure(v2,st.V2)];
  if(task==="execute_hidden_judgements"){const panel=primaryPanels[meta.primaryPanel];panel.rows++;for(const [name,obj,str] of [["V0",v0,strings[1]],["V1",v1,strings[2]],["V2",v2,strings[3]]]){panel[name].jsonTokens+=jsonTokens(obj);panel[name].jsonChars+=str.length}}
  // Deterministic noncryptographic fingerprint over complete serialized payloads, including every character.
  for(const str of [...strings,J(meta)]){for(let i=0;i<str.length;i++)checksum=Math.imul(checksum^str.charCodeAt(i),16777619)>>>0;checksum=Math.imul(checksum^10,16777619)>>>0}
  emit({id,observation:o,V0:v0,V1:v1,V2:v2,metadata:{role:"public_candidate_quarantine",...meta}});
 }
 function partials(action,line,expected){
  ok(action.op==="AX","not AX");let t=axioms.get(action.axiom);ok(t,"unknown AX");
  const keys=Object.keys(action.subst).sort(),out=[];
  function bind(t,key,value){if(typeof t==="string")return t===key?value:t;if(t[0]==="v")return t;return [t[0],...t.slice(1).map(x=>bind(x,key,value))]}
  function remaining(t,out=new Set()){if(typeof t==="string")out.add(t);else if(t[0]!=="v")for(const x of t.slice(1))remaining(x,out);return out}
  for(let i=0;i<keys.length;i++){const key=keys[i];ok(remaining(t).has(key),"unbound or absent variable");t=bind(t,key,action.subst[key]);const rest=[...remaining(t)].sort();ok(eq(rest,keys.slice(i+1)),"partial remaining keys");if(i+1<keys.length){H.check(t,true);out.push({line,afterBinding:i+1,template:t});audit.partialTemplatesChecked++}}
  ok(eq(t,expected),"partial expansion not equal kernel formula");H.check(t);audit.verifiedFinalAXInstances++;return out
 }
 function contains(t,x){return eq(t,x)||Array.isArray(t)&&t[0]!=="v"&&t.slice(1).some(y=>contains(y,x))}
 // Primary proof execution: supplied complete AX/MP instruction program, no derived lines or goal.
 // V1 supervises only the missing intermediate judgements; action fields are given, not loss targets.
 for(const r of parentMap.values()){
  const c=r.teacher.certificate,goal=r.teacher.endpoint,program=c.steps.map(x=>x.action),end=H.verify(c);ok(eq(end,{formula:goal}),"primary certificate");audit.primaryCertificates++;
  const ledger=[],process=[],partial=[];for(const [i,a] of program.entries()){const j=H.derive(ledger,a);ok(eq(j,c.steps[i].judgement),"primary line");if(i<program.length-1)process.push({line:i,formula:j.formula});if(a.op==="AX")partial.push(...partials(a,i,j.formula));ledger.push(j)}
  const key=J(program),g=J(goal);if(obsPrograms.has(key)){audit.primaryDuplicatePrograms++;if(obsPrograms.get(key)!==g)audit.primaryConflictingEndpoints++}else obsPrograms.set(key,g);
  const bindings=program.filter(a=>a.op==="AX").flatMap(a=>Object.values(a.subst));audit.primaryEndpointEqualsBinding+=Number(bindings.some(t=>eq(t,goal)));audit.primaryEndpointOccursInBinding+=Number(bindings.some(t=>contains(t,goal)));audit.primaryEndpointOccursEarlier+=Number(ledger.slice(0,-1).some(j=>eq(j.formula,goal)));audit.primaryFinalAX+=Number(program.at(-1).op==="AX");
  const reasons=[];if(bindings.some(t=>contains(t,goal)))reasons.push("binding_copy");if(program.at(-1).op==="AX")reasons.push("final_axiom");if(ledger.slice(0,-1).some(j=>eq(j.formula,goal)))reasons.push("repeated_endpoint");for(const reason of reasons)audit.primaryDiagnosticReasons[reason]++;const primaryPanel=reasons.length?"diagnostic":"core";audit[reasons.length?"primaryDiagnosticOnly":"primaryCoreEligible"]++;
  add("execute_hidden_judgements",{program,action_interface:"execute_given_AX_MP_program",step_budget:program.length},{formula:goal},process,partial,{parent:r.id,lineage:[r.id],provisionalGroup:groups.get(r.id),alphaEndpoint:r.metadata.alphaEndpoint,proofLines:program.length,proofDepth:r.metadata.proofDepth??r.metadata.depth,endpointInBinding:bindings.some(t=>contains(t,goal)),primaryPanel,diagnosticReasons:reasons});
 }
 ok(!audit.primaryConflictingEndpoints,"primary conflict");
 // A3 verifier: common endpoint is validity only. V1 contains verdicts on checked prefix and first error,
 // never future teacher lines or copied correct formula targets. Expected formula only on incorrect claim.
 function checkProof(steps,goal){
  const ledger=[],trace=[],partial=[];let error=null;
  for(const [i,s] of steps.entries()){
   let actual;try{H.check(s.judgement.formula);actual=H.derive(ledger,s.action)}catch(e){error={line:i,kind:"invalid_action",detail:e.message};trace.push({line:i,verdict:"invalid_action"});break}
   if(s.action.op==="AX")partial.push(...partials(s.action,i,actual.formula));
   if(!eq(actual,s.judgement)){error={line:i,kind:"incorrect_judgement"};trace.push({line:i,verdict:"incorrect_judgement",expected:actual.formula});break}
   trace.push({line:i,verdict:"valid"});ledger.push(actual)
  }
  if(!error&&(!ledger.length||!eq(ledger.at(-1).formula,goal)))error={line:null,kind:"wrong_goal"};
  trace.push({kind:"terminal_check",verdict:error?.kind??"valid",firstError:error?.line??null});return {valid:!error,error,trace,partial}
 }
 for(const item of errors.order){
  const p=errors.pairs[item.i],m=errors.materialize(p),steps=item.valid?m.positive:m.negative,checked=checkProof(steps,m.goal);
  ok(checked.valid===item.valid,"A3 validity");audit.verificationLabelsChecked++;
  if(!item.valid){ok(eq(checked.error,p.firstError),"A3 earliest error");audit.verificationErrorLocationsChecked++;let corrected;
   if(p.repair.mode==="replace_field"){corrected=steps.slice();corrected[p.repair.line]={...corrected[p.repair.line],[p.repair.field]:p.repair.value}}
   else {ok(p.repair.mode==="replace_proof","unknown repair");corrected=m.positive}
   ok(eq(H.verify({version:2,system:sys,steps:corrected}),{formula:m.goal}),"A3 repair endpoint");audit.verificationRepairsChecked++
  }
  add("verify_claimed_proof",{goal:m.goal,steps,action_interface:"verify_given_claimed_proof"},{valid:checked.valid},checked.trace,checked.partial,{parent:p.parent,lineage:p.lineage,provisionalGroup:p.lineageGroup,sourcePair:p.pairId,sourceId:item.valid?p.positiveId:p.negativeId,auxiliaryRepairAvailable:!item.valid,auxiliaryFirstError:checked.error});
 }
 // A4 premise task: V1 is a checked derivation or a semantic countermodel trace. No AX steps => V2=V1.
 function truth(t,e){if(t[0]==="v"){ok(Object.hasOwn(e,t[1]),"countermodel missing variable");return e[t[1]]}if(t[0]==="bot")return false;return !truth(t[1],e)||truth(t[2],e)}
 for(const r of cf.records){
  const {task,system,...o}=r.observation;ok(eq(system,sys),"A4 system");
  if(task==="premise_entailment"){
   const y=r.teacher,process=[];if(y.entailed){const ledger=o.premises.map(formula=>({formula}));for(const s of y.steps){const j=H.derive(ledger,s.action);ok(eq(j,s.judgement),"A4 premise step");process.push({action:s.action,formula:j.formula});ledger.push(j)}ok(eq(ledger.at(-1),{formula:o.goal}),"A4 premise conclusion");audit.premiseWitnesses++}
   else{const e=y.countermodel;process.push({kind:"countermodel",assignment:e});for(const [i,t] of o.premises.entries()){ok(truth(t,e),"A4 false premise");process.push({premise:i,value:true})}ok(!truth(o.goal,e),"A4 true goal");process.push({kind:"goal_truth",value:false});audit.premiseCountermodels++}
   add(task,o,{entailed:y.entailed},process,[],{sourceId:r.id,...r.metadata});
  }else{
   ok(task==="goal_conditioned_mp","unknown A4 task");const key=J(o.prefix);let moves=goalContexts.get(key);
   if(!moves){H.verify({version:2,system:sys,steps:o.prefix});const ledger=o.prefix.map(s=>s.judgement);moves=[];for(let p=0;p<ledger.length;p++)for(let q=0;q<ledger.length;q++){audit.goalOrderedPairsInspected++;const x=ledger[p].formula,y=ledger[q].formula;if(y[0]!=="imp"||!eq(x,y[1]))continue;const action={op:"MP",p,q},j=H.derive(ledger,action);moves.push({action,formula:j.formula});audit.goalLegalActions++}goalContexts.set(key,moves)}
   const actions=moves.filter(m=>eq(m.formula,o.goal)).map(m=>m.action);ok(eq(actions,r.teacher.legalGoalActions)&&Boolean(actions.length)===r.teacher.reachableInOneMP,"A4 goal labels");audit.goalActionSetsChecked++;
   add(task,o,{reachableInOneMP:Boolean(actions.length),legalGoalActions:actions},moves,[],{sourceId:r.id,...r.metadata});
  }
 }
 const summary={status:"public_candidate_quarantine",neural_parameters:0,config:cfg,canonicalRows:next,alignedViewsPerRow:3,totalViewRows:next*3,stats,primaryPanels,audit,fingerprintFNV1a32:checksum.toString(16).padStart(8,"0"),notes:["Primary is proof-program execution with intermediate judgements withheld, not autonomous proof search. Full action sequence and AX bindings are common observations; action copy is not a supervision loss. V0 shares exact final formula target with V1 and V2. V1 labels only nonfinal formula judgements; V2 adds proper partial templates after each binding except last. Final AX expansion verified even when final formula is withheld. Partial template is not a theorem. Exact endpoint occurrence inside input AX bindings, final AX and repeated earlier endpoint are flagged as diagnostic-only, excluded from the proposed primary core. This is an exact-copy audit, not proof of no shortcuts.","A3 common endpoint is validity; V1 checked-prefix verdicts, earliest error and expected formula on wrong claim, V2 partial AX instantiation through first failure. Repair supervision remains separate; metadata links to A3 repair records, not inference features. A4 premise V1 uses proof or countermodel, goal V1 enumerated legal MP outcomes; V2 equals V1 when no new AX instantiation occurs.","Token counts are JSON lexical-unit proxy, not actual tokenizer counts; chars exclude wrapper IDs/newlines and represent ASCII payload size. Shared observation serialized once. Fingerprint is deterministic FNV-1a, not cryptographic; CLI computes SHA256SUMS.","Do not use source IDs or order as input. No split or augmentation; A7 must resolve source, alpha, family and proof skeleton linkage, duplicates and B005/B006 overlap. No model, no loss weights, no training."]};
 return summary
}
export {buildSupervisionViews};
if(typeof process!=="undefined"&&process.argv[1]){
 const {pathToFileURL}=await import("node:url"),path=await import("node:path");
 if(import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const fs=await import("node:fs"),crypto=await import("node:crypto"),[sourcePath,out]=process.argv.slice(2);if(!sourcePath||!out)throw Error("usage: node build-supervision-views.mjs SOURCE NEW_OUTPUT_DIR");
  const core=new URL("../../../../src/microproofgen-v2/core.mjs",import.meta.url),files=["build-proof-bank.mjs","build-proof-alternatives.mjs","build-proof-errors.mjs","build-proof-counterfactuals.mjs"].map(n=>new URL("./"+n,import.meta.url)),source=fs.readFileSync(sourcePath);
  const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
  const expected=["7554d3a981e1a34337ff9e6a3eb67b28ec01813f","75c5a5798171c732ef9ab0a9344c0ac030187969","a5551c8dbacb1f4755180dc34fde9c3662c685f1","497ff91e6611241eb09d124e7f5e3561ff0e0e32","d3600ec23b89358486f22786d744ebb6c649e779","f73bc8c59a71be1d84e97e8fb9af78971b49cbfa"];
  if([...files.map(f=>fs.readFileSync(f)),fs.readFileSync(core),source].some((b,i)=>blob(b)!==expected[i]))throw Error("pinned source mismatch");
  const {systems,compile}=await import(core.href),[{buildBank},{buildAlternatives},{buildErrors},{buildCounterfactuals}]=await Promise.all(files.map(f=>import(f.href)));
  const bank=buildBank(source.toString("utf8"),systems,compile),alts=buildAlternatives(bank,systems,compile),errors=buildErrors(bank,alts,systems,compile),cf=buildCounterfactuals(bank,alts,systems,compile);
  fs.mkdirSync(out,{recursive:false});const columns=[["observations.jsonl","observation"],["V0.jsonl","V0"],["V1.jsonl","V1"],["V2.jsonl","V2"],["private-metadata.jsonl","metadata"]],fds=columns.map(([file])=>fs.openSync(path.join(out,file),"wx"));
  let summary;try{summary=buildSupervisionViews(bank,alts,errors,cf,systems,compile,row=>{for(let i=0;i<columns.length;i++)fs.writeSync(fds[i],JSON.stringify({id:row.id,...row[columns[i][1]]})+"\n")})}finally{fds.forEach(fd=>fs.closeSync(fd))}
  fs.writeFileSync(path.join(out,"summary.json"),JSON.stringify(summary,null,2)+"\n");const hashes=[];for(const file of fs.readdirSync(out).sort()){const h=crypto.createHash("sha256");for await(const chunk of fs.createReadStream(path.join(out,file)))h.update(chunk);hashes.push(h.digest("hex")+"  "+file)}fs.writeFileSync(path.join(out,"SHA256SUMS"),hashes.join("\n")+"\n");console.log(JSON.stringify(summary,null,2));
 }
}
