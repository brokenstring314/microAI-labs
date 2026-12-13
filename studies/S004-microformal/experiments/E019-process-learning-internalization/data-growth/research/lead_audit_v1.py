#!/usr/bin/env python3
"""Independent DG-1 audit reproduction, stdlib only.

This is a local reproduction implementation of the independent lead's
2026-12-13 connector-side audit, not the exact transport/decompression code
executed in that session. No imports from DG-1. Run with data-growth as cwd:
  python research/lead_audit_v1.py
Outputs JSON on stdout. Does not modify data.
"""
import gzip, hashlib, json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ATOM = set("abcdefghij")
TASKS = ("COPY","REPEAT","CONCAT","AX1")
EXPECTED = ("504620dd67d9858957a77e8be77c55eccd2f0901b41567fc10bdd542b121609c",
            "ea8b2e9a06a1a08f805b201cb4f3b04875b819c4c4506e497a092b278b6d6553")

def formula(a):
    def parse(i):
        z=a[i]
        if z in ATOM: return i+1,"a",1
        if z!="I": raise ValueError("bad formula token")
        j,l,dl=parse(i+1)
        k,r,dr=parse(j)
        return k,"I"+l+r,1+max(dl,dr)
    k,s,d=parse(0)
    if k!=len(a): raise ValueError("extra formula tokens")
    return s,d

def parse(row, enforce_caps=True):
    o=row["observation"]["tokens"]; t=row["task"]
    if t not in TASKS: raise ValueError("unknown task")
    prefix=[t,"I","x","I","y","x","SEP","x"] if t=="AX1" else [t,"SEP","x"]
    if o[:len(prefix)]!=prefix: raise ValueError("bad prefix")
    rem=o[len(prefix):]
    if t in ("CONCAT","AX1"):
        j=rem.index("SEP")
        if rem[j:j+2]!=["SEP","y"]: raise ValueError("bad boundary")
        x,y=rem[:j],rem[j+2:]
        if not y: raise ValueError("empty Y")
    else: x,y=rem,[]
    if not x or (enforce_caps and (len(x)>24 or len(y)>24)): raise ValueError("operand length")
    if t=="AX1":
        if enforce_caps and max(len(x),len(y))>23: raise ValueError("formula cap")
        formula(x); formula(y)
    elif not set(x+y)<=ATOM: raise ValueError("bad sequence")
    target={"COPY":x,"REPEAT":x+x,"CONCAT":x+y+x,"AX1":["I"]+x+["I"]+y+x}[t]+["<eos>"]
    if row["teacher"]["tokens"]!=target: raise ValueError("target mismatch")
    m={}
    ren=tuple(m.setdefault(z,"v"+str(len(m))) if z in ATOM else z for z in o)
    shape=tuple("a" if z in ATOM else z for z in o)
    operands=["".join(x)]+(["".join(y)] if y else [])
    role=[(t,"X",operands[0])]+([(t,"Y",operands[1])] if y else [])
    return t,x,y,len(target)-1,{"input":{tuple(o)},"rename":{ren},"shape":{shape},
        "operand":set(operands),"role":set(role),"group":{row["split_group"]}}

def relation(x,y):
    a,b="".join(x),"".join(y)
    if a==b: return "equal"
    if len(a)>len(b) and b in a: return "contained_xy"
    if len(b)>len(a) and a in b: return "contained_yx"
    if a[0]==b[0]: return "overlap_prefix"
    if a[-1]==b[-1]: return "overlap_suffix"
    return "disjoint" if set(x).isdisjoint(y) else "mixed_overlap"

def band(n): return "S" if n<=5 else "M" if n<=10 else "L" if n<=16 else "XL"

