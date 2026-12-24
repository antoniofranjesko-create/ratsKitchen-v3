# Plays the slim game on a phone-sized page by tapping real elements. Usage: python3 slim_play.py GAMES SEED   (server on :3999 with RKDEBUG=1; URL=, CLEVER=1, RECIPE=1 in the environment change the table)
import sys,os,time,random,json,collections
from playwright.sync_api import sync_playwright
G=int(sys.argv[1]); random.seed(int(sys.argv[2])); seen=collections.Counter(); errs=[]; stuck=[]; shots={}
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for n in range(G):
        c=b.new_context(viewport={'width':390,'height':int(os.environ.get('H',844))},has_touch=True,is_mobile=True,reduced_motion='reduce'); p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)))
        p.goto(os.environ.get('URL','http://localhost:3999/')); p.fill('#name','Koko'); p.click('#btnCreate'); p.wait_for_selector('#btnBot'); bots=random.choice([3,4,5])
        if os.environ.get('RECIPE'): p.click('#trRecipe'); time.sleep(.3)
        for i in range(bots): p.click('#btnBotHard' if os.environ.get('CLEVER') else '#btnBot'); time.sleep(.06)
        p.click('#btnStart'); p.wait_for_function("S"); p.evaluate("socket.emit('setSpeed',{speed:2})"); t0=time.time(); last=None; same=0; turns=0
        def shot(k):
            if k not in shots: shots[k]=1; p.screenshot(path=f'/tmp/s_{k}.png')
        while time.time()-t0<240:
            st=p.evaluate("""()=>{const o=document.getElementById('overlay');return {over:S.over,mine:!busy&&S.active===YOU,alive:(me()||{}).alive,mode:MODE&&MODE.kind,mt:MODE&&(MODE.act||{}).type,sheet:!o.hidden,acts:(S.yourActions||[]).map(a=>a.type),sig:JSON.stringify([S.turn,S.evSeq,(me()||{}).handCount,MODE&&MODE.kind,!o.hidden,(S.yourActions||[]).length])}}""")
            if st['over']: seen['games over']+=1; break
            if not st['alive']: seen['shut']+=1; break
            if not st['mine']: time.sleep(.04); continue
            same=same+1 if st['sig']==last else 0; last=st['sig']
            if same>25: stuck.append(json.dumps(st)); shot('stuck'); break
            for a in st['acts']:
                if a in('claim','giveup','paytrap','bait','pouch','breed','lookout','fire'): seen['offered '+a]+=1
            if 'claim' in st['acts']: shot('claim')
            if 'giveup' in st['acts']: shot('giveup')
            if st['sheet']:
                els=p.query_selector_all('#overlay .rat.pick, #overlay [data-i], #overlay [data-feed], #overlay [data-c], #overlay [data-d]')
                h=p.query_selector('#overlay h2, #overlay .tt'); t=h.inner_text()[:24] if h else ''
                if p.query_selector('#overlay .rat.pick'): seen['pick sheet: '+('inspect' if t.lower().startswith('inspect') else 'eat/steal')]+=1; shot('pick_'+('inspect' if t.lower().startswith('inspect') else 'bite'))
                e=random.choice(els) if els and random.random()<.93 else p.query_selector('#overlay [data-x]')
            elif st['mode']=='target':
                els=p.query_selector_all('.seat.target, #mine.target'); e=random.choice(els) if els else p.query_selector('#mCancel'); 
            elif st['mode']=='myrat':
                seen['pick own rat: '+str(st['mt'])]+=1
                els=p.query_selector_all('#mine .rat.pick'); e=random.choice(els) if els else p.query_selector('#mCancel')
            else:
                btn=[x for x in p.query_selector_all('#bar .btn') if x.get_attribute('id')!='bEnd']; can=p.query_selector_all('#hand .card.can'); r=random.random()
                if can and r<.62 and 'v5rat' not in st['acts']: e=random.choice(can)
                elif btn: e=random.choice(btn)
                elif can and r<.85: e=random.choice(can)
                else: e=p.query_selector('#bEnd'); turns+=1
            try:
                if e: e.tap(timeout=1500) if e.is_visible() else None
            except Exception as x: seen['tap missed']+=1
            time.sleep(.03)
        seen['turns']+=turns; c.close()
    b.close()
print(json.dumps(dict(seen),indent=0)); print('page errors',errs[:5]); print('stuck',stuck[:3])
