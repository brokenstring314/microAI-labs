// Deterministic evaluator for supplied-program execution, never a proof-search claim.
function evaluateExecution(rows,predictions,systems,compile){
 const J=JSON.stringify,eq=(a,b)=>J(a)===J(b),ok=(v,m)=>{if(!v)throw Error(m)},H=compile(systems().hilbert,{maxNodes:4096,maxDepth:128,maxLines:4096});
 const by=new Map(),seen=new Set();for(const p of predictions){ok(typeof p.id==="string"&&!by.has(p.id),"duplicate or invalid prediction ID");by.set(p.id,p)}
 const mk=()=>({rows:0,exactEndpoint:0,syntaxValidEndpoint:0,missing:0,processSubmitted:0,processComplete:0,processAllValid:0,processAndEndpoint:0,firstErrorLineHistogram:{},teacherReferenceLines:0,exactPredictedLines:0});
 const total=mk(),family={},panel={},details=[];
 function tally(s,d){s.rows++;for(const k of ["exactEndpoint","syntaxValidEndpoint","missing","processSubmitted","processComplete","processAllValid","processAndEndpoint"])s[k]+=Number(d[k]);s.teacherReferenceLines+=d.teacherReferenceLines;s.exactPredictedLines+=d.exactPredictedLines;if(d.firstError!==null)s.firstErrorLineHistogram[d.firstError]=(s.firstErrorLineHistogram[d.firstError]??0)+1}
 for(const row of rows){ok(!seen.has(row.id),"duplicate reference ID");seen.add(row.id);const steps=row.certificate.steps,goal=row.goal,program=steps.map(s=>s.action),ref=H.verify(row.certificate);ok(eq(ref,{formula:goal}),"invalid reference");
  const pred=by.get(row.id),f=pred?.formula;let syntax=false;try{H.check(f);syntax=true}catch{}
  const d={id:row.id,exactEndpoint:syntax&&eq(f,goal),syntaxValidEndpoint:syntax,missing:!pred,processSubmitted:Array.isArray(pred?.process),processComplete:false,processAllValid:false,processAndEndpoint:false,firstError:null,teacherReferenceLines:0,exactPredictedLines:0};
  // Endpoint-only outputs are legal. Optional process is the entire nonfinal sequence in program order.
  if(d.processSubmitted){const ps=pred.process;d.teacherReferenceLines=steps.length-1;d.processComplete=ps.length===steps.length-1;const ledger=[];
   for(let i=0;i<steps.length-1;i++){if(i<ps.length&&eq(ps[i],steps[i].judgement.formula))d.exactPredictedLines++;if(d.firstError!==null)continue;try{H.check(ps[i]);ok(eq(H.derive(ledger,program[i]),{formula:ps[i]}),"incorrect predicted line");ledger.push({formula:ps[i]})}catch{d.firstError=i}}
   d.processAllValid=d.processComplete&&d.firstError===null;if(d.processAllValid&&syntax){try{d.processAndEndpoint=eq(H.derive(ledger,program.at(-1)),{formula:f})&&d.exactEndpoint}catch{}}
  }
  const m=row.metrics??{},k=(m.lines>73?"long":"")+(m.depth>18?"_deep":"")||"structural";tally(total,d);tally(family[row.family]??=mk(),d);tally(panel[k.replace(/^_/,"")]??=mk(),d);details.push(d)
 }
 for(const id of by.keys())ok(seen.has(id),"unknown prediction ID");
 return {total,family,panel,details,notes:["Exact equality uses supplied atom names, not alpha equivalence. Missing/invalid outputs count wrong. Endpoint accuracy common to V0/V1/V2. Process submitted metrics separately; teacher-free rollout must be enforced by caller. No teacher repair at scoring."]}
}
export {evaluateExecution};
