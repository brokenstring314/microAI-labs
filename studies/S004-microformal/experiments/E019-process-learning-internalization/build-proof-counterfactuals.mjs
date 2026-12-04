function buildCounterfactuals(bank,alts,systems,compile){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(b,m)=>{if(!b)throw Error(m)},I=(a,b)=>["imp",a,b],V=n=>["v",n],ax=(subst)=>({op:"AX",axiom:"AX1",subst}),mp=(p,q)=>({op:"MP",p,q});
 const system=systems().hilbert,H=compile(system,{maxNodes:4096,maxDepth:128,maxLines:4096});
 const cfg={chainLengths:[2,3,4,5,6,7,8,9],formulaStyles:[0,1,2,3],premiseEdits:["start","edge_antecedent","edge_consequent"],maxGoalSwitchParents:128,maxSourceFormulaNodes:64,seed:null,goalAxiomOrder:"six permutations cycled",negativeGoalAtomVisible:true,premiseReplacementAtomVisible:true};
 const records=[],panels=[],audit={premiseWitnesses:0,premiseMPSteps:0,countermodels:0,negativePremisesChecked:0,certifiedContexts:0,extendedCertificates:0,mpPairsEnumerated:0,mpValidPairs:0,negativeGoalAtomVisible:0,premiseSameVocabulary:0,negativeGoalsChecked:0};
 function vars(t,m=new Set()){if(t[0]==="v")m.add(t[1]);else for(const x of t.slice(1))vars(x,m);return m}
 const n=t=>t[0]==="v"?1:1+t.slice(1).reduce((a,x)=>a+n(x),0);
 function shape(t){return t[0]==="v"?"v":[t[0],...t.slice(1).map(shape)]}
 function truth(t,e){if(t[0]==="v"){ok(Object.hasOwn(e,t[1]),"missing truth value");return e[t[1]]}if(t[0]==="bot")return false;ok(t[0]==="imp","unknown symbol");return !truth(t[1],e)||truth(t[2],e)}
 function alpha(t){const m=new Map();function f(x){if(x[0]==="v"){if(!m.has(x[1]))m.set(x[1],m.size);return V("v"+m.get(x[1]))}return [x[0],...x.slice(1).map(f)]}return J(f(t))}
 function add(task,obs,label,privateMeta){const key="private-"+records.length;records.push({key,observation:{task,system,...obs},teacher:label,metadata:{role:"public_candidate_quarantine",...privateMeta}});return key}
 // Premise-relative proof: assumptions are explicit, never represented as theorem certificates.
 function verifyPremises(premises,goal,actions){premises.forEach(t=>H.check(t));H.check(goal);const ledger=premises.map(formula=>({formula})),steps=[];for(const a of actions){ok(a.op==="MP","only MP");const j=H.derive(ledger,a);ledger.push(j);steps.push({action:a,judgement:j});audit.premiseMPSteps++}ok(eq(ledger.at(-1),{formula:goal}),"premise witness endpoint");audit.premiseWitnesses++;return steps}
 function countermodel(premises,goal,e){const all=new Set();for(const t of [...premises,goal])vars(t,all);const env=Object.fromEntries([...all].sort().map(x=>[x,e[x]??false]));for(const t of premises){ok(truth(t,env),"countermodel premise false");audit.negativePremisesChecked++}ok(!truth(goal,env),"countermodel goal true");audit.countermodels++;return env}
 // Signed/guarded atoms still permit independent truth assignments. Set guards true.
 function term(name,style){const a=V(name);if(style===0)return a;if(style===1)return I(a,["bot"]);if(style===2)return I(V("guard"),a);return I(V("guard"),I(a,["bot"]))}
 function setValue(e,name,style,value){e.guard=true;e[name]=(style===1||style===3)?!value:value}
 function oneChange(a,b){return a.length===b.length&&a.filter((x,i)=>!eq(x,b[i])).length===1}
 for(const L of cfg.chainLengths)for(const style of cfg.formulaStyles)for(const edit of cfg.premiseEdits){
  const F=i=>term("p"+i,style),z=term("d",style),d=term("d",style),w=term("w",style);
  const premises=[F(0),...Array.from({length:L},(_,i)=>I(F(i),F(i+1))),I(d,w)],goal=F(L),negative=premises.slice(),control=premises.slice(),actions=[];
  let last=0;for(let i=1;i<=L;i++){actions.push(mp(last,i));last=premises.length+actions.length-1}
  const k=1+Math.floor((L-1)/2);
  if(edit==="start")negative[0]=z;
  else if(edit==="edge_antecedent")negative[k]=I(z,F(k));
  else negative[k]=I(F(k-1),z);
  control[control.length-1]=I(w,d);
  ok(oneChange(premises,negative)&&oneChange(premises,control),"premise edit count");
  ok(eq(premises.map(shape),negative.map(shape))&&eq(premises.map(shape),control.map(shape)),"premise shape");
  const env={};for(let i=0;i<=L;i++)setValue(env,"p"+i,style,edit==="start"?false:i<k);setValue(env,"d",style,edit!=="edge_antecedent");setValue(env,"w",style,true);
  const vocab=xs=>[...xs.reduce((m,t)=>vars(t,m),new Set())].sort();ok(eq(vocab([...premises,goal]),vocab([...negative,goal])),"premise vocabulary changed");audit.premiseSameVocabulary++;
  const panel="premise-"+L+"-"+style+"-"+edit;
  const group={family:"premise_chain",panel,lineage:[],syntheticFamily:"chain_style_"+style,length:L,edit};
  const obs=x=>({premises:x,goal,action_interface:"MP over supplied assumptions and previously derived lines",step_budget:L});
  const good=add("premise_entailment",obs(premises),{entailed:true,steps:verifyPremises(premises,goal,actions)},group);
  const bad=add("premise_entailment",obs(negative),{entailed:false,countermodel:countermodel(negative,goal,env)},group);
  const preserved=add("premise_entailment",obs(control),{entailed:true,steps:verifyPremises(control,goal,actions)},group);
  panels.push({panel,kind:"premise_flip",members:[good,bad,preserved],labelPreservingControl:true,changedPremiseIndex:edit==="start"?0:k});
 }
 // Goal-conditioned next action: certified context is fixed. Enumerate exact legal MP actions.
 const all=[...bank.records,...alts.records],lineageMap=new Map();for(const g of alts.splitGroups)for(const id of g.ids)lineageMap.set(id,g.group_id);
 const eligible=[],seen=new Set();for(const r of [...all].sort((a,b)=>a.metadata.lines-b.metadata.lines||a.id.localeCompare(b.id))){if(r.metadata.mp===0||n(r.teacher.endpoint)>cfg.maxSourceFormulaNodes)continue;const k=alpha(r.teacher.endpoint);if(seen.has(k))continue;seen.add(k);eligible.push(r)}
 const count=Math.min(cfg.maxGoalSwitchParents,eligible.length),picked=Array.from({length:count},(_,i)=>eligible[Math.floor(i*(eligible.length-1)/Math.max(1,count-1))]);
 function legal(steps){const ledger=steps.map(s=>s.judgement),map=new Map();for(let p=0;p<ledger.length;p++)for(let q=0;q<ledger.length;q++){audit.mpPairsEnumerated++;const a=mp(p,q),x=ledger[p].formula,y=ledger[q].formula;if(y[0]!=="imp"||!eq(x,y[1]))continue;const j=H.derive(ledger,a);audit.mpValidPairs++;const k=J(j.formula);if(!map.has(k))map.set(k,[]);map.get(k).push(a)}return map}
 function makeContext(r,X,Y,W,Z,order){const a=r.teacher.certificate.steps.map(s=>s.action),T=r.teacher.endpoint,extra=[ax({"?x":T,"?y":X}),ax({"?x":T,"?y":Y}),ax({"?x":W,"?y":Z})];for(const i of order)a.push(extra[i]);const c=H.certificate(a);H.verify(c);audit.certifiedContexts++;return c}
 function checkWitness(cert,goal,actions){for(const a of actions){const extended=H.certificate([...cert.steps.map(s=>s.action),a]);ok(eq(H.verify(extended),{formula:goal}),"goal action witness");audit.extendedCertificates++}}
 const perms=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];for(const [idx,r] of picked.entries()){const T=r.teacher.endpoint,used=vars(T);for(const s of r.teacher.certificate.steps)vars(s.judgement.formula,used);function fresh(k){while(used.has(k))k+="x";used.add(k);return V(k)}const X=fresh("cfX"),Y=fresh("cfY"),Z=fresh("cfZ"),W=fresh("cfW"),G1=I(X,T),G2=I(Y,T),G0=I(W,T),order=perms[idx%perms.length],ctx=makeContext(r,X,Y,W,Z,order); // W occurs in a distractor axiom, but has no matching proof.
  const U=fresh("cfU"),ctl2=makeContext(r,X,Y,W,U,order);
  const ls=legal(ctx.steps),cs=legal(ctl2.steps),A=ls.get(J(G1))??[],B=ls.get(J(G2))??[],AC=cs.get(J(G1))??[],BC=cs.get(J(G2))??[];
  ok(A.length&&B.length&&eq(A,AC)&&eq(B,BC),"goal switching alternatives");ok(A.every(a=>!B.some(b=>eq(a,b))),"goal action overlap");ok(!ctx.steps.some(s=>eq(s.judgement.formula,G1)||eq(s.judgement.formula,G2)||eq(s.judgement.formula,G0)),"goal already proved");
  ok(!(ls.get(J(G0))??[]).length&&!(cs.get(J(G0))??[]).length,"unexpected negative one-step witness");audit.negativeGoalsChecked+=2;ok(ctx.steps.some(s=>vars(s.judgement.formula).has(W[1])),"negative goal atom absent");audit.negativeGoalAtomVisible++;ok(eq(shape(G1),shape(G2))&&eq(shape(G1),shape(G0)),"goal shape");ok(ctx.steps.length===ctl2.steps.length&&ctx.steps.filter((s,i)=>!eq(s,ctl2.steps[i])).length===1,"context control edit");
  checkWitness(ctx,G1,A);checkWitness(ctx,G2,B);checkWitness(ctl2,G1,AC);checkWitness(ctl2,G2,BC);
  const panel="goal-"+r.id,meta={family:"certified_goal_switch",panel,lineage:[r.id],provisionalGroup:lineageMap.get(r.id)};
  const obs=(c,g)=>({prefix:c.steps,goal:g,action_interface:"one MP over existing certified ledger",step_budget:1});
  const label=(g,actions)=>({reachableInOneMP:actions.length>0,legalGoalActions:actions,conclusion:actions.length?g:null});
  const ids=[add("goal_conditioned_mp",obs(ctx,G1),label(G1,A),meta),add("goal_conditioned_mp",obs(ctx,G2),label(G2,B),meta),add("goal_conditioned_mp",obs(ctx,G0),label(G0,[]),meta),add("goal_conditioned_mp",obs(ctl2,G1),label(G1,AC),meta),add("goal_conditioned_mp",obs(ctl2,G2),label(G2,BC),meta)];
  // Negative is still a theorem: T -> (W -> T) by AX1, then MP with T.
  const negCert=H.certificate([...ctx.steps.map(s=>s.action),ax({"?x":T,"?y":W}),mp(r.teacher.certificate.steps.length-1,ctx.steps.length)]);ok(eq(H.verify(negCert),{formula:G0}),"negative global theorem");audit.extendedCertificates++;
  records.find(x=>x.key===ids[2]).metadata.globalTheoremWitness=negCert.steps.slice(-2);
  panels.push({panel,kind:"goal_switch",members:ids,source:r.id,labelPreservingControl:true,disjointGoalActions:true});
 }
 // Deterministic opaque order; full-observation duplicate / conflicting-target audit.
 function hash(s){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0}
 const sorted=[...records].sort((a,b)=>hash("a4:"+a.key)-hash("a4:"+b.key)||a.key.localeCompare(b.key)),ids=new Map();sorted.forEach((r,i)=>ids.set(r.key,"a4-"+String(i+1).padStart(5,"0")));for(const r of sorted){r.id=ids.get(r.key);delete r.key}for(const p of panels)p.members=p.members.map(x=>ids.get(x));
 const keys=new Map();let duplicates=0,conflicts=0;for(const r of sorted){const k=J(r.observation),v=J(r.teacher);if(keys.has(k)){duplicates++;if(keys.get(k)!==v)conflicts++}else keys.set(k,v)}ok(!conflicts,"conflicting labels");
 const pr=sorted.filter(r=>r.observation.task==="premise_entailment"),gr=sorted.filter(r=>r.observation.task==="goal_conditioned_mp"),pp=panels.filter(p=>p.kind==="premise_flip"),gp=panels.filter(p=>p.kind==="goal_switch");
 const summary={status:"public_candidate_quarantine",neural_parameters:0,config:cfg,panels:panels.length,observations:sorted.length,premise:{panels:pp.length,observations:pr.length,positive:pr.filter(r=>r.teacher.entailed).length,negative:pr.filter(r=>!r.teacher.entailed).length,structuralFamilies:cfg.chainLengths.length*cfg.formulaStyles.length,matchedFlipPairs:pp.length,labelPreservingPairs:pp.length},goal:{eligibleParents:eligible.length,panels:gp.length,observations:gr.length,positive:gr.filter(r=>r.teacher.reachableInOneMP).length,negative:gr.filter(r=>!r.teacher.reachableInOneMP).length,disjointActionPairs:gp.length,labelPreservingPairs:2*gp.length,allNegativesProvableWithAX:gp.length,actionSetSizes:gr.filter(r=>r.teacher.reachableInOneMP).reduce((m,r)=>{const k=r.teacher.legalGoalActions.length;m[k]=(m[k]??0)+1;return m},{})},audit,exactObservationDuplicates:duplicates,exactLabelConflicts:conflicts,notes:["Premise witnesses use explicitly supplied assumptions, verified MP steps through trusted derive; not theorem certificates from an empty ledger. Countermodels prove non-entailment, not merely bounded search failure.","Goal negatives mean unreachable by ONE MP using fixed ledger; all have checked AX+MP theorem witnesses. Exhaustive enumeration covers ordered MP pairs only, not all Hilbert actions.","Each panel includes label-preserving control; raw positive/negative totals intentionally unbalanced due to controls, matched flip pair balanced. No final splits. Synthetic chain styles and edits share lineage; do not count them as independent systems.","Goal panels inherit A1/A2 lineage; A3 paired errors are separate tasks. No variable augmentation or model training."]};
 return {records:sorted,panels,summary}
}
export {buildCounterfactuals};
if(typeof process!=="undefined"&&process.argv[1]){
 const {pathToFileURL}=await import("node:url"),path=await import("node:path");
 if(import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const fs=await import("node:fs"),crypto=await import("node:crypto");
  const [sourcePath,out]=process.argv.slice(2);if(!sourcePath||!out)throw Error("usage: node build-proof-counterfactuals.mjs SOURCE NEW_OUTPUT_DIR");
  const source=fs.readFileSync(sourcePath),core=new URL("../../../../src/microproofgen-v2/core.mjs",import.meta.url),a1=new URL("./build-proof-bank.mjs",import.meta.url),a2=new URL("./build-proof-alternatives.mjs",import.meta.url);
  const blob=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
  if(blob(source)!=="f73bc8c59a71be1d84e97e8fb9af78971b49cbfa"||blob(fs.readFileSync(core))!=="d3600ec23b89358486f22786d744ebb6c649e779"||blob(fs.readFileSync(a1))!=="7554d3a981e1a34337ff9e6a3eb67b28ec01813f"||blob(fs.readFileSync(a2))!=="75c5a5798171c732ef9ab0a9344c0ac030187969")throw Error("pinned source mismatch");
  const {systems,compile}=await import(core.href),{buildBank}=await import(a1.href),{buildAlternatives}=await import(a2.href),bank=buildBank(source.toString("utf8"),systems,compile),alts=buildAlternatives(bank,systems,compile),res=buildCounterfactuals(bank,alts,systems,compile);
  fs.mkdirSync(out,{recursive:false});
  for(const [file,k] of [["observations.jsonl","observation"],["labels.jsonl","teacher"],["metadata.jsonl","metadata"]])fs.writeFileSync(path.join(out,file),res.records.map(r=>JSON.stringify({id:r.id,...r[k]})).join("\n")+"\n");
  for(const k of ["panels","summary"])fs.writeFileSync(path.join(out,k+".json"),JSON.stringify(res[k],null,2)+"\n");
  const files=fs.readdirSync(out).sort();fs.writeFileSync(path.join(out,"SHA256SUMS"),files.map(f=>crypto.createHash("sha256").update(fs.readFileSync(path.join(out,f))).digest("hex")+"  "+f).join("\n")+"\n");
  console.log(JSON.stringify(res.summary,null,2));
 }
}
