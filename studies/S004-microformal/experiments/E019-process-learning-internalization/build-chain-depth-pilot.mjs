// Direct AX/MP associativity contrast: no deduction-theorem compiler or padding.
// Every edge is a closed AX1/AX2/AX3 instance. Different binary association of
// the same chain is a deliberately related, same-goal depth control.
export function buildChainDepthPilot(systems,compile,blocked,{seed=807,attemptLimit=4096,quota=24}={}){
 const H=compile(systems().hilbert,{maxNodes:4096,maxDepth:128,maxLines:4096}),J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(x,m)=>{if(!x)throw Error(m)};
 const V=x=>["v",x],I=(a,b)=>["imp",a,b],N=a=>I(a,["bot"]);
 const node=t=>t[0]==="v"?1:1+t.slice(1).reduce((n,x)=>n+node(x),0),fd=t=>t[0]==="v"||t.length===1?0:1+Math.max(...t.slice(1).map(fd));
 const ax=(axiom,x,y,z)=>({op:"AX",axiom,subst:axiom==="AX2"?{"?x":x,"?y":y,"?z":z}:{"?x":x,"?y":y}}),mp=(p,q)=>({op:"MP",p,q});
 let state=seed>>>0;const rand=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n)};
 const alpha=t=>{const m=new Map();function f(x){if(x[0]==="v"){if(!m.has(x[1]))m.set(x[1],m.size);return V("a"+m.get(x[1]))}return [x[0],...x.slice(1).map(f)]}return J(f(t))};
 function match(a,b,m){if(a[0]==="v"){const k=a[1],s=J(b);if(m.has(k))return m.get(k)===s;m.set(k,s);return true}return a[0]===b[0]&&a.length===b.length&&a.slice(1).every((x,i)=>match(x,b[i+1],m))}
 const related=(a,b)=>match(a,b,new Map())||match(b,a,new Map()),contains=(t,g)=>eq(t,g)||t[0]!=="v"&&t.slice(1).some(x=>contains(x,g));
 function make(chain,edges,right){
  const program=[],seen=new Map();function add(a){const k=J(a);if(!seen.has(k)){seen.set(k,program.length);program.push(a)}return seen.get(k)}
  const ids=edges.map(add);
  function combine(lo,k,hi,left,r){const A=chain[lo],B=chain[k],C=chain[hi],j=I(B,C);
   const lift=add(ax("AX1",j,A)),lifted=add(mp(r,lift));
   const dist=add(ax("AX2",A,B,C)),tail=add(mp(lifted,dist));return add(mp(left,tail))
  }
  function solve(lo,hi){if(hi-lo===1)return ids[lo];const k=right?lo+1:hi-1;return combine(lo,k,hi,solve(lo,k),solve(k,hi))}
  const root=solve(0,edges.length);ok(root===program.length-1,"nonfinal root");
  const c=H.certificate(program),goal=I(chain[0],chain.at(-1));ok(eq(H.verify(c),{formula:goal}),"chain endpoint");
  const refs=Array(program.length).fill(0),ds=[],counts=[0,0,0],atoms=new Set();let maxNodes=0,maxFormulaDepth=0,shape=[];
  function variables(t){if(t[0]==="v")atoms.add(t[1]);else t.slice(1).forEach(variables)}
  for(const [i,s] of c.steps.entries()){const a=s.action,t=s.judgement.formula;variables(t);maxNodes=Math.max(maxNodes,node(t));maxFormulaDepth=Math.max(maxFormulaDepth,fd(t));if(a.op==="AX"){ds.push(0);counts[+a.axiom.slice(2)-1]++;shape.push("A")}else{refs[a.p]++;refs[a.q]++;ds.push(1+Math.max(ds[a.p],ds[a.q]));shape.push("D"+shape[a.q]+shape[a.p])}}
  const copy=c.steps.slice(0,-1).some(s=>eq(s.judgement.formula,goal))||c.steps.some(s=>s.action.op==="AX"&&Object.values(s.action.subst).some(x=>contains(x,goal)));
  return {certificate:c,copy,metrics:{lines:program.length,depth:ds.at(-1),maxNodes,maxFormulaDepth,atoms:atoms.size,goalNodes:node(goal),axioms:counts,reusedDerived:refs.filter((v,i)=>v>1&&program[i].op==="MP").length,shape:shape.at(-1)}}
 }
 const pairs=[],audit={attempts:0,sourceRelated:0,pilotRelated:0,formulaBound:0,copyRisk:0,unmatched:0,retained:0},known=[...new Map(blocked.map(g=>[alpha(g),g])).values()];
 // Start with a classical AX3 edge, then apply syntactic AX1/AX2 edges.
 // The two association schedules share exactly the same sequence of edges.
 for(let i=0;i<attemptLimit&&pairs.length<quota;i++){audit.attempts++;
  const n=10+rand(4),x=V("p"+rand(4)),y=V("q"+rand(4)),chain=[I(N(x),N(y)),I(y,x)],edges=[ax("AX3",x,y)],schedule=["AX3"];
  while(edges.length<n){const a=chain.at(-1);if(a[0]==="imp"&&a[2][0]==="imp"&&rand(3)===0){const [u,v,w]=[a[1],a[2][1],a[2][2]];edges.push(ax("AX2",u,v,w));chain.push(I(I(u,v),I(u,w)));schedule.push("AX2")}else{const b=rand(4)===0?I(V("r"+rand(6)),V("r"+rand(6))):V("r"+rand(6));edges.push(ax("AX1",a,b));chain.push(I(b,a));schedule.push("AX1")}}
  const goal=I(chain[0],chain.at(-1));if(node(goal)>129||chain.some(t=>node(t)>200)){audit.formulaBound++;continue}
  if(known.some(g=>related(g,goal))){audit.sourceRelated++;continue}
  if(pairs.some(r=>related(r.goal,goal))){audit.pilotRelated++;continue}
  let l,r;try{l=make(chain,edges,false);r=make(chain,edges,true)}catch(e){if(/limit|bound|nodes|depth|size/i.test(String(e))){audit.formulaBound++;continue}throw e}
  if(l.copy||r.copy){audit.copyRisk++;continue}
  const a=l.metrics,b=r.metrics,ratio=(x,y)=>Math.max(x,y)/Math.max(1,Math.min(x,y));
  if(a.lines!==b.lines||a.lines>73||a.lines<45||a.depth>18||b.depth<=18||b.depth-a.depth<3||ratio(a.maxNodes,b.maxNodes)>1.5||Math.max(a.maxNodes,b.maxNodes)>1157||Math.abs(a.maxFormulaDepth-b.maxFormulaDepth)>2||a.atoms!==b.atoms||!eq(a.axioms,b.axioms)||a.reusedDerived!==b.reusedDerived){audit.unmatched++;continue}
  const id="a85-chain-"+seed+"-"+String(pairs.length+1).padStart(3,"0");pairs.push({id,goal,chain,edges,schedule,left:l,right:r});audit.retained++
 }
 return {summary:{status:"quarantined_same_goal_depth_controls",seed,attemptLimit,quota,sourceEndpoints:known.length,audit,notes:["Direct composition of closed AX edges using AX1, AX2, MP; AX3 present in every pair. No assumption discharge or padding. Identical goal and edge list; left/right association alters dependency depth. Shared derivation family, not independent pairs.","Screened endpoint bidirectional instances against supplied source targets; actual augmented-train, benchmark witnesses, historical, shape and correlation audits pending. Do not add to scored T3-D until reviewed."]},pairs}
}
