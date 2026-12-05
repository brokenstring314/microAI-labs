// A8.4 public pilot. Target-first Horn-like classical proof search plus closed-lemma composition.
function buildClassicalPilot(bank,alts,publicFresh,nd,b005,b006,systems,compile,{seed=804,attempts=1600,quota=24,lemmaAttempts=10000,lemmaQuota=64}={}){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(x,m)=>{if(!x)throw Error(m)},V=n=>["v",n],I=(a,b)=>["imp",a,b],N=a=>I(a,["bot"]),sys=systems().hilbert,H=compile(sys,{maxNodes:4096,maxDepth:128,maxLines:4096});
 const ax=(id,x,y,z)=>({op:"AX",axiom:id,subst:id==="AX2"?{"?x":x,"?y":y,"?z":z}:{"?x":x,"?y":y}}),mp=(p,q)=>({op:"MP",p,q});
 let state=seed>>>0;const rand=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n)},pick=a=>a[rand(a.length)];
 function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
 const nodeCount=t=>t[0]==="v"?1:1+t.slice(1).reduce((n,x)=>n+nodeCount(x),0),fd=t=>t[0]==="v"||t.length===1?0:1+Math.max(...t.slice(1).map(fd));
 function norm(t,m=new Map()){if(t[0]==="v"){if(!m.has(t[1]))m.set(t[1],V("a"+m.size));return m.get(t[1])}return [t[0],...t.slice(1).map(x=>norm(x,m))]}
 const alpha=t=>J(norm(t)),contains=(t,x)=>eq(t,x)||t[0]!=="v"&&t.slice(1).some(y=>contains(y,x));
 function match(a,b,m){if(a[0]==="v"){const k=a[1],s=J(b);if(m.has(k))return m.get(k)===s;m.set(k,s);return true}return a[0]===b[0]&&a.length===b.length&&a.slice(1).every((x,i)=>match(x,b[i+1],m))}
 const related=(a,b)=>match(a,b,new Map())||match(b,a,new Map());
 const source=[...bank.records,...alts.records],blocked=[...source.map(r=>r.teacher.endpoint),...publicFresh.map(r=>r.goal),...nd.map(r=>r.goal),...b005.filter(r=>r.certificate).map(r=>r.goal),...b006.filter(r=>r.type==="derive").map(r=>r.observation.goal)];
 const blockedGoals=[...new Map(blocked.map(t=>[alpha(t),t])).values()],blockedShapes=new Set([...source.map(r=>r.metadata.shape),...publicFresh.map(r=>r.shape),...nd.map(r=>r.metrics.shape)].filter(Boolean));
 const baseJudgements=new Set(source.flatMap(r=>r.teacher.certificate.steps.map(s=>alpha(s.judgement.formula))));
 // Exact interned unfolded labeled and unlabeled trees, with safe expansion cap for materialized strings.
 const ti=new Map(),tl=[],si=new Map(),sl=[];
 function intern(m,l,k,n){if(!m.has(k)){m.set(k,l.length);l.push(n)}return m.get(k)}
 function metrics(c){const ts=[],ss=[],ds=[],shape=[],refs=Array(c.steps.length).fill(0),sub=new Set();let maxNodes=0,maxFormulaDepth=0,AX3=0;
  for(const [i,s] of c.steps.entries()){const a=s.action,t=s.judgement.formula;maxNodes=Math.max(maxNodes,nodeCount(t));maxFormulaDepth=Math.max(maxFormulaDepth,fd(t));if(a.op==="AX"){AX3+=+(a.axiom==="AX3");ts.push(intern(ti,tl,a.axiom,1));ss.push(intern(si,sl,"A",1));ds.push(0);shape.push("A")}else{refs[a.p]++;refs[a.q]++;ts.push(intern(ti,tl,"D:"+ts[a.q]+":"+ts[a.p],Math.min(Number.MAX_SAFE_INTEGER,1+tl[ts[a.q]]+tl[ts[a.p]])));ss.push(intern(si,sl,"D:"+ss[a.q]+":"+ss[a.p],Math.min(Number.MAX_SAFE_INTEGER,1+sl[ss[a.q]]+sl[ss[a.p]])));ds.push(1+Math.max(ds[a.p],ds[a.q]));const a1=shape[a.q],a2=shape[a.p];shape.push(a1!==null&&a2!==null&&a1.length+a2.length+1<=100000?"D"+a1+a2:null);if(i<c.steps.length-1)sub.add(ts[i])}}
  return {tree:ts.at(-1),shapeId:ss.at(-1),shape:shape.at(-1),expandedLines:tl[ts.at(-1)],lines:c.steps.length,depth:ds.at(-1),maxNodes,maxFormulaDepth,AX3,reusedDerived:refs.filter((n,i)=>n>1&&c.steps[i].action.op==="MP").length,sub}
 }
 // Goal is sampled first as a list of literal assumptions and Horn-like implication premises.
 // Backward/least-cost fixed point uses only the declared premises and target, not an annotated path.
 function problem(family){
  const n=family==="chain"?3+rand(4):family==="diamond"?4+rand(3):family==="merge"?4+rand(3):family==="layered"?5+rand(3):family==="alternate"?4+rand(3):4+rand(4);
  const atoms=Array.from({length:n},(_,i)=>V("p"+i)),lit=atoms.map((a,i)=>family==="signed"&&rand(3)===0?N(a):a),prem=[],edges=[];
  const add=(args,b,cl=false)=>{if(cl&&args.length===1)prem.push(I(N(lit[b]),N(lit[args[0]])));else prem.push(args.reduceRight((t,i)=>I(lit[i],t),lit[b]));edges.push({args,b,cl})};
  let starts=[0];if(family==="merge")starts=[0,1];
  for(const i of starts)prem.push(lit[i]);
  if(family==="chain"||family==="signed"){for(let i=1;i<n;i++)add([i-1],i,i===1||rand(2)===0)}
  else if(family==="diamond"){add([0],1,true);add([0],2,rand(2)===0);add([1,2],3);for(let i=4;i<n;i++)add([i-1],i,rand(2)===0)}
  else if(family==="merge"){add([0],2,true);add([1,2],3);for(let i=4;i<n;i++)add(rand(2)?[i-1]:[1,i-1],i,rand(2)===0)}
  else if(family==="layered"){add([0],1,true);add([0,1],2);for(let i=3;i<n;i++)add(rand(2)?[i-1,rand(i-1)]:[i-1],i,rand(2)===0)}
  else if(family==="alternate"){add([0],1,true);add([0],2,true);add([1],3,rand(2)===0);add([2],3,rand(2)===0);for(let i=4;i<n;i++)add([i-1],i,true)}
  // Permutation of antecedents is part of goal, not a proof-search hint.
  const ps=shuffle(prem),target=lit.at(-1),goal=ps.reduceRight((t,x)=>I(x,t),target);
  return {premises:ps,target,goal,literals:lit}
 }
 function solve(P){
  const {premises, target,literals}=P,keys=new Map(literals.map((x,i)=>[J(x),i])),rules=[];
  // Parse the supplied formulas; classical candidates are recognized by exact AX3 antecedent.
  for(const [i,p] of premises.entries()){
   if(keys.has(J(p)))rules.push({i,args:[],out:keys.get(J(p)),classical:false});
   let x=p,args=[];while(x[0]==="imp"&&keys.has(J(x[1]))){args.push(keys.get(J(x[1])));x=x[2];if(keys.has(J(x)))rules.push({i,args:[...args],out:keys.get(J(x)),classical:false})}
   for(let a=0;a<literals.length;a++)for(let b=0;b<literals.length;b++)if(eq(p,I(N(literals[b]),N(literals[a]))))rules.push({i,args:[a],out:b,classical:true})
  }
  const best=Array(literals.length).fill(null);let changed=true,passes=0;
  while(changed&&passes++<literals.length+1){changed=false;for(const r of rules){if(!r.args.every(i=>best[i]))continue;const children=r.args.map(i=>best[i]),cost=1+(r.classical?2:0)+r.args.length+children.reduce((n,x)=>n+x.cost,0);if(!best[r.out]||cost<best[r.out].cost){best[r.out]={rule:r,children,cost};changed=true}}}
  return {plan:best[keys.get(J(target))],rules:rules.length,passes}
 }
 function compilePlan(P,plan){
  let uid=0;const map=new Map();
  function mk(a,f,deps,parents=[]){const k=J([a,parents.map(p=>p.id)]);if(map.has(k))return map.get(k);const x={id:++uid,a,f,deps,parents};map.set(k,x);return x}
  const axi=(a)=>mk(a,H.derive([],a).formula,new Set()),A=(id,x,y,z)=>axi(ax(id,x,y,z));
  function ap(f,x){ok(f.f[0]==="imp"&&eq(f.f[1],x.f),"application");return mk({op:"MP"},f.f[2],new Set([...f.deps,...x.deps]),[x,f])}
  const assumptions=P.premises.map((f,i)=>mk({op:"ASSUME",i},f,new Set([i])));
  function go(t){const r=t.rule;let f=assumptions[r.i];if(r.classical)f=ap(A("AX3",P.literals[r.out],P.literals[r.args[0]]),f);for(const child of t.children)f=ap(f,go(child));return f}
  function ident(t){return ap(ap(A("AX2",t,I(t,t),t),A("AX1",t,I(t,t))),A("AX1",t,t))}
  let eta=0;
  function abstract(root,i,t){const memo=new Map();function f(n){if(memo.has(n.id))return memo.get(n.id);let z;
    if(!n.deps.has(i))z=ap(A("AX1",n.f,t),n);
    else if(n.a.op==="ASSUME"){ok(n.a.i===i&&eq(n.f,t),"discharge");z=ident(t)}
    else {const [x,g]=n.parents;
      if(x.a.op==="ASSUME"&&x.a.i===i&&!g.deps.has(i)){eta++;z=g}
      else z=ap(ap(A("AX2",t,x.f,n.f),f(g)),f(x))
    }memo.set(n.id,z);return z}return f(root)}
  let root=go(plan);for(let i=P.premises.length-1;i>=0;i--)root=abstract(root,i,P.premises[i]);ok(!root.deps.size&&eq(root.f,P.goal),"closed target");
  const order=[],seen=new Map();function visit(x){if(seen.has(x.id))return seen.get(x.id);ok(x.a.op!=="ASSUME","open assumption");const ps=x.parents.map(visit),i=order.length;seen.set(x.id,i);order.push(x.a.op==="MP"?mp(ps[0],ps[1]):x.a);return i}
  visit(root);ok(order.length<=512,"pilot line bound");const cert=H.certificate(order);ok(eq(H.verify(cert),{formula:P.goal}),"kernel goal");return {cert,eta}
 }
 const records=[],structs=[],acceptedGoals=[],acceptedShapes=new Set(),library=[],libSeen=new Set(),families=["chain","diamond","merge","layered","alternate","signed"],byFamily=Object.fromEntries(families.map(x=>[x,0])),audit={targetAttempts:0,noPlan:0,typedBounds:0,nonClassical:0,knownGoal:0,knownJudgement:0,panelGoal:0,knownShape:0,panelShape:0,copyRisk:0,acceptedTarget:0,lemmaAttempts:0,lemmaUnifySuccess:0,lemmaUnifyFailure:0,lemmaBounds:0,acceptedLemma:0,libraryRows:0};
 function keepLibrary(c,g,s,origin){const k=alpha(g)+"|"+s.shape;if(libSeen.has(k)||c.steps.length>125||library.length>=256)return;libSeen.add(k);library.push({certificate:c,goal:g,origin});audit.libraryRows++}
 function admit(c,g,s,family,provenance){
  if(blockedGoals.some(t=>related(t,g))){audit.knownGoal++;return false}if(baseJudgements.has(alpha(g))){audit.knownJudgement++;return false}if(acceptedGoals.some(t=>related(t,g))){audit.panelGoal++;return false}
  if(blockedShapes.has(s.shape)){audit.knownShape++;return false}if(acceptedShapes.has(s.shapeId)){audit.panelShape++;return false}
  if(c.steps.at(-1).action.op!=="MP"||c.steps.slice(0,-1).some(x=>eq(x.judgement.formula,g))||c.steps.some(x=>x.action.op==="AX"&&Object.values(x.action.subst).some(t=>contains(t,g)))){audit.copyRisk++;return false}
  ok(eq(H.verify(c),{formula:g}),"certificate");const id="a8-classical-"+String(records.length+1).padStart(4,"0");
  const {sub,tree,shapeId,...m}=s;records.push({id,family,goal:g,metrics:m,provenance,certificate:c});structs.push(s);acceptedGoals.push(g);acceptedShapes.add(shapeId);return true
 }
 // Library is built independently from target-first searches, including quarantined candidates.
 // Do not count composition descendants as independent of their library parents.
 for(let i=0;i<attempts;i++){const f=families[i%families.length];if(byFamily[f]>=quota)continue;audit.targetAttempts++;const P=problem(f),plan=solve(P);if(!plan.plan){audit.noPlan++;continue}if(nodeCount(P.goal)>129){audit.typedBounds++;continue}let x;try{x=compilePlan(P,plan.plan)}catch(e){if(/limit|bound/.test(e.message)){audit.typedBounds++;continue}throw e}
  const s=metrics(x.cert);if(!s.AX3){audit.nonClassical++;continue}keepLibrary(x.cert,P.goal,s,{kind:"target",family:f,attempt:i,problem:P});
  if(admit(x.cert,P.goal,s,"target_"+f,{kind:"target",attempt:i,problem:P,searchRules:plan.rules,searchPasses:plan.passes,etaReductions:x.eta})){byFamily[f]++;audit.acceptedTarget++}
 }
 // Additional library seeds: actual AX instances, not historical certificates.
 for(const a of sys.axioms){const action=ax(a.id,V("x"),V("y"),V("z")),c=H.certificate([action]);keepLibrary(c,c.steps[0].judgement.formula,metrics(c),{kind:"axiom",id:a.id})}
 // Unify a major lemma's endpoint with minor -> result, consistently instantiate *both* complete programs.
 function compose(a,b){
  let next=0,subs=new Map();const fresh=()=>++next,deref=x=>{while(typeof x==="number"&&subs.has(x))x=subs.get(x);return x};
  function from(t,m){if(t[0]==="v"){if(!m.has(t[1]))m.set(t[1],fresh());return m.get(t[1])}return [t[0],...t.slice(1).map(x=>from(x,m))]}
  function occurs(v,t){t=deref(t);return v===t||Array.isArray(t)&&t.slice(1).some(x=>occurs(v,x))}
  function un(a,b){a=deref(a);b=deref(b);if(a===b)return true;if(typeof a==="number"){if(occurs(a,b))return false;subs.set(a,b);return true}if(typeof b==="number")return un(b,a);return a[0]===b[0]&&a.length===b.length&&a.slice(1).every((x,i)=>un(x,b[i+1]))}
  const ma=new Map(),mb=new Map(),major=from(a.goal,ma),minor=from(b.goal,mb),g=fresh();if(!un(major,I(minor,g)))return null;audit.lemmaUnifySuccess++;
  const names=new Map();function lower(t){let n=0;function f(x){ok(++n<=4096,"formula bound");x=deref(x);if(typeof x==="number"){if(!names.has(x))names.set(x,V("a"+names.size));return names.get(x)}return [x[0],...x.slice(1).map(f)]}return f(t)}
  const goal=lower(g);if(nodeCount(goal)>129)return {bound:true};const program=[];
  // exact DAG hash-consing, after uniform substitution. No padding.
  const seen=new Map();function add(action){const k=J(action);if(!seen.has(k)){seen.set(k,program.length);program.push(action)}return seen.get(k)}
  function append(r,m){const map=[];for(const s of r.certificate.steps){const a=s.action;map.push(add(a.op==="MP"?mp(map[a.p],map[a.q]):{...a,subst:Object.fromEntries(Object.entries(a.subst).map(([k,v])=>[k,lower(from(v,m))]))}))}return map.at(-1)}
  const q=append(a,ma),p=append(b,mb),end=add(mp(p,q));if(end!==program.length-1||program.length>512)return {bound:true};const c=H.certificate(program);ok(eq(H.verify(c),{formula:goal}),"composition goal");return {c,goal}
 }
 // Prefer a major new lemma and a small independently proved minor; cycle both directions.
 const initialLibrary=library.length,axiomSeeds=library.filter(x=>x.origin.kind==="axiom");for(let i=0;i<lemmaAttempts&&audit.acceptedLemma<lemmaQuota;i++){audit.lemmaAttempts++;
  const a=pick(library),b=i%3===0?pick(axiomSeeds):pick(library);let x;try{x=i%4===0?compose(b,a):compose(a,b)}catch(e){if(/limit|bound/.test(e.message)){audit.lemmaBounds++;continue}throw e}if(!x){audit.lemmaUnifyFailure++;continue}if(x.bound){audit.lemmaBounds++;continue}
  const s=metrics(x.c);if(!s.AX3){audit.nonClassical++;continue}const [major,minor]=i%4===0?[b,a]:[a,b],provenance={kind:"lemma",attempt:i,major:major.origin,minor:minor.origin,majorGoal:major.goal,minorGoal:minor.goal};
  if(admit(x.c,x.goal,s,"lemma_composition",provenance))audit.acceptedLemma++;
 }
 const parent=records.map((_,i)=>i);function find(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i}function union(i,j){i=find(i);j=find(j);if(i!==j)parent[Math.max(i,j)]=Math.min(i,j)}
 let sharedPairs=0,crossMechanism=0;for(let i=0;i<structs.length;i++)for(let j=0;j<i;j++){const a=structs[i],b=structs[j];let longest=0;for(const s of a.sub)if(b.sub.has(s))longest=Math.max(longest,tl[s]);if(longest*2>=Math.min(a.expandedLines,b.expandedLines)){sharedPairs++;crossMechanism+=+(records[i].provenance.kind!==records[j].provenance.kind);union(i,j)}}
 const clusters=new Map();for(let i=0;i<records.length;i++){const k=find(i);if(!clusters.has(k))clusters.set(k,[]);clusters.get(k).push(records[i].id)}
 function summarize(rows){const panels={};for(const r of rows){const m=r.metrics,l=m.lines>73,d=m.depth>18,k=l?(d?"long_deep":"long"):d?"deep":"structural";panels[k]=(panels[k]??0)+1}return {rows:rows.length,panels,lines:rows.reduce((n,r)=>n+r.metrics.lines,0),minLines:rows.length?Math.min(...rows.map(r=>r.metrics.lines)):null,maxLines:Math.max(0,...rows.map(r=>r.metrics.lines)),maxDepth:Math.max(0,...rows.map(r=>r.metrics.depth)),maxFormulaNodes:Math.max(0,...rows.map(r=>r.metrics.maxNodes)),AX3Lines:rows.reduce((n,r)=>n+r.metrics.AX3,0),derivedReuse:rows.filter(r=>r.metrics.reusedDerived>0).length}}
 return {records,clusters:[...clusters.values()],summary:{status:"public_development_only",seed,attempts,quota,lemmaAttempts,lemmaQuota,byFamily,initialLibrary,audit,target:summarize(records.filter(r=>r.provenance.kind==="target")),lemma:summarize(records.filter(r=>r.provenance.kind==="lemma")),overall:summarize(records),correlation:{sharedPairs,crossMechanism,clusterSizes:[...clusters.values()].map(x=>x.length).sort((a,b)=>b-a)},notes:["Target-first premise graph search with literal/Horn rules and classical contraposition via AX3. Assumptions discharged with dependency-aware AX1/AX2 compiler and eta reduction. Not full classical theorem proving; selected target construction is guaranteed by graph design, search recomputes derivation from premise formulas.","Lemma composition uses independent newly proved target lemmas and axioms, consistent unification of both full certificates, hash-consed DAG. Related to condensed detachment, not a different calculus. Parent provenance retained; shared subproof clusters alone do not establish independent source families.","Blocked A1/A2/fresh/ND positive endpoints and full shapes, B005/B006 derive targets, A1/A2 judgement alpha, exact copy risk. Actual augmented training and historical audit separate. Public pilot not sealed."]}}
}
export {buildClassicalPilot};
