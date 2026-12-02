import torch,random,time,json,zipfile,io,hashlib,platform,resource
from pathlib import Path
from torch import nn
from torch.nn.utils.rnn import pad_sequence
ROOT=Path(__file__).parent
# Exact E003 prefix vocabulary, unfiltered rule/path candidates.
def nat(n):return (3,) if n==0 else (4,nat(n-1))
def walk(t,p=()):
 yield p,t
 for i,c in enumerate(t[1:]):yield from walk(c,p+(14 if t[0]==4 else 12+i,))
def enc(t):return [t[0]]+[v for c in t[1:] for v in enc(c)]
def candidates(t):return [(r,p) for p,_ in walk(t) for r in (9,10)]
def teacher(t):return [(9 if n[2][0]==3 else 10,p) for p,n in walk(t) if n[0]==5 and n[2][0] in (3,4)]
def step(t,a):
 r,p=a
 if p:
  if (t[0],p[0]) not in ((4,14),(5,12),(5,13)):raise ValueError('path')
  i=2 if p[0]==13 else 1;v=list(t);v[i]=step(t[i],(r,p[1:]));return tuple(v)
 if t[0]!=5:raise ValueError('not addition')
 x,y=t[1:]
 if r==9 and y[0]==3:return x
 if r==10 and y[0]==4:return (4,(5,x,y[1]))
 raise ValueError('rule')
def replay(t,tr):
 for a in tr:t=step(t,a)
 n=0
 while t[0]==4:n+=1;t=t[1]
 if t!=(3,):raise ValueError('not normal form')
 return n
def prefix(t,alpha):
 x,y=alpha
 return [1,19,9,5,16,x,18,3,17,15,x,2,10,5,16,x,18,4,16,y,17,17,15,4,16,5,16,x,18,y,17,17,23,20]+enc(t)+[21]
def suffix(a):return [a[0],*(a[1] or (11,)),22]
class Model(nn.Module):
 def __init__(self):super().__init__();self.embedding=nn.Embedding(24,16,padding_idx=0);self.gru=nn.GRU(16,48,batch_first=True);self.score=nn.Linear(48,1)
 def states(self,seq,h=None):
  lens=torch.tensor([len(s) for s in seq]);x=pad_sequence([torch.tensor(s) for s in seq],batch_first=True);o,_=self.gru(self.embedding(x),h);return o[torch.arange(len(seq)),lens-1]
 def group(self,gs):
  h=self.states([prefix(t,a) for t,a,cs in gs]);counts=[len(cs) for t,a,cs in gs];idx=torch.repeat_interleave(torch.arange(len(gs)),torch.tensor(counts));return self.score(self.states([suffix(c) for t,a,cs in gs for c in cs],h[idx].unsqueeze(0))).flatten().split(counts)
def pairs(lo,hi):return [(a,b) for a in range(lo,hi+1) for b in range(lo,hi+1)]
def groups(ps,seed,alphas):
 rng=random.Random(seed);ps=list(ps);rng.shuffle(ps);out=[]
 for a,b in ps:
  alpha=rng.choice(alphas);t=(5,nat(a),nat(b))
  while teacher(t):
   cs=candidates(t);act=teacher(t)[0];out.append((t,alpha,cs,cs.index(act)));t=step(t,act)
 return out
@torch.no_grad()
def acc(m,gs):return sum(int(s.argmax())==g[3] for i in range(0,len(gs),32) for s,g in zip(m.group([x[:3] for x in gs[i:i+32]]),gs[i:i+32]))/len(gs)
@torch.no_grad()
def evaluate(m,ps,alpha,policy):
 rng=random.Random(42);active=[(a,b,(5,nat(a),nat(b)),[]) for a,b in ps];ok=invalid=steps=entries=calls=0;start=time.perf_counter()
 while active:
  nxt=[]
  for i in range(0,len(active),8):
   batch=active[i:i+8];gs=[(t,alpha,candidates(t)) for a,b,t,tr in batch];entries+=sum(len(g[2]) for g in gs)
   if policy=='random':acts=[rng.choice(g[2]) for g in gs]
   elif policy=='symbolic':acts=[teacher(t)[0] for a,b,t,tr in batch]
   else:acts=[g[2][int(s.argmax())] for g,s in zip(gs,m.group(gs))];calls+=1
   for (a,b,t,tr),act in zip(batch,acts):
    try:u=step(t,act)
    except ValueError:invalid+=1;continue
    tr=tr+[act];steps+=1
    if not any(n[0]==5 for _,n in walk(u)):ok+=replay((5,nat(a),nat(b)),tr)==a+b
    else:nxt.append((a,b,u,tr))
  active=nxt
 return dict(n=len(ps),correct=ok,invalid=invalid,verified_steps=steps,candidate_entries=entries,model_batch_calls=calls,seconds=time.perf_counter()-start)
