// T5-R: immutable v1 retained. Replace shortcut-prone semantic pairs; add
// genuine equational entailment under an axiom ablation. No model training.
export function buildT5Refined(systems,compile,v1Observations,v1Labels,catalog,eArchive){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(v,m)=>{if(!v)throw Error(m)},V=n=>["v",n],I=(a,b)=>["imp",a,b],N=a=>I(a,["bot"]),H=systems().hilbert;
 const node=t=>t[0]==="v"?1:1+t.slice(1).reduce((s,x)=>s+node(x),0);
 const shape=t=>t[0]==="v"?["v"]:[t[0],...t.slice(1).map(shape)];
 const bag=t=>{const a=[];function go(x){a.push(x[0]==="v"?"v:"+x[1]:x[0]);if(x[0]!=="v")x.slice(1).forEach(go)}go(t);return a.sort()};
 const old=Object.fromEntries(v1Labels.labels.map(l=>[l.id,l])),obs=v1Observations.observations.filter(r=>["schema_match","rule_conditioned_step"].includes(r.observation.task)),labels=obs.map(r=>old[r.id]),pairs=v1Labels.pairs.filter(r=>["schema_match","rule_conditioned_step"].includes(r.task));
 const seen=new Set(obs.map(x=>J(x.observation)));let serial=0;
 function pair(task,family,systemFamily,a,b,la,lb,meta={}){const id="t5r-"+String(++serial).padStart(3,"0"),examples=[a,b],truth=[la,lb],ids=[];if(serial%2===0){examples.reverse();truth.reverse()}
  for(let i=0;i<2;i++){const o={task,...examples[i]},key=J(o),rid=id+"-"+(i+1);ok(!seen.has(key),"duplicate "+rid);seen.add(key);ids.push(rid);obs.push({id:rid,observation:o});labels.push({id:rid,pair:id,task,systemFamily,family,...truth[i]})}pairs.push({id,task,systemFamily,family,ids,...meta})
 }
 function truth(A,B,task){const ns=[...new Set([...bag(A),...bag(B)].filter(x=>x.startsWith("v:")).map(x=>x.slice(2)))].sort();const ev=(t,m)=>t[0]==="v"?m[t[1]]:t[0]==="bot"?false:!ev(t[1],m)||ev(t[2],m);let countermodel=null,a=0,b=0;for(let k=0;k<2**ns.length;k++){const m=Object.fromEntries(ns.map((n,i)=>[n,!!(k&(1<<i))])),x=ev(A,m),y=ev(B,m);a+=+x;b+=+y;if(countermodel===null&&(task==="entails"?x&&!y:x!==y))countermodel=m}const valuations=2**ns.length;ok(a>0&&a<valuations&&b>0&&b<valuations,"trivial semantics");return {value:countermodel===null,countermodel,valuations}}
 for(let i=0;i<4;i++){const term=(c)=>i%2?I(V(c+i),V(c+"b"+i)):V(c+i),A=term("p"),B=term("q"),C=term("r");
  const eqs=[["contraposition",I(A,B),I(N(B),N(A)),I(N(A),N(B))],["argument_permutation",I(A,I(B,C)),I(B,I(A,C)),I(B,I(C,A))],["double_negation",I(A,B),N(N(I(A,B))),N(N(I(B,A)))]];
  for(const [f,left,pos,neg] of eqs){const a=truth(left,pos,"equivalent"),b=truth(left,neg,"equivalent");ok(a.value&&!b.value&&eq(shape(pos),shape(neg))&&eq(bag(pos),bag(neg)),"equiv match");pair("equivalent",f,"H",{system:H,left,right:pos},{system:H,left,right:neg},a,b,{sameRightShape:true,sameRightTokenBag:true})}
  // Strict entailment under equal full formula shape, size and atom multiset.
  // Reversal gives the negative; repeated atom placement determines truth.
  const en=[["nested_swap",I(A,I(I(B,A),C)),I(A,I(I(A,B),C))],["paired_implications",I(I(A,A),I(B,C)),I(I(A,B),I(A,C))],["antecedent_swap",I(I(A,I(B,A)),C),I(I(A,I(A,B)),C)]];
  for(const [f,left,right] of en){const a=truth(left,right,"entails"),b=truth(right,left,"entails");ok(a.value&&!b.value&&eq(shape(left),shape(right))&&eq(bag(left),bag(right))&&node(left)===node(right),"entail match");pair("entails",f,"H",{system:H,left,right},{system:H,left:right,right:left},a,b,{sameShape:true,sameTokenBag:true,reversed:true})}
 }
 // Verify finite algebra models for pure single binary-operation signatures.
 function checkModel(s,left,right,cm){const n=cm.baseSize,T=cm.table;ok(Number.isInteger(n)&&n>=2&&T.length===n*n&&T.every(x=>Number.isInteger(x)&&x>=0&&x<n),"table");const ev=(t,m)=>typeof t==="string"?m[t]:t[0]==="v"?m[t[1]]:T[ev(t[1],m)*n+ev(t[2],m)];
  const meta=t=>typeof t==="string"?[t]:t[0]==="v"?[]:t.slice(1).flatMap(meta);let checks=0;
  for(const a of s.axioms){const names=[...new Set([...meta(a.lhs),...meta(a.rhs)])];for(let k=0;k<n**names.length;k++){let x=k,m={};for(const name of names){m[name]=x%n;x=Math.floor(x/n)}checks++;if(ev(a.lhs,m)!==ev(a.rhs,m))return {valid:false,checks}}}
  return {valid:ev(left,cm.assignment)!==ev(right,cm.assignment),checks}
 }
 const laws=new Set(),sources=[];
 for(const r of eArchive.filter(r=>r.type==="axiom_switch_validity")){
  if(laws.has(r.meta.removedAxiom)||laws.size>=6)continue;const a=r.observation.a,b=r.observation.b,sa=catalog[a.system],sb=catalog[b.system],cm=r.label.b.countermodel;if(!sa||!sb||J(sa.signature)!==J({mul:2})||J(sb.signature)!==J({mul:2})||!eq(a.start,b.start)||!eq(a.goal,b.goal))continue;
  const K=compile(sa,{maxNodes:512,maxDepth:64,maxLines:256}),m=K.moves(a.start).find(x=>eq(x.next,a.goal));if(!m)continue;
  const {next,...z}=m,program=[{op:"REFL",term:a.start},{op:"REWRITE",p:0,...z}],c=K.certificate(program);ok(eq(K.verify(c),{lhs:a.start,rhs:a.goal}),"positive witness");
  const v=checkModel(sb,b.start,b.goal,cm);ok(v.valid,"countermodel");
  // Same visible ID, explicit changed axiom set; same start/goal.
  const left={system:{...sa,id:"t5r-eq-axiom-set"},left:a.start,right:a.goal},right={system:{...sb,id:"t5r-eq-axiom-set"},left:b.start,right:b.goal};
  pair("equality_entailment",r.meta.removedAxiom,"E",left,right,{value:true,program},{value:false,countermodel:cm,axiomValuations:v.checks},{source:r.id,removedAxiom:r.meta.removedAxiom});laws.add(r.meta.removedAxiom);sources.push(r.id)
 }
 ok(laws.size===6,"ablation quota");
 // Deterministic shuffled presentation order; pair IDs and labels remain private.
 let seed=8052026;for(let i=obs.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=Math.floor(seed/4294967296*(i+1));[obs[i],obs[j]]=[obs[j],obs[i]]}
 return {observations:obs,labels,pairs,summary:{rows:obs.length,pairs:pairs.length,byTask:obs.reduce((m,r)=>(m[r.observation.task]=(m[r.observation.task]??0)+1,m),{}),sources,truthTableValuations:labels.reduce((s,r)=>s+(r.valuations??0),0),positiveEqualities:labels.filter(l=>l.task==="equality_entailment"&&l.value).length,negativeEqualities:labels.filter(l=>l.task==="equality_entailment"&&!l.value).length},notes:["V1 schema/rule pairs unchanged; revised equivalence and entailment matched on full shape/token bag as specified. Equal-length entailment removes length comparator advantage, not all possible shortcuts.","Equality pairs reuse B006 calibration; positive E013 direct rewrite witness, negative finite algebra satisfies all retained axioms and refutes target equality. Same system ID hides label-by-ID shortcut. RA rule-switch still local step only, not semantic ablation.","Public development only; strip join IDs and family metadata before prediction; preserve paired groups."]}
}
export function scoreT5(labels,pairs,predictions){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(v,m)=>{if(!v)throw Error(m)},known=new Set(labels.map(l=>l.id)),by=new Map(),correct=new Map(),out={};
 for(const p of predictions){ok(known.has(p.id)&&!by.has(p.id),"unknown or duplicate prediction");by.set(p.id,p)}
 for(const l of labels){const p=by.get(l.id),k=l.task+"/"+l.systemFamily,g=out[k]??={rows:0,correct:0,pairs:0,bothCorrect:0,positiveBindingRows:0,exactBindings:0,missing:0};g.rows++;if(!p)g.missing++;const yes=!!p&&(l.task==="rule_conditioned_step"?eq(p.indices,l.indices):typeof p.value==="boolean"&&p.value===l.value);g.correct+=+yes;correct.set(l.id,yes);if(l.task==="schema_match"&&l.value){g.positiveBindingRows++;g.exactBindings+=+(!!p&&yes&&eq(Object.entries(p.bindings??{}).sort(),Object.entries(l.bindings).sort()))}}
 for(const p of pairs){const g=out[p.task+"/"+p.systemFamily];g.pairs++;g.bothCorrect+=+p.ids.every(id=>correct.get(id))}
 return out
}
export function runT5Symbolic(compile,observations){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),meta=t=>typeof t==="string"&&t.startsWith("?");
 const atom=t=>t[0]==="v"?[t[1]]:t.slice(1).flatMap(atom);
 function match(p,t,e){if(meta(p)){if(Object.hasOwn(e,p))return eq(e[p],t);e[p]=t;return true}return Array.isArray(p)&&Array.isArray(t)&&p[0]===t[0]&&p.length===t.length&&(p[0]==="v"?eq(p,t):p.slice(1).every((x,i)=>match(x,t[i+1],e)))}
 const metrics={patternMatches:0,truthAssignments:0,stepDeriveCalls:0,equalityMovesCalls:0,equalityCertificateReplayCalls:0,algebraTables:0,algebraAxiomValuations:0,algebraTargetValuations:0};
 const predictions=observations.map(({id,observation:o})=>{
  if(o.task==="schema_match"){metrics.patternMatches++;const bindings={},value=match(o.pattern,o.term,bindings);return {id,value,bindings:value?bindings:null}}
  if(o.task==="rule_conditioned_step"){const K=compile(o.system,{maxNodes:512,maxDepth:64});const indices=[];for(const [i,a] of o.candidates.entries()){metrics.stepDeriveCalls++;try{if(eq(K.derive(o.ledger,a),o.goal))indices.push(i)}catch{}}return {id,indices}}
  if(o.task==="equality_entailment"){const K=compile(o.system,{maxNodes:512,maxDepth:64});metrics.equalityMovesCalls++;const m=K.moves(o.left).find(x=>eq(x.next,o.right));if(m){const {next,...a}=m,p=[{op:"REFL",term:o.left},{op:"REWRITE",p:0,...a}];const c=K.certificate(p);metrics.equalityCertificateReplayCalls+=4;if(!eq(K.verify(c),{lhs:o.left,rhs:o.right}))throw Error("equality witness");return {id,value:true}}
   // Independent exhaustive two-element binary tables. No private countermodel.
   const names=[...new Set([...atom(o.left),...atom(o.right)])],patternVars=t=>typeof t==="string"?[t]:t[0]==="v"?[]:t.slice(1).flatMap(patternVars),assignment=(xs,k)=>Object.fromEntries(xs.map((x,i)=>[x,(k>>i)&1]));
   for(let bits=0;bits<16;bits++){metrics.algebraTables++;const T=Array.from({length:4},(_,i)=>(bits>>i)&1),ev=(t,m)=>typeof t==="string"?m[t]:t[0]==="v"?m[t[1]]:T[ev(t[1],m)*2+ev(t[2],m)];let valid=true;
    for(const a of o.system.axioms){const xs=[...new Set([...patternVars(a.lhs),...patternVars(a.rhs)])];for(let k=0;k<2**xs.length;k++){metrics.algebraAxiomValuations++;const m=assignment(xs,k);if(ev(a.lhs,m)!==ev(a.rhs,m)){valid=false;break}}if(!valid)break}
    if(valid)for(let k=0;k<2**names.length;k++){metrics.algebraTargetValuations++;const m=assignment(names,k);if(ev(o.left,m)!==ev(o.right,m))return {id,value:false,countermodel:{baseSize:2,table:T,assignment:m}}}
   }return {id,value:null}
  }
  const names=[...new Set([...atom(o.left),...atom(o.right)])],ev=(t,m)=>t[0]==="v"?m[t[1]]:t[0]==="bot"?false:!ev(t[1],m)||ev(t[2],m);
  for(let k=0;k<2**names.length;k++){metrics.truthAssignments++;const m=Object.fromEntries(names.map((n,i)=>[n,!!(k&(1<<i))])),a=ev(o.left,m),b=ev(o.right,m);if(o.task==="entails"?a&&!b:a!==b)return {id,value:false,countermodel:m}}return {id,value:true}
 });
 return {predictions,metrics}
}
