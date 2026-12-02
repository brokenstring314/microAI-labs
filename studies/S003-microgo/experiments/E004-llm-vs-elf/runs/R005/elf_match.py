import torch, torch.nn as nn, numpy as np, time, json, sys, pathlib
from collections import deque
P=pathlib.Path(__file__).parent
N=19; PASS=361; COL='ABCDEFGHJKLMNOPQRST'
def idx(s): return PASS if s.lower()=='pass' else COL.index(s[0].upper())*19+int(s[1:])-1
def coord(i): return 'pass' if i==PASS else COL[i//19]+str(i%19+1)
NB=[[a*19+b for a,b in [(i//19-1,i%19),(i//19+1,i%19),(i//19,i%19-1),(i//19,i%19+1)] if 0<=a<19 and 0<=b<19] for i in range(361)]
def group(b,i):
 c=b[i]; g={i}; l=set(); todo=[i]
 while todo:
  j=todo.pop()
  for k in NB[j]:
   if b[k]==0:l.add(k)
   elif b[k]==c and k not in g:g.add(k);todo.append(k)
 return g,l
class State:
 def __init__(self,b=None,t=1,h=(),seen=None,passes=0):
  self.b=np.zeros(361,dtype=np.int8) if b is None else b;self.t=t;self.h=h;self.seen={self.b.tobytes()} if seen is None else seen;self.passes=passes
 def play(self,i):
  b=self.b.copy();t=self.t
  if i!=PASS:
   if b[i]:return None
   b[i]=t
   for j in NB[i]:
    if b[j]==-t:
     g,l=group(b,j)
     if not l:b[list(g)]=0
   if not group(b,i)[1] or b.tobytes() in self.seen:return None
  return State(b,-t,(b,*self.h)[:8],self.seen|{b.tobytes()},self.passes+1 if i==PASS else 0)
 def features(self):
  a=np.zeros((18,361),np.float32)
  for k,b in enumerate(self.h):a[2*k]=b==self.t;a[2*k+1]=b==-self.t
  a[16 if self.t==1 else 17]=1
  return a.reshape(18,19,19)
 def score(self):
  b=self.b; score=int(b.sum()); unseen=set(np.flatnonzero(b==0))
  while unseen:
   j=unseen.pop(); g,l=group(b,j);unseen.difference_update(g); sides={int(b[k]) for x in g for k in NB[x] if b[k]};
   if len(sides)==1:score+=len(g)*next(iter(sides))
  return score-7.5

def conv(i,o,k=3,relu=True):return nn.Sequential(nn.Conv2d(i,o,k,padding=k//2),nn.BatchNorm2d(o),*([nn.ReLU()] if relu else []))
class Block(nn.Module):
 def __init__(self):super().__init__();self.conv_lower=conv(256,256);self.conv_upper=conv(256,256,relu=False)
 def forward(self,x):return torch.relu(x+self.conv_upper(self.conv_lower(x)))
class Net(nn.Module):
 def __init__(self):
  super().__init__();self.init_conv=conv(18,256);self.resnet=nn.Module();self.resnet.resnet=nn.Sequential(*[Block() for _ in range(20)]);self.pi_final_conv=conv(256,2,1);self.value_final_conv=conv(256,1,1);self.pi_linear=nn.Linear(722,362);self.value_linear1=nn.Linear(361,256);self.value_linear2=nn.Linear(256,1)
 def forward(self,x):
  x=self.resnet.resnet(self.init_conv(x));p=self.pi_linear(self.pi_final_conv(x).flatten(1)).softmax(1);v=self.value_linear2(self.value_linear1(self.value_final_conv(x).flatten(1)).relu()).tanh();return p,v

def load():
 torch.set_num_threads(5); d=torch.load(P/'pretrained-go-19x19-v2.bin',weights_only=True,map_location='cpu'); m=Net(); m.load_state_dict({k.replace('.module.','.'):v for k,v in d['state_dict'].items()},strict=True);return m.eval().to(memory_format=torch.channels_last)
class Node:
 def __init__(self,s):self.s=s;self.p=None;self.n=np.zeros(362,np.int32);self.w=np.zeros(362,np.float32);self.ch={}
@torch.inference_mode()
def search(m,s,budget=32):
 root=Node(s)
 def expand(node):
  if node.s.passes==2:return 1. if node.s.score()>0 else -1.
  p,v=m(torch.from_numpy(node.s.features()[None]).contiguous(memory_format=torch.channels_last)); p=p[0].numpy().copy();p[:361][node.s.b!=0]=0;node.p=p/p.sum();return float(v.item())
 expand(root)
 for _ in range(budget):
  node=root; path=[]
  while node.p is not None:
   while True:
    u=node.w/np.maximum(1,node.n)+1.5*node.p*np.sqrt(1+node.n.sum())/(1+node.n);u[node.p<=0]=-np.inf;i=int(np.argmax(u));
    if i in node.ch:break
    t=node.s.play(i)
    if t is None:node.p[i]=0;continue
    node.ch[i]=Node(t);break
   path.append((node,i));node=node.ch[i]
  v=expand(node)
  for parent,i in path:parent.n[i]+=1;parent.w[i]+=v*parent.s.t
 return int(np.argmax(root.n))

def main():
 path=P/'elf_moves.json';moves=json.loads(path.read_text()) if path.exists() else []
 s=State()
 for a in moves:
  s=s.play(idx(a));assert s is not None
 a=sys.argv[1]; assert s.t==1
 s=s.play(idx(a));assert s is not None,'Illegal black move';moves.append(a)
 m=load();t=time.monotonic(); i=search(m,s,32);s=s.play(i);assert s is not None; moves.append(coord(i));path.write_text(json.dumps(moves));
 sgf='(;GM[1]FF[4]SZ[19]KM[7.5]RU[Chinese]PB[GPT-6.2]PW[ELF OpenGo V2 CPU port]C[32 PUCT simulations per white turn; experimental port]'+''.join(';'+('B' if j%2==0 else 'W')+'['+('' if idx(a)==361 else chr(97+idx(a)//19)+chr(97+18-idx(a)%19))+']' for j,a in enumerate(moves))+')'; (P/'elf_match.sgf').write_text(sgf)
 print('WHITE',coord(i),'seconds',round(time.monotonic()-t,2),'moves',len(moves))
 print(' '.join(moves))
if __name__=='__main__':main()