class Adder(nn.Module):
 def __init__(self):super().__init__();self.gru=nn.GRU(2,16,batch_first=True);self.out=nn.Linear(16,1)
 def forward(self,x):return self.out(self.gru(x)[0]).squeeze(-1)
@torch.no_grad()
def old_eval(ps):
 z=zipfile.ZipFile(ROOT.parent/'micro_adder_977_v3.zip');n=max(max(a,b).bit_length() for a,b in ps)+1;x=torch.tensor([[[float((a>>i)&1),float((b>>i)&1)] for i in range(n)] for a,b in ps]);y=torch.tensor([[((a+b)>>i)&1 for i in range(n)] for a,b in ps]).bool();out={}
 for s in (42,43,44):
  m=Adder();m.load_state_dict(torch.load(io.BytesIO(z.read(f'v3_seed{s}.pt')),weights_only=True));out[str(s)]=int(((m(x)>0)==y).all(1).sum())
 return out
if __name__=='__main__':
 torch.set_num_threads(1);torch.manual_seed(42);rng=random.Random(42);m=Model();assert sum(p.numel() for p in m.parameters())==9937;untrained=Model();untrained.load_state_dict(m.state_dict());opt=torch.optim.AdamW(m.parameters(),lr=.001,weight_decay=0)
 train=groups(pairs(0,8),42,[(6,7),(7,6),(6,8),(8,6)]);val=groups(pairs(9,12),43,[(7,8)])
 for a,b in pairs(0,5):
  t=(5,nat(a),nat(b));tr=[]
  while teacher(t):act=teacher(t)[0];tr.append(act);t=step(t,act)
  assert replay((5,nat(a),nat(b)),tr)==a+b
 try:step((5,nat(1),nat(1)),(9,()))
 except ValueError:pass
 else:raise AssertionError('illegal rewrite accepted')
 t,alpha,cs,_=train[0]
 with torch.no_grad():assert torch.allclose(m.score(m.states([prefix(t,alpha)+suffix(c) for c in cs])).flatten(),m.group([(t,alpha,cs)])[0],atol=1e-6)
 start=time.perf_counter();hist=[];updates=entries=0
 for epoch in range(8):
  idx=list(range(len(train)));rng.shuffle(idx);ls=[]
  for i in range(0,len(idx),16):
   gs=[train[j] for j in idx[i:i+16]];logits=m.group([g[:3] for g in gs]);loss=torch.stack([-s.log_softmax(0)[g[3]] for s,g in zip(logits,gs)]).mean();opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(m.parameters(),1);opt.step();updates+=1;entries+=sum(len(g[2]) for g in gs);ls.append(float(loss.detach()))
  row={'epoch':epoch+1,'loss':sum(ls)/len(ls),'val_action_accuracy':acc(m,val)};hist.append(row);print(row,flush=True)
 train_seconds=time.perf_counter()-start;torch.save(m.state_dict(),ROOT/'checkpoint.pt');res={}
 for name,ps,alpha in [('train',pairs(0,8),(6,7)),('validation',pairs(9,12),(7,8)),('test',pairs(13,20),(8,7)),('ood',random.Random(45).sample(pairs(21,64),128),(8,7))]:
  res[name]={p:evaluate(mod,ps,alpha,p) for p,mod in [('neural',m),('untrained',untrained),('random',None),('symbolic',None)]};res[name]['microadder_correct']=old_eval(ps);print(name,res[name],flush=True)
 result=dict(id='R004',status='exploratory',source_base='8fef96015f4dffa27750bc9c4099cd219950052a',seed=42,epochs=8,updates=updates,train_groups=len(train),validation_groups=len(val),parameters=9937,threads=1,python=platform.python_version(),torch=torch.__version__,train_seconds=train_seconds,train_candidate_entries=entries,peak_rss_kib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,history=hist,results=res,source_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),checkpoint_sha256=hashlib.sha256((ROOT/'checkpoint.pt').read_bytes()).hexdigest());(ROOT/'metrics.json').write_text(json.dumps(result,indent=2))
