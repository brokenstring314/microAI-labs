// MicroProofGen V2: trusted bounded symbolic core. No dependencies.
function systems(){
  const x="?x",y="?y",z="?z";
  const I=(a,b)=>["imp",a,b], N=a=>I(a,["bot"]);
  const J=(a,b)=>["join",a,b], C=(a,b)=>["comp",a,b], B=a=>["neg",a], V=a=>["conv",a];
  return {
    hilbert:{id:"hilbert-classical-v1",kind:"hilbert",signature:{bot:0,imp:2},axioms:[
      {id:"AX1",formula:I(x,I(y,x))},
      {id:"AX2",formula:I(I(x,I(y,z)),I(I(x,y),I(x,z)))},
      {id:"AX3",formula:I(I(N(x),N(y)),I(y,x))}
    ]},
    equational:{id:"equality-free-v1",kind:"equality",signature:{f:1,g:1,mul:2,e:0},axioms:[]},
    relation:{id:"tarski-ra-v1",kind:"equality",signature:{join:2,neg:1,comp:2,conv:1,id:0},axioms:[
      {id:"RA1",lhs:J(x,y),rhs:J(y,x)},
      {id:"RA2",lhs:J(x,J(y,z)),rhs:J(J(x,y),z)},
      {id:"RA3",lhs:J(B(J(B(x),B(y))),B(J(B(x),y))),rhs:x},
      {id:"RA4",lhs:C(x,C(y,z)),rhs:C(C(x,y),z)},
      {id:"RA5",lhs:C(J(x,y),z),rhs:J(C(x,z),C(y,z))},
      {id:"RA6",lhs:C(x,["id"]),rhs:x},
      {id:"RA7",lhs:V(V(x)),rhs:x},
      {id:"RA8",lhs:V(J(x,y)),rhs:J(V(x),V(y))},
      {id:"RA9",lhs:V(C(x,y)),rhs:C(V(y),V(x))},
      {id:"RA10",lhs:J(C(V(x),B(C(x,y))),B(y)),rhs:B(y)}
    ]}
  };
}

