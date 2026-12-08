import json,sys,collections
p=sys.argv[1]
d=json.load(open(p,encoding='utf-8'))
ev=d['traceEvents'] if isinstance(d,dict) else d
marks=[e for e in ev if e.get('name')=='oo-measure-start']
pids={e['pid'] for e in marks}
mains=[(e['pid'],e['tid']) for e in ev if e.get('ph')=='M' and e.get('name')=='thread_name' and (e.get('args') or {}).get('name')=='CrRendererMain']
pid=marks[0]['pid']; tid=[t for p,t in mains if p==pid][0]
rt=[e.get('dur',0)/1000 for e in ev if e.get('name')=='RunTask' and e.get('pid')==pid and e.get('tid')==tid and e.get('ph')=='X']
long=[round(x,3) for x in rt if x>=50]
fr={}
for e in ev:
  if e.get('pid')!=pid or e.get('name') not in('DrawFrame','DroppedFrame'): continue
  s=(e.get('args') or {}).get('frameSeqId')
  if s is None: continue
  fr[s]=fr.get(s,False) or e['name']=='DroppedFrame'
best=run=0
for s in sorted(fr):
  run=run+1 if fr[s] else 0; best=max(best,run)
print(json.dumps({"marks":len(marks),"markPids":sorted(pids),"mains":mains,"maxStall":max(long) if long else 0,"nLong":len(long),"frames":len(fr),"dropped":sum(fr.values()),"longestRun":best}))
