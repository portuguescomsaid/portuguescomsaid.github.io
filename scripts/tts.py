"""يولّد ملفات صوت لكل الكلمات والجمل (Microsoft Edge neural TTS، صوت برازيلي) ويحفظها بـ audio/w/"""
import asyncio,json,hashlib,os,sys,time
import edge_tts
VOICE=os.environ.get('TTS_VOICE','pt-BR-FranciscaNeural')
RATE=os.environ.get('TTS_RATE','-10%')
LIMIT=int(os.environ.get('TTS_LIMIT','100000'))
parts=json.load(open('tts/parts.json'))
os.makedirs('audio/w',exist_ok=True)
mp='audio/w/map.json'
M=json.load(open(mp)) if os.path.exists(mp) else {}
todo=sorted([t for t in parts if t not in M],key=lambda t:(parts[t],t))[:LIMIT]
print('todo',len(todo),'have',len(M),flush=True)
async def one(t,sem):
    fn=hashlib.md5(('e|'+VOICE+'|'+t).encode()).hexdigest()[:14]+'.mp3'
    async with sem:
        for a in range(4):
            try:
                await edge_tts.Communicate(t,VOICE,rate=RATE).save('audio/w/'+fn)
                if os.path.getsize('audio/w/'+fn)>800:M[t]=fn;return
            except Exception as e:
                await asyncio.sleep(2*(a+1))
        print('FAIL',t,flush=True)
async def main():
    sem=asyncio.Semaphore(6);t0=time.time()
    for i in range(0,len(todo),200):
        await asyncio.gather(*[one(t,sem) for t in todo[i:i+200]])
        json.dump(M,open(mp,'w'),ensure_ascii=False,separators=(',',':'))
        print(i+200,'/',len(todo),round(time.time()-t0),'s',flush=True)
asyncio.run(main())
json.dump(M,open(mp,'w'),ensure_ascii=False,separators=(',',':'))
print('DONE',len(M))
