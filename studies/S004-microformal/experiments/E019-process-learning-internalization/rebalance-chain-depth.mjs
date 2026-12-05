// A8.5-R: enumerate interval DP summaries, restore and verify actual AX/MP programs.
export function rebalanceChains(pairs,systems,compile){
 const H=compile(systems().hilbert,{maxNodes:4096,maxDepth:128,maxLines:4096}),J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(x,m)=>{if(!x)throw Error(m)};
 const I=(a,b)=>["imp",a,b],node=t=>t[0]==="v"?1:1+t.slice(1).reduce((n,x)=>n+node(x),0),fd=t=>t[0]==="v"||t.length===1?0:1+Math.max(...t.slice(1).map(fd));
 const ax=(id,x,y,z)=>({op:"AX",axiom:id,subst:id==="AX2"?{"?x":x,"?y":y,"?z":z}:{"?x":x,"?y":y}}),mp=(p,q)=>({op:"MP",p,q});
 function merge(A,B,C){const j=I(B,C),lifted=I(A,j),tail=I(I(A,B),I(A,C));return [I(j,lifted),lifted,I(lifted,tail),tail,I(A,C)]}
 function materialize(r,t){
  const program=[],seen=new Map(),add=a=>{const k=J(a);if(!seen.has(k)){seen.set(k,program.length);program.push(a)}return seen.get(k)},ids=r.edges.map(add);
  function go(t,lo,hi){if(hi-lo===1){ok(t===null,"leaf");return ids[lo]}const [k,l,q]=t,L=go(l,lo,k),R=go(q,k,hi),A=r.chain[lo],B=r.chain[k],C=r.chain[hi],j=I(B,C),lift=add(ax("AX1",j,A)),lifted=add(mp(R,lift)),dist=add(ax("AX2",A,B,C)),tail=add(mp(lifted,dist));return add(mp(L,tail))}
  const root=go(t,0,r.edges.length);ok(root===program.length-1,"root");const c=H.certificate(program);ok(eq(H.verify(c),{formula:r.goal}),"endpoint");
  const used=new Set();function visit(i){if(used.has(i))return;used.add(i);const a=program[i];if(a.op==="MP"){visit(a.p);visit(a.q)}}visit(root);ok(used.size===program.length,"dead instruction");
  const ds=[],refs=Array(program.length).fill(0),sizes=[],depths=[],axioms=[0,0,0],vars=new Set(),shapes=[],bindingSizes=[];
  function atoms(t){if(t[0]==="v")vars.add(t[1]);else t.slice(1).forEach(atoms)}
  const contains=(f,g)=>eq(f,g)||f[0]!=="v"&&f.slice(1).some(x=>contains(x,g));
  let copy=false;for(const [i,s] of c.steps.entries()){const a=s.action,f=s.judgement.formula;sizes.push(node(f));depths.push(fd(f));atoms(f);if(i<root&&eq(f,r.goal))copy=true;if(a.op==="AX"){axioms[+a.axiom.slice(2)-1]++;ds.push(0);shapes.push("A");for(const b of Object.values(a.subst)){bindingSizes.push(node(b));if(contains(b,r.goal))copy=true}}else{refs[a.p]++;refs[a.q]++;ds.push(1+Math.max(ds[a.p],ds[a.q]));shapes.push("D"+shapes[a.q]+shapes[a.p])}}
  const sum=a=>a.reduce((s,n)=>s+n,0),hist={};for(const n of sizes)hist[n]=(hist[n]??0)+1;
  return {certificate:c,copy,metrics:{lines:program.length,depth:ds.at(-1),maxNodes:Math.max(...sizes),maxFormulaDepth:Math.max(...depths),totalNodes:sum(sizes),nonfinalNodes:sum(sizes.slice(0,-1)),bindingNodes:sum(bindingSizes),atoms:vars.size,axioms,reusedDerived:refs.filter((v,i)=>v>1&&program[i].op==="MP").length,shape:shapes.at(-1),sizeHistogram:hist}}
 }
 function extreme(lo,hi,right){if(hi-lo===1)return null;const k=right?lo+1:hi-1;return [k,extreme(lo,k,right),extreme(k,hi,right)]}
 const out=[];for(const r of pairs){const n=r.edges.length,dp=Array.from({length:n},()=>Array(n+1));let states=0;
  const original=[false,true].map(right=>materialize(r,extreme(0,n,right)));
  for(let i=0;i<2;i++){const m=original[i].metrics,o=i?r.right:r.left;for(const k of ["lines","depth","maxNodes","maxFormulaDepth","atoms","reusedDerived","shape"])ok(eq(m[k],o[k]),"original drift "+r.id+" "+k)}
  const summarize=fs=>({m:Math.max(...fs.map(node)),s:fs.reduce((n,f)=>n+node(f),0),f:Math.max(...fs.map(fd))});
  for(let i=0;i<n;i++)dp[i][i+1]=[{d:0,...summarize([I(r.chain[i],r.chain[i+1])]),t:null}];
  for(let len=2;len<=n;len++)for(let lo=0;lo+len<=n;lo++){const hi=lo+len,memo=new Map();
   for(let k=lo+1;k<hi;k++){const z=summarize(merge(r.chain[lo],r.chain[k],r.chain[hi]));for(const a of dp[lo][k])for(const b of dp[k][hi]){const d=Math.max(a.d+1,b.d+3),m=Math.max(a.m,b.m,z.m),s=a.s+b.s+z.s,f=Math.max(a.f,b.f,z.f),key=[d,m,s,f].join(":");if(!memo.has(key))memo.set(key,{d,m,s,f,t:[k,a.t,b.t]})}}
   dp[lo][hi]=[...memo.values()];states+=memo.size
  }
  const full=dp[0][n],groups=new Map();for(const x of full){const k=x.m+":"+x.f;if(!groups.has(k))groups.set(k,{low:[],high:[]});groups.get(k)[x.d<=18?"low":"high"].push(x)}
  const choices=[];for(const g of groups.values()){g.low.sort((a,b)=>a.s-b.s||a.d-b.d);g.high.sort((a,b)=>a.s-b.s||b.d-a.d);for(const a of g.low){
   // Filter depth gap before binary-searching the nearest symbol volume.
   let bbest=null;for(const b of g.high){if(b.d-a.d<3)continue;if(!bbest||Math.abs(a.s-b.s)<Math.abs(a.s-bbest.s)||Math.abs(a.s-b.s)===Math.abs(a.s-bbest.s)&&b.d>bbest.d)bbest=b;if(b.s>a.s&&bbest&&b.s-a.s>Math.abs(a.s-bbest.s))break}
   if(bbest)choices.push({a,b:bbest,delta:Math.abs(a.s-bbest.s)})
  }}
  choices.sort((x,y)=>x.delta-y.delta||(y.b.d-y.a.d)-(x.b.d-x.a.d)||x.a.m-y.a.m||x.a.s-y.a.s);
  function validate(x){const l=materialize(r,x.a.t),h=materialize(r,x.b.t),a=l.metrics,b=h.metrics;if(l.copy||h.copy||a.lines!==b.lines||a.lines>73||a.lines!==r.left.lines||a.depth>18||b.depth<=18||b.depth-a.depth<3||a.maxNodes!==b.maxNodes||a.maxFormulaDepth!==b.maxFormulaDepth||!eq(a.axioms,b.axioms)||a.atoms!==b.atoms||a.reusedDerived!==b.reusedDerived)return null;
   for(const [z,v] of [[x.a,a],[x.b,b]])ok(z.d===v.depth&&z.m===v.maxNodes&&z.s===v.totalNodes&&z.f===v.maxFormulaDepth,"DP actual mismatch "+r.id);
   const keys=new Set([...Object.keys(a.sizeHistogram),...Object.keys(b.sizeHistogram)]),histL1=[...keys].reduce((s,k)=>s+Math.abs((a.sizeHistogram[k]??0)-(b.sizeHistogram[k]??0)),0);
   return {low:{tree:x.a.t,...l},high:{tree:x.b.t,...h},totalDelta:Math.abs(a.totalNodes-b.totalNodes),histL1}
  }
  let chosen=null;for(const x of choices){chosen=validate(x);if(chosen)break}
  let requested=null;if(out.length===0){const a=full.filter(x=>x.d===18&&x.m===197),b=full.filter(x=>x.d===33&&x.m===197);for(const l of a){for(const h of b){if(l.f!==h.f)continue;const v=validate({a:l,b:h});if(v){requested=v;break}}if(requested)break}ok(requested,"first requested control not verified")}
  out.push({id:r.id,states,rootStates:full.length,feasibleLowSummaries:choices.length,original:original.map(x=>x.metrics),chosen,requested});
 }
 return {rows:out,summary:{pairs:pairs.length,originalVerified:pairs.length*2,matched:out.filter(r=>r.chosen).length,verifiedNew:out.filter(r=>r.chosen).length*2,method:"Exact DP summaries by dependency depth, maximum nodes, total judgment nodes and max formula depth; one representative per summary, actual compact certificate revalidated. Nearest volume, depth gap tie-break; no global optimum claim over different dedup patterns."}}
}