def main():
    p=ROOT/"data/pool/train-65536.jsonl.gz"
    ch=hashlib.sha256(p.read_bytes()).hexdigest(); uh=hashlib.sha256()
    keys=("input","rename","shape","operand","role","group")
    train={k:set() for k in keys}
    counts=Counter(); bands=Counter(); task_bands=Counter(); rounds=Counter(); cells=Counter()
    roles=defaultdict(set); role_lengths=Counter(); role_shapes=Counter(); depths=Counter()
    short_by_round=Counter(); relations=Counter(); ren_dup=Counter(); ids=set()
    duplicate=dup_ids=rows=bad=total_x=total_out=0; errors=[]
    with gzip.open(p,"rb") as f:
        for line in f:
            uh.update(line); rows+=1
            try:
                r=json.loads(line); t,x,y,out,k=parse(r)
                if k["input"] & train["input"]: duplicate+=1
                if k["rename"] & train["rename"]: ren_dup[t]+=1
                if r["id"] in ids: dup_ids+=1
                ids.add(r["id"])
                for n in keys: train[n].update(k[n])
                for task,role,z in k["role"]: roles[z].add(task)
                counts[t]+=1; bands[band(len(x))]+=1; task_bands[t+":"+band(len(x))]+=1
                rounds[r["round"]]+=1; cells[r["cell"]]+=1; total_x+=len(x); total_out+=out
                if t=="CONCAT": relations[relation(x,y)]+=1
                if t=="AX1":
                    for role,a in (("X",x),("Y",y)):
                        s,d=formula(a); role_lengths[role+":"+str(len(a))]+=1
                        role_shapes[role+":"+s]+=1; depths[role+":"+str(d)]+=1
                        if len(a)==3: short_by_round[str(r["round"])+":"+role]+=1
            except Exception as e:
                bad+=1
                if len(errors)<10: errors.append([rows,str(e)])
    uc=uh.hexdigest()
    report={"sha256":[ch,uc],"matches_frozen_hashes":(ch,uc)==EXPECTED,"rows":rows,
       "bad":bad,"errors":errors,"task":counts,"bands":bands,"task_bands":task_bands,
       "rounds":rounds,"cells":cells,"duplicate_inputs":duplicate,"duplicate_ids":dup_ids,
       "renaming_extra_rows":ren_dup,"renaming_classes":len(train["rename"]),
       "mean_x":total_x/rows,"mean_target_excluding_eos":total_out/rows,
       "role_lengths":role_lengths,"depths":depths,"short_by_round":short_by_round,
       "right5":{"X":role_shapes["X:IaIaa"],"Y":role_shapes["Y:IaIaa"]},
       "left5":{"X":role_shapes["X:IIaaa"],"Y":role_shapes["Y:IIaaa"]},
       "relations":relations,"operand_contents":len(roles),
       "cross_task_contents":sum(len(v)>1 for v in roles.values()),
       "cross_task_formulas":sum("I" in z and len(v)>1 for z,v in roles.items()),
       "panels":{}}
    union={k:set() for k in keys}
    for rel in ["data/dev/dev-512.jsonl.gz","data/diagnostics/length-ood.jsonl.gz",
       "data/diagnostics/shape-control.jsonl.gz","data/diagnostics/structure-ood.jsonl.gz",
       "data/diagnostics/template-collision.jsonl.gz"]:
        uniq={k:set() for k in keys}; affected=Counter(); n=0
        with gzip.open(ROOT/rel,"rt",encoding="utf-8") as f:
            for line in f:
                r=json.loads(line); *_,k=parse(r, enforce_caps=False); n+=1
                for name in keys:
                    uniq[name].update(k[name]); shared=k[name]&train[name]
                    if shared: affected[name]+=1; union[name].update(shared)
        report["panels"][rel]={"rows":n,**{k:{"unique":len(uniq[k]),
            "shared":len(uniq[k]&train[k]),"affected_rows":affected[k]} for k in keys}}
    report["union_shared"]={k:len(v) for k,v in union.items()}
    print(json.dumps(report,indent=2,sort_keys=True))
    if bad or duplicate or dup_ids or (ch,uc)!=EXPECTED: raise SystemExit(1)

if __name__=="__main__": main()
