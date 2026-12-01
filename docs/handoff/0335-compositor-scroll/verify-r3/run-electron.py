import json,subprocess,sys
spec,out=sys.argv[1],sys.argv[2]
f=open(out,'w')
for l in open(spec):
  d=json.loads(l); p='app/'+d['file']; src=open(p).read(); assert src.count(d['old'])==1,d['id']
  open(p,'w').write(src.replace(d['old'],d['new']))
  try:
    r=subprocess.run(['timeout','900','bash','-c',d['oracle']],cwd='app',capture_output=True,text=True)
    f.write(f"## {d['id']} exit={r.returncode}\n"+''.join(x+'\n' for x in r.stdout.splitlines() if x.startswith('FAIL'))); f.flush()
  finally:
    open(p,'w').write(src)
print('# 원복 확인', subprocess.run(['git','status','--short','app/src','app/scripts'],capture_output=True,text=True).stdout or '0')
