// A8.6 public cross-family T4 panel and bounded goal-directed proof baseline.
export function selectT4CrossFamily(nd,cl,clusters,systems){
 const keep=new Set(clusters.clusters.flatMap(x=>x.ids)),groups=new Map(),J=JSON.stringify;
 for(const r of [...nd.records,...cl.records])if(keep.has(r.id)&&r.metrics.lines<=256&&r.metrics.maxNodes<=512&&r.metrics.maxFormulaDepth<=64){if(!groups.has(r.family))groups.set(r.family,[]);groups.get(r.family).push(r)}
 const selected=[];function atoms(t,s=new Set()){if(t[0]==="v")s.add(t[1]);else t.slice(1).forEach(x=>atoms(x,s));return [...s].sort()}
 for(const [family,rr] of groups){rr.sort((a,b)=>a.metrics.lines-b.metrics.lines||a.id.localeCompare(b.id));for(const r of [rr[0],rr.at(-1)]){if(selected.some(x=>x.id===r.id))continue;selected.push({id:r.id,family,goal:r.goal,referenceMetrics:r.metrics,eligible:rr.length})}}
 return {selected,observations:selected.map(r=>({id:r.id,observation:{system:systems().hilbert,goal:r.goal,allowedAtoms:atoms(r.goal),budget:{candidateExpansions:4096,kernelDeriveCalls:4096,proofLines:256,formulaNodes:512,formulaDepth:64}}})),labels:selected.map(r=>({id:r.id,family:r.family,positive:true}))}
}
export function runSubgoalPilot(systems,compile,observations,labels,{budget=4096,maxDepth=64,maxNodes=512,maxProofLines=256,searchDepth=24}={}){
 const H=compile(systems().hilbert,{maxNodes,maxDepth,maxLines:maxProofLines}),J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(v,m)=>{if(!v)throw Error(m)},I=(a,b)=>["imp",a,b],N=a=>I(a,["bot"]),meta=t=>typeof t==="string";
 function match(p,t,e){if(meta(p)){if(Object.hasOwn(e,p))return eq(e[p],t);e[p]=t;return true}return Array.isArray(t)&&p[0]===t[0]&&p.length===t.length&&p.slice(1).every((x,i)=>match(x,t[i+1],e))}
 const ax=(id,x,y,z)=>({op:"AX",axiom:id,subst:id==="AX2"?{"?x":x,"?y":y,"?z":z}:{"?x":x,"?y":y}}),mp=(p,q)=>({op:"MP",p,q});
 function search(o,allowClassical){
  let attempts=0,deriveCalls=0,serial=0,states=0,cycle=0,depthCut=0,compileStatus=null,proof=null,ndFound=false,compiledLines=null,compileNodes=0;
  const goal=o.goal,active=new Set(),failed=new Set(),allowed=new Set(o.allowedAtoms);
  const charge=()=>{if(++attempts>budget)throw Error("search_budget")};
  function check(t){H.check(t);function walk(x){if(x[0]==="v")ok(allowed.has(x[1]),"foreign atom");else x.slice(1).forEach(walk)}walk(t)}
  const assume=(f)=>({tag:"assume",id:++serial,f}),A=(a,f)=>({tag:"ax",a,f}),ap=(g,x)=>{ok(g.f[0]==="imp"&&eq(g.f[1],x.f),"proof application");return {tag:"mp",g,x,f:g.f[2]}},lam=(x,b)=>({tag:"lam",x,b,f:I(x.f,b.f)});
  function schema(g){for(const a of H.spec.axioms){if(!allowClassical&&a.id==="AX3")continue;charge();const e={};if(match(a.formula,g,e))return A({op:"AX",axiom:a.id,subst:Object.fromEntries(Object.entries(e).sort(([a],[b])=>a.localeCompare(b)))},g)}return null}
  function solve(g,ctx,d,cl){charge();states++;if(d<0){depthCut++;return null}try{check(g)}catch(e){if(e.message==="term limit")return null;throw e}
   const key=J([g,[...new Set(ctx.map(x=>J(x.f)))].sort(),cl]);if(active.has(key)){cycle++;return null}const failKey=key+":"+d;if(failed.has(failKey))return null;active.add(key);
   try{
    const exact=ctx.find(x=>eq(x.f,g));if(exact)return exact;const axiom=schema(g);if(axiom)return axiom;
    if(g[0]==="imp"){const x=assume(g[1]),b=solve(g[2],[...ctx,x],d-1,cl);if(b)return lam(x,b)}
    // All right-spine application chains in context, not only atomic heads.
    const candidates=ctx.slice();if(allowClassical&&cl>0)for(const x of ctx){const f=x.f;if(f[0]==="imp"&&f[1][0]==="imp"&&f[2][0]==="imp"&&f[1][2][0]==="bot"&&f[2][2][0]==="bot"){const B=f[1][1],C=f[2][1];charge();candidates.push(ap(A(ax("AX3",B,C),I(f,I(C,B))),x))}}
    for(const x of candidates){let t=x.f,args=[];while(t[0]==="imp"){args.push(t[1]);t=t[2];charge();if(!eq(t,g))continue;let z=x;for(const a of args){const b=solve(a,ctx,d-1,cl);if(!b){z=null;break}z=ap(z,b)}if(z)return z}}
    // Classical goal transformation: AX3 consequent matches the complete
    // implication goal, recursively prove its antecedent, with one use per path.
    if(allowClassical&&cl>0&&g[0]==="imp"){const X=g[2],Y=g[1],prem=I(N(X),N(Y));charge();const b=solve(prem,ctx,d-1,cl-1);if(b)return ap(A(ax("AX3",X,Y),I(prem,g)),b)}
    failed.add(failKey);return null
   }finally{active.delete(key)}
  }
  // Deduction theorem with eta reduction; output only original AX and MP.
  function compileTerm(term){let uid=0;const intern=new Map();
   function mk(a,f,deps,parents=[]){const k=J([a,parents.map(p=>p.id)]);if(intern.has(k))return intern.get(k);charge();if(++compileNodes>budget)throw Error("compile_budget");const z={id:++uid,a,f,deps,parents};intern.set(k,z);return z}
   function axi(a){if(++deriveCalls>budget)throw Error("kernel_budget");return mk(a,H.derive([],a).formula,new Set())}
   const X=(id,a,b,c)=>axi(ax(id,a,b,c));
   function app(f,x){ok(f.f[0]==="imp"&&eq(f.f[1],x.f),"compile application");return mk({op:"MP"},f.f[2],new Set([...f.deps,...x.deps]),[x,f])}
   const ident=t=>app(app(X("AX2",t,I(t,t),t),X("AX1",t,I(t,t))),X("AX1",t,t));
   function abstract(root,x){const memo=new Map();function go(n){if(memo.has(n.id))return memo.get(n.id);let z;if(!n.deps.has(x.id))z=app(X("AX1",n.f,x.f),n);else if(n.a.op==="ASSUME"){ok(n.a.id===x.id,"discharge");z=ident(x.f)}else{const [v,f]=n.parents;if(v.a.op==="ASSUME"&&v.a.id===x.id&&!f.deps.has(x.id))z=f;else z=app(app(X("AX2",x.f,v.f,n.f),go(f)),go(v))}memo.set(n.id,z);return z}return go(root)}
   function go(t){if(t.tag==="assume")return mk({op:"ASSUME",id:t.id},t.f,new Set([t.id]));if(t.tag==="ax")return axi(t.a);if(t.tag==="mp")return app(go(t.g),go(t.x));return abstract(go(t.b),t.x)}
   const root=go(term);ok(!root.deps.size&&eq(root.f,goal),"root");const program=[],seen=new Map();function visit(n){if(seen.has(n.id))return seen.get(n.id);ok(n.a.op!=="ASSUME","open");const ps=n.parents.map(visit),i=program.length;seen.set(n.id,i);program.push(n.a.op==="MP"?mp(ps[0],ps[1]):n.a);return i}visit(root);compiledLines=program.length;
   if(program.length>maxProofLines)throw Error("proof_line_budget");if(deriveCalls+program.length>budget||attempts+program.length>budget)throw Error("compile_budget");deriveCalls+=program.length;attempts+=program.length;
   const c=H.certificate(program);ok(eq(c.steps.at(-1).judgement,{formula:goal}),"goal");for(const s of c.steps)check(s.judgement.formula);return c
  }
  let status="bounded_search_no_proof",verificationCalls=0;
  try{const t=solve(goal,[],searchDepth,allowClassical?1:0);if(t){ndFound=true;proof=compileTerm(t);verificationCalls=proof.steps.length;ok(eq(H.verify(proof),{formula:goal}),"verify");status="solved"}}catch(e){if(!/^(search_budget|compile_budget|kernel_budget|proof_line_budget|term limit)$/.test(e.message))throw e;status=e.message;compileStatus=ndFound?status:null}
  return {status,solved:!!proof,proposalAttempts:Math.min(attempts,budget),deriveCalls:Math.min(deriveCalls,budget),verificationCalls,states,cycle,depthCut,ndFound,compileStatus,compileNodes,compiledLines,proofLines:proof?.steps.length??null,program:proof?.steps.map(s=>s.action)??null}
 }
 const by=new Map(labels.map(x=>[x.id,x])),results=observations.map(({id,observation})=>{const l=by.get(id);ok(l,"label");const intuitionistic=search(observation,false),classical=search(observation,true);ok(l.positive||!intuitionistic.solved&&!classical.solved,"false positive");return {id,family:l.family,positive:l.positive,intuitionistic,classical}});
 const summary={};for(const r of results){const g=summary[r.family]??={targets:0,positive:0,intuitionistic:0,classical:0,intuitionisticND:0,classicalND:0,falsePositive:0};g.targets++;g.positive+=+r.positive;for(const k of ["intuitionistic","classical"]){g[k]+=+(r.positive&&r[k].solved);g[k+"ND"]+=+(r.positive&&r[k].ndFound)}g.falsePositive+=+(!r.positive&&(r.intuitionistic.solved||r.classical.solved))}
 return {summary,results,notes:["Goal-only backward implication introduction, context application, axiom matching, bounded AX3 transformations; no witness/labels used during search. Deduction-theorem compiler and symbolic pattern matching are explicit external priors, not learned capabilities.","Both arms count search tests, unique compiler nodes and final instructions against 4096 proposals; kernel derive calls bounded separately; final replay separately counted. Different proposal semantics from prior forward/inverse solvers. One depth cap 24; failure is not nonderivability. First found ND proof may exceed compiler bounds, no hidden repair."]}
}