function compile(input,limits={}){
  const key=JSON.stringify, clone=x=>JSON.parse(key(x));
  const eq=(a,b)=>key(a)===key(b), own=(x,k)=>Object.hasOwn(x,k);
  const require=(ok,m)=>{if(!ok)throw Error(m)};
  const spec=clone(input);
  const maxNodes=limits.maxNodes??128, maxDepth=limits.maxDepth??32, maxLines=limits.maxLines??4096;
  require([maxNodes,maxDepth,maxLines].every(n=>Number.isSafeInteger(n)&&n>0),"bad limits");
  require(typeof spec.id==="string"&&["hilbert","equality"].includes(spec.kind),"bad system");
  require(spec.signature&&!own(spec.signature,"v")&&Object.values(spec.signature).every(n=>Number.isSafeInteger(n)&&n>=0),"bad signature");
  if(spec.kind==="hilbert")require(spec.signature.imp===2&&spec.signature.bot===0&&Object.keys(spec.signature).length===2,"bad Hilbert signature");
  const meta=t=>typeof t==="string"&&/^\?[A-Za-z][A-Za-z0-9_]*$/.test(t);
  const variableName=n=>typeof n==="string"&&/^[A-Za-z][A-Za-z0-9_]*$/.test(n);
  function check(t,pattern=false){
    let nodes=0;
    function visit(u,d){
      require(++nodes<=maxNodes&&d<=maxDepth,"term limit");
      if(pattern&&meta(u))return;
      require(Array.isArray(u)&&typeof u[0]==="string","bad term");
      if(u[0]==="v"){require(u.length===2&&variableName(u[1]),"bad variable");return}
      require(own(spec.signature,u[0])&&u.length===spec.signature[u[0]]+1,"unknown symbol/arity");
      for(const c of u.slice(1))visit(c,d+1);
    }
    visit(t,0); return nodes;
  }
  function vars(t,out){
    if(meta(t))out.add(t);
    else if(t[0]!=="v")for(const c of t.slice(1))vars(c,out);
  }
  const axioms=new Map();
  for(const a of spec.axioms){
    require(typeof a.id==="string"&&!axioms.has(a.id),"duplicate axiom");
    const ts=spec.kind==="hilbert"?[a.formula]:[a.lhs,a.rhs], names=new Set();
    for(const t of ts){check(t,true);vars(t,names)}
    axioms.set(a.id,{...a,names:[...names].sort()});
  }
  function subst(t,env){
    if(meta(t)){require(own(env,t),"missing binding");return clone(env[t])}
    return t[0]==="v"?clone(t):[t[0],...t.slice(1).map(c=>subst(c,env))];
  }
  function instance(id,env){
    const a=axioms.get(id);require(a,"unknown axiom");
    require(env&&typeof env==="object"&&!Array.isArray(env)&&eq(Object.keys(env).sort(),a.names),"substitution keys");
    Object.values(env).forEach(t=>check(t));
    return spec.kind==="hilbert"?{formula:subst(a.formula,env)}:{lhs:subst(a.lhs,env),rhs:subst(a.rhs,env)};
  }
  function match(p,t,env){
    if(meta(p)){if(own(env,p))return eq(env[p],t);env[p]=t;return true}
    if(p[0]==="v")return eq(p,t);
    return p[0]===t[0]&&p.length===t.length&&p.slice(1).every((c,i)=>match(c,t[i+1],env));
  }
  function at(t,path){
    require(Array.isArray(path),"bad path");
    for(const i of path){require(Number.isInteger(i)&&t[0]!=="v"&&i>=0&&i<t.length-1,"bad path");t=t[i+1]}
    return t;
  }
  function replace(t,path,u){
    if(!path.length)return clone(u);
    const [i,...rest]=path, a=t.slice();a[i+1]=replace(a[i+1],rest,u);return a;
  }
  function walk(t,p=[],out=[]){
    out.push([t,p]);
    if(t[0]!=="v")t.slice(1).forEach((c,i)=>walk(c,[...p,i],out));
    return out;
  }
  function derive(lines,a){
    require(a&&typeof a.op==="string","bad action");
    function get(i){require(Number.isInteger(i)&&i>=0&&i<lines.length,"unproved premise");return lines[i]}
    let j;
    if(a.op==="AX")j=instance(a.axiom,a.subst);
    else if(spec.kind==="hilbert"){
      require(a.op==="MP","not Hilbert instruction");
      const p=get(a.p).formula,q=get(a.q).formula;
      require(q[0]==="imp"&&eq(p,q[1]),"MP mismatch");j={formula:q[2]};
    }else if(a.op==="REFL")j={lhs:a.term,rhs:a.term};
    else if(a.op==="SYM"){const p=get(a.p);j={lhs:p.rhs,rhs:p.lhs}}
    else if(a.op==="TRANS"){
      const p=get(a.p),q=get(a.q);require(eq(p.rhs,q.lhs),"trans mismatch");j={lhs:p.lhs,rhs:q.rhs};
    }else if(a.op==="CONG"){
      require(own(spec.signature,a.symbol)&&Array.isArray(a.premises)&&a.premises.length===spec.signature[a.symbol],"congruence arity");
      const ps=a.premises.map(get);j={lhs:[a.symbol,...ps.map(p=>p.lhs)],rhs:[a.symbol,...ps.map(p=>p.rhs)]};
    }else if(a.op==="INST"){
      const p=get(a.p);require(a.subst&&typeof a.subst==="object"&&!Array.isArray(a.subst),"bad instantiation");
      for(const [n,t] of Object.entries(a.subst)){require(variableName(n),"bad variable");check(t)}
      const f=t=>t[0]==="v"?(own(a.subst,t[1])?clone(a.subst[t[1]]):clone(t)):[t[0],...t.slice(1).map(f)];
      j={lhs:f(p.lhs),rhs:f(p.rhs)};
    }else if(a.op==="REWRITE"){
      // Derived macro: AX, optional SYM, context CONG and TRANS.
      const p=get(a.p),e=instance(a.axiom,a.subst);
      require(["forward","reverse"].includes(a.direction),"bad direction");
      const [l,h]=a.direction==="forward"?[e.lhs,e.rhs]:[e.rhs,e.lhs];
      require(eq(at(p.rhs,a.path),l),"rewrite mismatch");
      j={lhs:p.lhs,rhs:replace(p.rhs,a.path,h)};
    }else throw Error("unknown instruction");
    if(spec.kind==="hilbert")check(j.formula);else{check(j.lhs);check(j.rhs)}
    return clone(j);
  }
  function certificate(actions){
    require(Array.isArray(actions)&&actions.length<=maxLines,"line limit");
    const lines=[],steps=[];
    for(const a of actions){const j=derive(lines,a);lines.push(j);steps.push({action:clone(a),judgement:j})}
    return {version:2,system:clone(spec),steps};
  }
  function verify(c){
    require(c&&c.version===2&&eq(c.system,spec)&&Array.isArray(c.steps),"certificate system/version");
    const fresh=certificate(c.steps.map(s=>s.action));
    require(eq(c,fresh),"certificate mismatch");
    return fresh.steps.at(-1)?.judgement??null;
  }
  function moves(t){
    require(spec.kind==="equality","not equality engine");check(t);
    const out=[];
    for(const [u,path] of walk(t))for(const a of axioms.values())for(const direction of ["forward","reverse"]){
      const [l,h]=direction==="forward"?[a.lhs,a.rhs]:[a.rhs,a.lhs],env=Object.create(null);
      if(!match(l,u,env)||!a.names.every(n=>own(env,n)))continue;
      const next=replace(t,path,subst(h,env));if(eq(t,next))continue;
      try{check(next)}catch(e){if(e.message==="term limit")continue;throw e}
      out.push({axiom:a.id,direction,path,subst:clone(env),next});
    }
    return out;
  }
  return {spec:clone(spec),limits:{maxNodes,maxDepth,maxLines},check,derive,certificate,verify,moves};
}

export {systems,compile};
