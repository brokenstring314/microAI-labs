import {systems,compile} from './core.mjs';
function kernelSmoke(systems,compile){
 const s=systems(),h=compile(s.hilbert),e=compile(s.equational),ra=compile(s.relation);
 const p=["v","p"],q=["v","q"],r=["v","r"],I=(a,b)=>["imp",a,b],J=(a,b)=>["join",a,b],C=(a,b)=>["comp",a,b],V=a=>["conv",a];
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),assert=(b,m)=>{if(!b)throw Error(m)},reject=f=>{let yes=false;try{f()}catch{yes=true}assert(yes,"expected reject")},checks=[],test=(n,f)=>{f();checks.push(n)},ax=(axiom,subst)=>({op:"AX",axiom,subst});
 let hc,ec,rc,truth=0,relations=0;
 test("Hilbert identity",()=>{hc=h.certificate([ax("AX1",{"?x":p,"?y":I(p,p)}),ax("AX2",{"?x":p,"?y":I(p,p),"?z":p}),{op:"MP",p:0,q:1},ax("AX1",{"?x":p,"?y":p}),{op:"MP",p:3,q:2}]);assert(same(h.verify(hc),{formula:I(p,p)}),"identity")});
 test("Hilbert truth tables",()=>{
  function evalf(t,env){return t[0]==="v"?env[t[1]]:t[0]==="bot"?false:!evalf(t[1],env)||evalf(t[2],env)}
  for(let i=0;i<8;i++)for(const a of s.hilbert.axioms){const env={p:!!(i&1),q:!!(i&2),r:!!(i&4)},sub={"?x":p,"?y":q};if(a.id==="AX2")sub["?z"]=r;assert(evalf(h.derive([],ax(a.id,sub)).formula,env),"truth");truth++}
 });
 test("illegal MP and schema binding",()=>{reject(()=>h.certificate([{op:"MP",p:0,q:0}]));reject(()=>h.certificate([ax("AX1",{"?x":p})]));reject(()=>h.certificate([ax("AX1",{"?x":p,"?y":q}),{op:"MP",p:0,q:0}]))});
 test("tamper and wrong system",()=>{const c=JSON.parse(JSON.stringify(hc));c.steps.at(-1).judgement.formula=q;reject(()=>h.verify(c));reject(()=>e.verify(hc));const other=JSON.parse(JSON.stringify(s.hilbert));other.axioms.pop();reject(()=>compile(other).verify(hc))});
 test("pure equality rules and no hidden algebra laws",()=>{
  ec=e.certificate([{op:"REFL",term:p},{op:"INST",p:0,subst:{p:q}},{op:"CONG",symbol:"mul",premises:[0,1]},{op:"SYM",p:2},{op:"TRANS",p:2,q:3}]);
  assert(same(e.verify(ec),{lhs:["mul",p,q],rhs:["mul",p,q]}),"equality");assert(e.moves(["mul",p,q]).length===0,"hidden law");reject(()=>e.certificate([ax("COMM",{"?x":p,"?y":q})]));reject(()=>e.certificate([{op:"REFL",term:p},{op:"REFL",term:q},{op:"TRANS",p:0,q:1}]));
 });
 test("configured repeated-variable rule",()=>{
  const k=compile({...s.equational,id:"custom",axioms:[{id:"D",lhs:["mul","?x","?x"],rhs:"?x"}]});
  assert(!k.moves(["mul",p,q]).some(a=>a.axiom==="D"&&a.direction==="forward"&&a.path.length===0),"incorrect repeat");
  assert(k.moves(["mul",p,p]).some(a=>a.axiom==="D"&&a.direction==="forward"),"missed repeat");
  assert(k.moves(p).some(a=>a.axiom==="D"&&a.direction==="reverse"),"missed reverse");
 });
 test("explicit fresh binding only",()=>{
  const k=compile({...s.equational,id:"fresh",axioms:[{id:"DROP",lhs:["mul","?x","?y"],rhs:"?x"}]});
  assert(k.moves(p).length===0,"implicit fresh binding");
  const c=k.certificate([{op:"REFL",term:p},{op:"REWRITE",p:0,axiom:"DROP",direction:"reverse",path:[],subst:{"?x":p,"?y":q}}]);
  assert(same(k.verify(c).rhs,["mul",p,q]),"explicit fresh");
 });
 test("nontrivial equality instantiation",()=>{
  const k=compile({...s.equational,id:"custom2",axioms:[{id:"F",lhs:["f","?x"],rhs:["g","?x"]}]});
  const c=k.certificate([ax("F",{"?x":p}),{op:"INST",p:0,subst:{p:q}}]);assert(same(k.verify(c),{lhs:["f",q],rhs:["g",q]}),"instance");
 });
 test("all ten RA axioms in full relation algebra on two elements",()=>{
  const neg=x=>15^x,conv=x=>(x&1)|((x&2)<<1)|((x&4)>>1)|(x&8);
  function comp(x,y){let n=0;for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++)if((x&(1<<(2*a+b)))&&(y&(1<<(2*b+c))))n|=1<<(2*a+c);return n}
  function ev(t,env){switch(t[0]){case "v":return env[t[1]];case "id":return 9;case "join":return ev(t[1],env)|ev(t[2],env);case "neg":return neg(ev(t[1],env));case "conv":return conv(ev(t[1],env));case "comp":return comp(ev(t[1],env),ev(t[2],env));default:throw Error("symbol")}}
  for(const a of s.relation.axioms){
    const names=[...new Set(JSON.stringify(a).match(/\?[xyz]/g))];
    const bindings=Object.fromEntries(names.map(n=>[n,["v",n.slice(1)]]));
    const j=ra.derive([],ax(a.id,bindings));
    function rec(i,env){if(i===names.length){assert(ev(j.lhs,env)===ev(j.rhs,env),"RA "+a.id);relations++;return}for(let x=0;x<16;x++){env[names[i].slice(1)]=x;rec(i+1,env)}}
    rec(0,{});
  }
  assert(comp(2,4)!==comp(4,2),"composition noncommutation");
 });
 test("derived RA left distributivity",()=>{
  const start=C(p,J(q,r)),goal=J(C(p,q),C(p,r)),actions=[{op:"REFL",term:start}];
  const add=(axiom,direction,path,subst)=>actions.push({op:"REWRITE",p:actions.length-1,axiom,direction,path,subst});
  add("RA7","reverse",[],{"?x":start});
  add("RA9","forward",[0],{"?x":p,"?y":J(q,r)});
  add("RA8","forward",[0,0],{"?x":q,"?y":r});
  add("RA5","forward",[0],{"?x":V(q),"?y":V(r),"?z":V(p)});
  add("RA8","forward",[],{"?x":C(V(q),V(p)),"?y":C(V(r),V(p))});
  add("RA9","forward",[0],{"?x":V(q),"?y":V(p)});
  add("RA9","forward",[1],{"?x":V(r),"?y":V(p)});
  for(const [path,t] of [[[0,0],p],[[0,1],q],[[1,0],p],[[1,1],r]])add("RA7","forward",path,{"?x":t});
  rc=ra.certificate(actions);assert(same(ra.verify(rc),{lhs:start,rhs:goal}),"left distribution");
 });
 test("resource and malformed input bounds",()=>{reject(()=>compile(s.equational,{maxNodes:1}).certificate([{op:"REFL",term:["f",p]}]));reject(()=>e.certificate([{op:"REFL",term:["missing",p]}]));reject(()=>ra.certificate([{op:"REFL",term:p},{op:"REWRITE",p:0,axiom:"RA7",direction:"reverse",path:[0],subst:{"?x":p}}]))});
 return {summary:{tests:checks.length,checks,hilbert_truth_assignments:truth,ra_finite_assignments:relations,hilbert_identity_steps:hc.steps.length,ra_derived_rewrites:rc.steps.length-1,trainable_parameters:0},certificates:{hilbert_identity:hc,equational:ec,ra_left_distributivity:rc}};
}
export {kernelSmoke};
