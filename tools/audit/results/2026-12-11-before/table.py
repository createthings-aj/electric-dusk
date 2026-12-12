import json,sys
for f in sys.argv[1:]:
    d=json.load(open(f))
    print(d['subject'], 'errors:', d['errors'], 'stacks:', len(d.get('firstErrorStacks',[])))
    print('profile     fps snap/s in/s srvT/s cliT/s starved drop  pend(med/max) speed  corr>1cm >10cm >50cm  p95   max  total-m')
    for r in d['results']:
        c=r['ownCorrections']
        print(f"{r['profile']:10} {r['fps']:4} {r['snapshotsPerSecond']:5} {r['inputMessagesPerSecond']:5} {str(r['serverTicksPerSecond']):>6} {str(r['clientTicksPerSecond']):>6} {r['starvedTicks']:6} {r['droppedInputs']:5}  {r['pendingMedian']:3}/{r['pendingMax']:3}      {str(r['ownSpeed']):>5}  {c['over1cm']:6} {c['over10cm']:5} {c['over50cm']:5} {c['p95']:5} {c['max']:5} {c['totalMetres']:7}")
