// Node.js >=18. Deterministic generator; no dependencies.
function build(){
 const rows=[]; const n=k=>"S".repeat(k)+"0", add=(a,b)=>"+"+a+b, wrap=(d,t)=>"S".repeat(d)+t;
 const alpha=[6,7]; const seen=new Set();
 for(let a=0;a<=8;a++)for(let b=0;b<=8;b++)for(let d=0;d<=b;d++)seen.add(wrap(d,add(n(a),n(b-d))));
 function put(panel,cell,term,mode,extra={}){rows.push({id:"P"+String(rows.length+1).padStart(4,"0"),panel,cell,mode,term,alpha,term_seen_in_R004_train:seen.has(term),...extra});}
 const small=[0,1,4,8],large=[9,16,32,64];
 for(const [la,as] of [["seen",small],["large",large]])for(const [lb,bs] of [["seen",small],["large",large]])for(const a of as)for(const b of bs)put("operand_factorial",la+"_"+lb,add(n(a),n(b)),"rollout",{operands:[a,b],expected_sum:a+b});
 for(const [a,b] of [[0,0],[1,4],[4,1],[8,8],[16,1],[1,16],[16,16],[32,4]])for(const x of [6,7,8])for(const y of [6,7,8])if(x!==y)put("alpha_matched",`${x}_${y}`,add(n(a),n(b)),"rollout",{alpha:[x,y],operands:[a,b],expected_sum:a+b,pair:`alpha_${a}_${b}`});
 for(const d of [1,4,8,16,32,64])for(const a of [0,4])for(const r of [0,1,4,8]){
  const rule=r===0?"ZERO":"SUCC", pair=`depth_${d}_${a}_${r}`;
  put("depth_matched","wrapped",wrap(d,add(n(a),n(r))),"local",{pair,expected_legal:[[rule,"I".repeat(d)]],depth:d});
  put("depth_matched","root",add(n(a+d),n(r)),"local",{pair,expected_legal:[[rule,""]],depth:0});
 }
 for(const d of [0,4,8,16,32])for(const a of [0,2,7]){
  const pair=`rule_${d}_${a}`,path="I".repeat(d);
  put("rule_matched","zero",wrap(d,add(n(a+1),"0")),"local",{pair,expected_legal:[["ZERO",path]],depth:d});
  put("rule_matched","succ",wrap(d,add(n(a),n(1))),"local",{pair,expected_legal:[["SUCC",path]],depth:d});
 }
 for(const d of [0,4,16])for(const a of [0,4])for(const r of [0,1,4]){
  const t=add(n(a),n(r)),rule=r===0?"ZERO":"SUCC",pair=`branch_${d}_${a}_${r}`;
  put("branch_matched_open","left",wrap(d,add(t,"x")),"local",{pair,expected_legal:[[rule,"I".repeat(d)+"L"]],depth:d+1});
  put("branch_matched_open","right",wrap(d,add("x",t)),"local",{pair,expected_legal:[[rule,"I".repeat(d)+"R"]],depth:d+1});
 }
 for(const a of [0,2,8,16])for(const b of [0,1,8])for(const c of [0,3,12]){
  const pair=`nested_${a}_${b}_${c}`;
  put("nested_ground","left_assoc",add(add(n(a),n(b)),n(c)),"rollout",{pair,expected_sum:a+b+c});
  put("nested_ground","right_assoc",add(n(a),add(n(b),n(c))),"rollout",{pair,expected_sum:a+b+c});
 }
 return rows;
}
function validate(rows){
 // Independent AST parser, node addressing, rule matcher and rewrite interpreter.
 function parse(s){let p=0;function rec(){const c=s[p++];if(c==="S")return ["S",rec()];if(c==="+")return ["+",rec(),rec()];if(["0","x","y","z"].includes(c))return [c];throw Error("syntax "+c)}const t=rec();if(p!==s.length)throw Error("trailing");return t}
 function legal(t,p=""){const out=[];if(t[0]==="+"){if(t[2][0]==="0")out.push(["ZERO",p]);if(t[2][0]==="S")out.push(["SUCC",p]);out.push(...legal(t[1],p+"L"),...legal(t[2],p+"R"))}else if(t[0]==="S")out.push(...legal(t[1],p+"I"));return out}
 function apply(t,[rule,p]){if(p.length){const i=p[0]==="R"?2:1;if(!((t[0]==="S"&&p[0]==="I")||(t[0]==="+"&&"LR".includes(p[0]))))throw Error("bad path");const copy=t.slice();copy[i]=apply(t[i],[rule,p.slice(1)]);return copy}if(t[0]!=="+")throw Error("not add");if(rule==="ZERO"&&t[2][0]==="0")return t[1];if(rule==="SUCC"&&t[2][0]==="S")return ["S",["+",t[1],t[2][1]]];throw Error("bad rule")}
 function val(t){if(t[0]==="0")return 0;if(t[0]==="S")return 1+val(t[1]);if(t[0]==="+")return val(t[1])+val(t[2]);throw Error("open")}
 function normal(t){return t[0]==="0"||(t[0]==="S"&&normal(t[1]))}
 const counts={},ids=new Set(),pairs=new Map();let verifiedSteps=0,local=0,rollout=0,seen=0;
 for(const r of rows){if(ids.has(r.id))throw Error("duplicate id");ids.add(r.id);counts[r.panel]=(counts[r.panel]||0)+1;seen+=Number(r.term_seen_in_R004_train);let t=parse(r.term);const ls=legal(t);if(!ls.length)throw Error("no redex");if(r.mode==="local"){local++;if(JSON.stringify(ls)!==JSON.stringify(r.expected_legal))throw Error("label "+r.id);for(const a of ls)apply(t,a)}else{rollout++;if(val(t)!==r.expected_sum)throw Error("sum "+r.id);let k=0;while(legal(t).length){t=apply(t,legal(t)[0]);if(++k>512)throw Error("budget")}if(!normal(t)||val(t)!==r.expected_sum)throw Error("rollout "+r.id);verifiedSteps+=k}if(r.pair){const key=r.panel+":"+r.pair;if(!pairs.has(key))pairs.set(key,[]);pairs.get(key).push(r)}}
 for(const [key,rs] of pairs){if(key.startsWith("alpha_matched:")){if(rs.length!==6||new Set(rs.map(r=>r.term)).size!==1||new Set(rs.map(r=>r.alpha.join(","))).size!==6)throw Error(key)}else{if(rs.length!==2||rs[0].term.length!==rs[1].term.length)throw Error("not matched "+key);if(key.startsWith("rule_matched:")&&rs[0].expected_legal[0][1]!==rs[1].expected_legal[0][1])throw Error(key);if(key.startsWith("branch_matched_open:")&&rs[0].expected_legal[0][1].length!==rs[1].expected_legal[0][1].length)throw Error(key)}}
 return {cases:rows.length,panels:counts,local_cases:local,rollout_cases:rollout,symbolic_verified_rollout_cases:rollout,symbolic_verified_steps:verifiedSteps,local_labels_checked:local,term_seen_in_R004_train:seen,matched_groups:pairs.size,status:"pass"};
}
import {writeFileSync,readFileSync} from 'node:fs';
const rows=build(); const stats=validate(rows); const data=rows.map(x=>JSON.stringify(x)).join('\n')+'\n';
if(process.argv[2]==='--check'){if(readFileSync(new URL('./cases.jsonl',import.meta.url),'utf8')!==data)throw Error('dataset mismatch'); console.log(JSON.stringify(stats,null,2));} else {writeFileSync(new URL('./cases.jsonl',import.meta.url),data,{flag:'wx'});console.log(JSON.stringify(stats,null,2));}
