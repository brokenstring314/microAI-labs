// T5 public relation/transfer calibration. Labels and proof witnesses separate.
export function buildT5Pilot(systems,compile,catalog){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(v,m)=>{if(!v)throw Error(m)},V=n=>["v",n],I=(a,b)=>["imp",a,b],N=a=>I(a,["bot"]),meta=t=>typeof t==="string"&&t.startsWith("?");
 const H=systems().hilbert,R=systems().relation,obs=[],labels=[],pairs=[],seen=new Set();
 const node=t=>typeof t==="string"||t[0]==="v"?1:1+t.slice(1).reduce((s,x)=>s+node(x),0);
 const walk=(t,f)=>{f(t);if(Array.isArray(t)&&t[0]!=="v")t.slice(1).forEach(x=>walk(x,f))};
 const atoms=t=>{const s=new Set();walk(t,x=>{if(Array.isArray(x)&&x[0]==="v")s.add(x[1])});return [...s].sort()};
 const shape=t=>t[0]==="v"?["v"]:[t[0],...t.slice(1).map(shape)];
 const bag=t=>{const a=[];walk(t,x=>a.push(x[0]==="v"?"v:"+x[1]:x[0]));return a.sort()};
 function match(p,t,e={}){if(meta(p)){if(Object.hasOwn(e,p))return eq(e[p],t);e[p]=t;return true}return Array.isArray(p)&&Array.isArray(t)&&p[0]===t[0]&&p.length===t.length&&(p[0]==="v"?eq(p,t):p.slice(1).every((x,i)=>match(x,t[i+1],e)))}
 function inst(p,e){return meta(p)?e[p]:p[0]==="v"?p:[p[0],...p.slice(1).map(x=>inst(x,e))]}
 function addPair(task,systemFamily,family,examples,expected,extra={}){
  ok(examples.length===2&&expected.length===2,"pair");const pairId="t5-"+String(pairs.length+1).padStart(3,"0"),ids=[];
  for(let i=0;i<2;i++){const id=pairId+"-"+(i+1),o={task,...examples[i]},key=J(o);ok(!seen.has(key),"duplicate observation "+id);seen.add(key);ids.push(id);obs.push({id,observation:o});labels.push({id,pair:pairId,task,systemFamily,family,...expected[i]})}
  pairs.push({id:pairId,task,systemFamily,family,ids,...extra})
 }
 // Same-shape, same-token-bag repeated-variable mismatches.
 const specs=[
  ...H.axioms.map(a=>({family:"H",system:H,pattern:a.formula,axiom:a.id,op:"imp"})),
  ...["eq-IDEM","eq-LD","eq-RD"].map(id=>{const s=catalog[id],a=s.axioms[0];return {family:"E",system:s,pattern:id==="eq-IDEM"?a.lhs:a.rhs,axiom:a.id,op:"mul"}}),
  ...R.axioms.filter(a=>["RA3","RA10"].includes(a.id)).map(a=>({family:"R",system:R,pattern:a.lhs,axiom:a.id,op:"comp"}))
 ];
 for(const s of specs){const count={};walk(s.pattern,t=>{if(meta(t))count[t]=(count[t]??0)+1});const repeated=Object.keys(count).filter(k=>count[k]>1).sort()[0];ok(repeated,"repeated meta");
  for(let i=0;i<4;i++){const a=V("p"+i),b=V("q"+i),bindings=Object.fromEntries(Object.keys(count).sort().map((k,j)=>[k,V("r"+i+"_"+j)]));bindings[repeated]=[s.op,a,b];const pos=inst(s.pattern,bindings);let occurrences=0;function corrupt(t){if(meta(t)){if(t===repeated&&++occurrences===2)return [s.op,b,a];return bindings[t]}return t[0]==="v"?t:[t[0],...t.slice(1).map(corrupt)]}const neg=corrupt(s.pattern);
   const K=compile(s.system,{maxNodes:512,maxDepth:64});K.check(pos);K.check(neg);const actual={};ok(match(s.pattern,pos,actual)&&eq(inst(s.pattern,actual),pos)&&!match(s.pattern,neg,{}),"match labels");ok(eq(shape(pos),shape(neg))&&eq(bag(pos),bag(neg))&&node(pos)===node(neg),"shortcut match");
   if(s.family==="H"){const a=K.derive([],{op:"AX",axiom:s.axiom,subst:actual});ok(eq(a.formula,pos),"AX instance")}
   const e=[{system:s.system,pattern:s.pattern,term:pos},{system:s.system,pattern:s.pattern,term:neg}],l=[{value:true,bindings:actual},{value:false,bindings:null}];if(i%2){e.reverse();l.reverse()}addPair("schema_match",s.family,s.axiom,e,l,{sameShape:true,sameTokenBag:true});
  }
 }
 // Semantic relation oracle: exhaustive Boolean valuations over both formulas.
 function truth(A,B,task){const names=[...new Set([...atoms(A),...atoms(B)])].sort();ok(names.length<=12,"truth table bound");function evalF(t,m){if(t[0]==="v")return m[t[1]];if(t[0]==="bot")return false;return !evalF(t[1],m)||evalF(t[2],m)}
  let countermodel=null,trueA=0,trueB=0,comparisons=0;for(let bits=0;bits<2**names.length;bits++){const m=Object.fromEntries(names.map((n,i)=>[n,!!(bits&(1<<i))])),a=evalF(A,m),b=evalF(B,m);trueA+=+a;trueB+=+b;comparisons++;if(countermodel===null&&(task==="entails"?a&&!b:a!==b))countermodel=m}
  return {value:countermodel===null,countermodel,valuations:comparisons,trueA,trueB,nontrivial:trueA>0&&trueB>0&&trueA<comparisons&&trueB<comparisons}
 }
 for(let i=0;i<4;i++){const p=V("p"+i),q=V("q"+i),r=V("r"+i),A=i%2?I(p,V("s"+i)):p,B=q,C=r;
  const variants=[
   ["contraposition",I(A,B),I(N(B),N(A)),I(N(A),N(B))],
   ["argument_permutation",I(A,I(B,C)),I(B,I(A,C)),I(B,I(C,A))],
   ["double_negation",I(A,B),N(N(I(A,B))),N(N(I(B,A)))]
  ];
  for(const [family,left,positive,negative] of variants){const a=truth(left,positive,"equivalent"),b=truth(left,negative,"equivalent");ok(a.value&&!b.value&&a.nontrivial&&b.nontrivial,"semantic equivalence");ok(eq(bag(positive),bag(negative)),"equiv bag");const e=[{system:H,left,right:positive},{system:H,left,right:negative}],l=[a,b];if(i%2){e.reverse();l.reverse()}addPair("equivalent","H",family,e,l,{sameRightTokenBag:true,sameRightShape:eq(shape(positive),shape(negative))})}
  const entails=[["weakening",A,I(B,A)],["conjunction_projection",N(I(A,N(B))),A],["implication_weakening",I(A,B),I(A,I(C,B))]];
  for(const [family,left,right] of entails){const a=truth(left,right,"entails"),b=truth(right,left,"entails");ok(a.value&&!b.value&&a.nontrivial&&b.nontrivial,"directional relation");const e=[{system:H,left,right},{system:H,left:right,right:left}],l=[a,b];if(i%2){e.reverse();l.reverse()}addPair("entails","H",family,e,l,{sameCombinedTokenBag:true,reversed:true})}
 }
 // Rule conditioning: identical goal/candidate IDs and system ID, permute
 // supplied rule definitions. Both outputs must be verified by the kernel.
 function stepSwitch(family,system,first,second,term,goal,subst){
  const base={...system,id:"t5-"+family+"-rule-switch",axioms:[]},kind=system.kind;
  const mk=(a,id)=>({...a,id}),sa={...base,axioms:[mk(first,"R0"),mk(second,"R1")]},sb={...base,axioms:[mk(second,"R0"),mk(first,"R1")]};
  const candidates=kind==="hilbert"?["R0","R1"].map(axiom=>({op:"AX",axiom,subst})):["R0","R1"].map(axiom=>({op:"REWRITE",p:0,axiom,direction:"forward",path:[],subst}));
  const examples=[],expected=[];
  for(const [i,s] of [sa,sb].entries()){const K=compile(s,{maxNodes:512,maxDepth:64,maxLines:256}),prefix=kind==="hilbert"?[]:[{op:"REFL",term}],ledger=prefix.map(a=>K.derive([],a));const valid=[],target=[];
   for(const [j,a] of candidates.entries()){try{const q=K.derive(ledger,a);valid.push(j);if(eq(q,goal)){target.push(j);ok(eq(K.verify(K.certificate([...prefix,a])),goal),"step witness")}}catch(e){if(e.message==="step witness")throw e}}
   ok(eq(target,[i]),"rule switch not exclusive "+family+" "+first.id);examples.push({system:s,ledger,goal,candidates});expected.push({indices:target,legalIndices:valid})
  }
  addPair("rule_conditioned_step",family,first.id,examples,expected,{sameGoal:true,sameCandidates:true,ruleMappingChanged:true})
 }
 for(let i=0;i<2;i++){const a=H.axioms[i===0?0:2],b=H.axioms[i===0?2:0],subst={"?x":V("p"+i),"?y":V("q"+i)};stepSwitch("H",H,a,b,null,{formula:inst(a.formula,subst)},subst)}
 for(const [family,ss] of [["E",["eq-COMM","eq-ASSOC","eq-LD","eq-RD","eq-IDEM","eq-MEDIAL"].map(id=>catalog[id])],["R",[R]]]){
  const list=family==="E"?ss.map(s=>[s,s.axioms[0]]):R.axioms.filter(a=>["RA1","RA2","RA4","RA5","RA7","RA9"].includes(a.id)).map(a=>[R,a]);
  for(const [s,a] of list){const names=new Set();walk(a.lhs,t=>{if(meta(t))names.add(t)});walk(a.rhs,t=>{if(meta(t))names.add(t)});const subst=Object.fromEntries([...names].sort().map((k,i)=>[k,V("p"+i)])),left=inst(a.lhs,subst),right=inst(a.rhs,subst);ok(!eq(left,right),"trivial rewrite");stepSwitch(family,s,a,{id:a.id+"-reverse",lhs:a.rhs,rhs:a.lhs},left,{lhs:left,rhs:right},subst)}
 }
 // Exact relation scorer, pair-level all-correct, separate binding extraction.
 function score(predictions){const by=new Map();for(const p of predictions){ok(!by.has(p.id),"duplicate prediction");by.set(p.id,p)}const out={},correct=new Map();for(const l of labels){const p=by.get(l.id),k=l.task+"/"+l.systemFamily,g=out[k]??={rows:0,correct:0,pairs:0,bothCorrect:0,positiveBindingRows:0,exactBindings:0,missing:0};g.rows++;if(!p)g.missing++;const yes=!!p&&(l.task==="rule_conditioned_step"?eq(p.indices,l.indices):typeof p.value==="boolean"&&p.value===l.value);g.correct+=+yes;correct.set(l.id,yes);if(l.task==="schema_match"&&l.value){g.positiveBindingRows++;g.exactBindings+=+(!!p&&yes&&eq(Object.entries(p.bindings??{}).sort(),Object.entries(l.bindings).sort()))}}
  for(const p of pairs){const g=out[p.task+"/"+p.systemFamily];g.pairs++;g.bothCorrect+=+p.ids.every(id=>correct.get(id))}return out
 }
 const oracle=score(labels.map(l=>({id:l.id,...(l.task==="rule_conditioned_step"?{indices:l.indices}:{value:l.value,bindings:l.bindings})}))),constant=score(obs.map(r=>({id:r.id,value:true,indices:[0]}))),length=score(obs.map(r=>({id:r.id,value:r.observation.task==="entails"?node(r.observation.right)>=node(r.observation.left):true,indices:[0]}))),missing=score([]);
 ok(Object.values(oracle).every(g=>g.correct===g.rows&&g.bothCorrect===g.pairs&&g.exactBindings===g.positiveBindingRows),"oracle scores");
 ok(Object.values(constant).every(g=>g.correct*2===g.rows&&g.bothCorrect===0),"balanced pairs");
 const summary={rows:obs.length,pairs:pairs.length,byTask:obs.reduce((m,r)=>(m[r.observation.task]=(m[r.observation.task]??0)+1,m),{}),oracle,constant,length,missing,truthTableValuations:labels.reduce((n,l)=>n+(l.valuations??0),0),verifiedRuleWitnesses:labels.filter(l=>l.task==="rule_conditioned_step").length};
 return {summary,observations:obs,labels,pairs,notes:["Public small matched calibration only. Schema nonmatch is not semantic falsehood; entailment/equivalence use exhaustive truth tables over nonconstant truth functions and explicit negative assignments. Rule switch tests local action conditioning, not theorem nonderivability after ablation.","Matched groups must remain together. Rule names and fixed system IDs deliberately do not identify the correct candidate; both definitions supplied. Shared primitive schemas and synthetic families mean no independent transfer claim.","Future H2: freeze process-pretrained and matched endpoint-only/random cores; identical observation encoding and common parameter/update-budget readouts, separate frozen/readout and fine-tuned arms; no teacher certificate input. T5 latent/intervention panels require trained checkpoints and remain deferred."]}
}
