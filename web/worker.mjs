import {transport} from './transport.mjs'
import {effectCache} from './effects.mjs'
import {archivePrefetch,streamingPrefetch} from './archive_prefetch.mjs'
import {assetReader} from './asset_cache.mjs'
import {timing,clockBursts} from './timing.mjs'
import {profiles,localAccount,keepOptions,keepAccounts} from './profiles.mjs'
import {monitorServer,hostLan,rtcLan} from './rtc.mjs'
import {internetTab} from './internet_tab.mjs'
import {load} from './boot.mjs'
import {initialize} from './gpu.mjs'
if(typeof document!=='undefined')throw Error('Guest runtime requires a dedicated Worker')
self.onmessage=async ({data:{canvas,joinMeter,stationary,tracePages,room,skipResume,desktop,online:useOnline,coreSeed,coreSystemParameters,entryDiagnostics,engineModule,installationValue,packed,missingPreviews,mapTest,netTrace,threadedGPU,useEffects,prefetch=true,play,benchmark,profileClock,sampleWorker,splitLoading,profileCPU,profileTime,costProfile,sceneCapture,continueAfterCapture,smoke,replayMode,d3dx,frameLimit,account,beforeReload,oman,control,longRun,audioEnabled}})=>{
let recovering=false,cache
try {
    let attachLan
    function bridgeEvent({error,firstReply}){
        if(error)postMessage({bridgeError:error})
        if(firstReply)postMessage({firstReply:true})
    }
    const connect=desktop?async req=>(await import('./desktop.mjs')).connectDesktop(req,bridgeEvent):null
    const profile=profileCPU||profileTime?{time:!!profileTime,cost:!!costProfile,reads:0,bytes:0,readMs:0}:undefined
    const started=performance.now()
    const times=timing(started)
    const startup={}
    // Overlap immutable asset reads with compilation. Never hold up
    // startup if the optional bundle is absent, slow or incomplete.
    let seed
    const remote=packed?await import('./packed.mjs'):null
    const opening=remote?.openPack(tracePages)
    const offline=packed&&play&&!room&&account&&audioEnabled&&threadedGPU&&d3dx
    const savedMenu=offline?import('./startup_snapshot.mjs').then(async m=>({
        ...await m.snapshots(skipResume),sameProfiles:m.sameProfiles
    })).catch(()=>null):null
    const moduleURL=path=>remote?remote.moduleURL(path):'./'+path
    if(!packed&&d3dx&&!smoke&&!replayMode){
        fetch('./startup-assets').then(async response=>{
            if(response.ok){
                const bytes=new Uint8Array(await response.arrayBuffer())
                if(!startup.readyMs)seed=bytes
            }
        }).catch(()=>{})
    }
    async function fingerprint(bytes){
        const digest=await crypto.subtle.digest('SHA-256',bytes)
        startup.sha=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')
    }
    async function compile(){
        if(smoke||replayMode||!WebAssembly.compileStreaming)return
        if(!entryDiagnostics&&desktop&&engineModule instanceof WebAssembly.Module)return engineModule
        const response=await fetch(moduleURL(d3dx?'bf2fx.wasm':'bf2.wasm'))
        if(!response.ok)throw Error('Wasm HTTP '+response.status)
        if(entryDiagnostics){
            const bytes=await response.arrayBuffer()
            await fingerprint(bytes)
            const compiled=await WebAssembly.compile(bytes)
            if(remote)postMessage({progress:{part:'compiled'}})
            return compiled
        }
        const module=remote?await remote.compileEngine(response):response.headers.get('content-type')?.split(';')[0]==='application/wasm'
            ?await WebAssembly.compileStreaming(response):await WebAssembly.compile(await response.arrayBuffer())
        if(remote)postMessage({progress:{part:'compiled'}})
        startup.compileMs=performance.now()-started
        return module
    }
    let capture
    const [gpu,compiled,pack,lan,codec,previews,online]=await Promise.all([
        threadedGPU&&!sceneCapture&&!smoke&&!replayMode?
            import('./render_queue.mjs').then(m=>m.threaded(canvas,profile,moduleURL('vertex.wasm'))):
        initialize(canvas,sceneCapture?{record(name,data){capture?.record(name,data)}}:null),
        compile(),opening,
        transport(room,{desktop:connect,rtc:rtcLan,legacy:async r=>(await import('./lan.mjs')).connectRoom(r)}),
        packed&&d3dx?fetch(moduleURL('codec.wasm')).then(async r=>{
            if(!r.ok)throw Error('codec.wasm '+r.status)
            return new Uint8Array(await r.arrayBuffer())
        }):null,
        opening?.then(pack=>remote.previews(pack)),
        useOnline&&desktop&&!room?import('./online.mjs').then(m=>m.connectOnline(bridgeEvent)):null
    ])
    if(room?.localId)room.seat=lan.seat
    if(desktop&&play&&compiled&&!engineModule&&!room)postMessage({engineModule:compiled})
    if(desktop&&room?.internet)postMessage({joinStage:'Starting Battlefield 2'})
    if(sceneCapture){
        const module=await import('./scene_capture.mjs')
        capture=module.sceneCapture(data=>{
            const req=new XMLHttpRequest()
            req.open('POST','./scene-stream',false)
            req.send(data)
            if(req.status!==200)throw Error('scene capture failed')
        })
    }
    if(replayMode){
        const {replay}=await import('./replay.mjs')
        const result=await replay(gpu)
        postMessage({result,gpu:await gpu.verify()})
        return
    }
    if(smoke){
        gpu.create({device_handle:1,hwnd:1,width:800,height:600,backbuffer_format:22,windowed:1,
            enable_auto_depth_stencil:1,auto_depth_stencil_format:75,behavior_flags:80})
        gpu.command('BeginScene',{device_handle:1})
        gpu.command('Clear',{device_handle:1,clear_flags:3,color:0xff123456,depth:1,stencil:0,rect_count:0})
        gpu.command('EndScene',{device_handle:1})
        gpu.command('CreateTexture2D',{device_handle:1,resource_handle:2,width:800,height:600,
            level_count:1,usage:1,format:21,pool:0})
        gpu.command('StretchRect',{device_handle:1,source_texture_handle:0,source_right:800,source_bottom:600,
            destination_texture_handle:2,destination_right:800,destination_bottom:600,filter_point:1})
        let response
        gpu.command('ReadbackSurface',{device_handle:1,texture_handle:2,level:0,format:21,width:800,height:600,
            first_row:0,row_count:600,destination_pitch:3200,destination_bytes:1920000,response_offset:16384,
            request_id:1,face:0},{writeGuestMemory(_,bytes){response=bytes}})
        await gpu.takePending()
        if(!response||response.length!==1920016||response[12]!==1||
            response.subarray(16).some((x,i)=>x!==[86,52,18,255][i%4]))throw Error('target copy mismatch '+response?.slice(0,20))
        gpu.command('Present',{device_handle:1,hwnd:1,x:0,y:0,width:800,height:600})
        await gpu.takePending()
        const {pixels}=await import('./replay.mjs')
        const data=await pixels(gpu.executor.device,gpu.executor.backBufferTexture)
        if(data.some((x,i)=>x!==[18,52,86,255][i%4]))throw Error('clear readback '+data.slice(0,4))
        postMessage({gpu:await gpu.verify()})
        return
    }
    const frames=[]
    const tab=internetTab(e=>vm.receive(e),kind=>postMessage(kind==='internet'?{internet:true}:{localTab:kind}))
    let cursor
    if(frameLimit||control){
        const command=gpu.command
        gpu.command=(name,fields,meta)=>{
            if(name==='SetCursorPosition')cursor=[fields.x,fields.y]
            return command(name,fields,meta)
        }
    }
    // A task boundary delivers browser input without a GPU readback,
    // a localhost round trip or nested timer clamping.
    const yieldInput=()=>globalThis.scheduler?.yield?.()??new Promise(done=>setTimeout(done,0))
    let presented=0,sceneFrames=0,benchAt=0,benchResult
    let selectionFrame,relativeMode=false,escapeFrames=0
    // A recognizable CPU sample after the last measured Present bounds
    // the offset between profiler timestamps and the worker clock.
    function cpuEndMarker(start){
        while(performance.now()-start<8){}
    }
    async function sample(stage){
        let body
        if(stage==='stop'){
            const origin=clockFrames[0][0],start=performance.now()
            cpuEndMarker(start)
            body=JSON.stringify({intervals:benchResult.clockFrames,
                marker:[start-origin,performance.now()-origin]})
        }
        const response=await fetch('./sample-'+stage,{method:'POST',body})
        if(!response.ok)throw Error('CPU sampler '+stage+' failed')
    }
    const cadence=timing(0)
    const clockFrames=[]
    const bursts=profileClock?clockBursts():null,burstFrames=[]
    let lastMapFrame=0,mapGap=0
    const frame=control?async ex=>{
        const number=ex.stats.presents
        if(number===presented)return false
        if(mapTest){
            const now=performance.now()
            if(lastMapFrame)mapGap=Math.max(mapGap,now-lastMapFrame)
            lastMapFrame=now
        }
        // Both ends of the measurement must include completed query
        // work. Do not leave the last frame pending outside the sample.
        if(benchAt&&(number-benchAt===300||number-benchAt===900))await gpu.drain()
        if(tab.pending)await tab.check(gpu,ex)
        times.present(performance.now())
        presented=number
        if(streaming){
            const relative=vm.wantsPointerLock()
            if(relative&&!relativeMode)streaming.playing()
            relativeMode=relative
        }
        if(!packed&&number===2)warmObjects()
        if(profile&&number===1)vm.measure("startup")
        if(benchAt){
            const age=number-benchAt
            // Progress only. Never await HTTP or read back pixels in the timed loop.
            if(age%100===0&&age<900)
                fetch('./bench-progress',{method:'POST',headers:{'x-frame':String(number),'x-age':String(age)}}).catch(()=>{})
            if(!stationary&&age===150)postMessage({frame:{number,cursor,clicks:[{dx:235,dy:0},{code:'KeyW',frames:35},{dx:165,dy:-10}]}})
            else if(age<300)postMessage({frame:{number,cursor,clicks:[]}})
            if(age===300){
                if(profile){vm.measure("deploy");gpu.recordStats?.()}
                if(sampleWorker)await sample('start')
                benchResult={from:number,dispatch:vm.dispatchStats(),start:performance.now(),steps:vm.steps(),draws:ex.stats.indexedDrawCalls}
            }
            if(age>=300){
                const now=performance.now()
                cadence.present(now)
                clockFrames.push([now,vm.clockReads(),vm.steps()])
                if(bursts){
                    const row=bursts.frame()
                    if(age>300)burstFrames.push(row)
                }
                if(profile)vm.profileFrame(number,ex.stats.indexedDrawCalls)
            }
            if(age===900){
                const elapsed=performance.now()-benchResult.start
                if(profile){vm.measure("game");profile.fences=gpu.recordStats?.()}
                benchResult={from:benchResult.from,to:number,dispatch:vm.dispatchStats(benchResult.dispatch),elapsed,fps:600000/elapsed,
                    steps:vm.steps()-benchResult.steps,draws:ex.stats.indexedDrawCalls-benchResult.draws,
                    ...cadence.report()}
                benchResult.frameCap=vm.frameCap()
                delete benchResult.firstPresentMs
                if(clockFrames.every(row=>row[1]!==null)){
                    benchResult.clockFrames=clockFrames.slice(1).map(([now,reads,steps],i)=>{
                        const prev=clockFrames[i]
                        return [now-prev[0],reads-prev[1],steps-prev[2]]
                    })
                }
                if(bursts){
                    if(burstFrames.some((row,i)=>row.reads!==benchResult.clockFrames?.[i]?.[1]))
                        throw Error('clock profile does not match QPC counters')
                    benchResult.clockBursts=burstFrames
                }
                if(sampleWorker)await sample('stop')
                const {pixels}=await import('./replay.mjs')
                await fetch('./frame-0',{method:'POST',body:await (gpu.pixels?gpu.pixels():pixels(ex.device,ex.backBufferTexture))})
                return true
            }
            await yieldInput()
            return false
        }
        if(capture?.indexed){
            const {pixels}=await import('./replay.mjs')
            const body=await (gpu.pixels?gpu.pixels():pixels(ex.device,ex.backBufferTexture))
            const result=await fetch('./scene-'+sceneFrames,{method:'POST',body})
            if(!result.ok)throw Error('scene readback failed')
            if(++sceneFrames===4){
                if(!continueAfterCapture)return true
                capture=null
            }
        }
        let clicks=[]
        if(number%15===0){
            const {pixels}=await import('./replay.mjs')
            const body=await (gpu.pixels?gpu.pixels():pixels(ex.device,ex.backBufferTexture))
            const headers={'X-Elapsed':String(performance.now()-started),'X-Frame':String(number),
                'X-Heap':String(vm.heapBytes()),'X-Draws':String(ex.stats.indexedDrawCalls)}
            if(benchmark){
                for(const [key,value] of Object.entries(ahead))headers['X-Ahead-'+key]=String(value)
                headers['X-Steps']=String(vm.steps())
                const dispatch=vm.dispatchStats()
                if(dispatch){
                    headers['X-Dispatch-Reuses']=String(dispatch.reuses)
                    headers['X-Dispatch-Misses']=String(dispatch.misses)
                }
                const cases=vm.caseStats()
                if(cases){
                    headers['X-Folded-Bytes']=String(cases.folded)
                    headers['X-Hashed-Bytes']=String(cases.hashed)
                    headers['X-Compared-Nodes']=String(cases.nodes)
                }
                headers['X-Batched-Characters']=String(vm.batchedCharacters())
                headers['X-Reads']=String(demand.reads)
                headers['X-Page-Batches']=String(demand.pageBatches||0)
                headers['X-Bytes']=String(demand.bytes)
                headers['X-Read-Ms']=String(demand.readMs+ahead.waitMs)
            }
            if(entryDiagnostics)headers['X-Scene-Cursor']=String(cursor)
            if(entryDiagnostics)headers['X-Map-Detached']=String(vm.mapDetached())
            if(mapTest){
                headers['X-Map-Gap']=String(mapGap)
                mapGap=0
            }
            clicks=await (await fetch('./snapshot',{method:'POST',headers,body})).json()
            if(clicks?.sceneError)throw Error(clicks.sceneError)
            if(clicks==='stop')return true
            // Optional CPU sampling windows, relative to selection. Keep
            // the ordinary layout-training profile as a single loading stage.
            if(splitLoading&&profile&&selectionFrame&&[45,60,75,90].includes(number-selectionFrame))
                vm.measure('selection+'+(number-selectionFrame))
            if(profile&&Array.isArray(clicks)&&clicks.length){
                if(clicks[0][0]===726){selectionFrame=number;vm.measure("menu")}
                if(clicks[0].code==="Escape")vm.measure("loading")
            }
            if(benchmark&&clicks.benchmark){benchAt=number;clicks=clicks.clicks}
        }
        postMessage({frame:{number,cursor,clicks}})
        return false
    }:frameLimit?async ex=>{
        if(ex.stats.presents<=frames.length)return false
        times.present(performance.now())
        if(profile&&!frames.length)vm.measure("startup")
        if(ex.stats.presents!==frames.length+1)throw Error('missed presentation')
        const {pixels}=await import('./replay.mjs')
        const target=ex.backBufferTexture??ex.stats
        const data=await (gpu.pixels?gpu.pixels():pixels(ex.device,target))
        const res=await fetch((beforeReload?'./before-frame-':'./frame-')+frames.length,{method:'POST',body:data})
        if(!res.ok)throw Error('frame capture failed')
        const sha=await crypto.subtle.digest('SHA-256',data)
        frames.push({width:target.width,height:target.height,cursor,elapsed:vm.elapsed(),
            sha256:Array.from(new Uint8Array(sha),n=>n.toString(16).padStart(2,'0')).join('')})
        postMessage({frame:{number:frames.length,cursor}})
        return frames.length>=frameLimit
    }:play?async ex=>{
        if(ex.stats.presents===presented)return false
        presented=ex.stats.presents
        if(!packed&&presented===2)warmObjects()
        if(presented===1){
            postMessage({frame:{number:presented},restored:recovering})
            recovering=false
        }
        if(tab.pending)await tab.check(gpu,ex)
        const relative=vm.wantsPointerLock()
        if(relative!==relativeMode){
            if(relative)streaming?.playing()
            relativeMode=relative
            postMessage({relative})
        }
        if(escapeFrames&&(!relative||--escapeFrames===0)){
            escapeFrames=0
            vm.receive({type:'keyup',code:'Escape',key:'Escape',keyCode:27})
        }
        await yieldInput()
        return false
    }:null
    const cachedEffects=useEffects?effectCache(play?count=>postMessage({shaderWrites:count}):null,remote?.derived):null
    const store=await profiles(room?.internet?'internet-bravo':room?.localId?'lan-'+room.seat:room?.rtc?'rtc-'+room.seat:'offline')
    const list=pack?.list??await (await fetch("./index")).json()
    if(pack){
        seed=pack.seed
        missingPreviews=previews.missing
    }
    let accountKey
    if(account){
        const i=list.findIndex(f=>f.path.toLowerCase()==='mods/bf2/settings/controls.con')
        if(i<0)throw Error('missing BF2 control bindings')
        const res=pack?new Response(await pack.asyncRead([[i,0,list[i].size]])):await fetch('./asset-'+i+'-0-'+list[i].size)
        const bytes=new Uint8Array(await res.arrayBuffer())
        if(!res.ok||!bytes.length||bytes.length!==list[i].size)throw Error('invalid BF2 control bindings')
        await localAccount(store,bytes,room?.seat)
        if(!pack&&play&&(!room||room.localId||room.rtc||room.internet&&room.fromMenu))await keepOptions(store)
        if(online&&play){
            await keepAccounts(store)
            // Without a lasting key the game still runs, but asks for the password.
            const response=await fetch('./account-key')
            if(response.ok)accountKey=new Uint8Array(await response.arrayBuffer())
        }
    }
    async function settings(){
        const result={}
        for(const [name,bytes] of await store.read()){
            const path=name.split('/profiles/')[1]
            if(!/^[0-9]+\/(general|audio|video|controls)\.con$/.test(path))continue
            const hash=await crypto.subtle.digest('SHA-256',bytes)
            result[path]={size:bytes.length,sha256:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')}
        }
        return result
    }
    const initial=packed&&play?undefined:await settings()
    startup.prefetchBytes=seed?.length||0
    // Measure only synchronous cache misses. Background prefetch does
    // not block the game and must not be charged to the loading stalls.
    const demand=profile||(benchmark?{reads:0,bytes:0,readMs:0}:null)
    function requestAsset(path,n){
        const then=demand&&performance.now()
        const req=new XMLHttpRequest()
        req.open("GET",path,false)
        req.responseType="arraybuffer";req.send()
        if(req.status!==200)throw Error(path)
        if(demand){demand.reads++;demand.bytes+=n;demand.readMs+=performance.now()-then}
        return new Uint8Array(req.response)
    }
    const ahead={scheduled:0,bytes:0,hits:0,served:0,waitMs:0}
    function readPack(ranges,n){
        if(!demand)return pack.read(ranges,n)
        const start=performance.now(),data=pack.read(ranges,n)
        demand.readMs+=performance.now()-start
        demand.reads++
        demand.bytes+=n
        return data
    }
    function readPages(i,pages){
        if(pack)return readPack(pages.map(p=>[i,p*262144,262144]),pages.length*262144)
        const bytes=requestAsset("asset-pages-"+i+"-"+pages.join("-"),pages.length*262144)
        if(demand)demand.pageBatches=(demand.pageBatches||0)+1
        return bytes
    }
    let batch=readPages
    if(missingPreviews?.length){
        const {previewRecorder}=await import('./map_previews.mjs')
        gpu.preview=previewRecorder(missingPreviews,(i,body)=>{
            if(previews)return previews.save(i,body).catch(()=>{})
            fetch('./map-mips-'+i,{method:'POST',body}).catch(()=>{})
        })
    }
    const visited=tracePages?new Map():null
    if(pack&&joinMeter)pack.send({type:'meter',joinMeter})
    const reportScan=room?.rtc&&room.join?scan=>postMessage({scan}):null
    const streaming=pack?streamingPrefetch(list,pack.send,d3dx&&prefetch,reportScan):null
    const cachedRead=assetReader(list,(i,start,n)=>{
        gpu.preview?.read(i)
        const preview=previews?.loaded.get(i)
        if(preview)return preview.subarray(start,start+n)
        if(pack)return readPack([[i,start,n]],n)
        return requestAsset("asset-"+i+"-"+start+"-"+n,n)
    },
        undefined,seed,(i,pages,plan)=>batch(i,pages,plan),visited,packed,streaming)
    // Count real first touches even when the startup seed or a batch
    // satisfies them without a trip to the I/O worker.
    const touched=pack?.events&&new Set()
    const read=!touched?cachedRead:(i,start,n)=>{
        for(let page=Math.floor(start/262144);page*262144<start+n;page++){
            const key=i+':'+page
            if(touched.has(key))continue
            touched.add(key)
            pack.events.push({reason:'engine',path:list[i].path,page,frame:presented,time:performance.timeOrigin+performance.now()})
        }
        return cachedRead(i,start,n)
    }
    function warmObjects(){
        if(d3dx&&prefetch&&self.crossOriginIsolated&&batch===readPages)
            batch=archivePrefetch(list,readPages,benchmark?ahead:null)
        if(d3dx&&prefetch)read.warmScripts(async ()=>{
            const response=await fetch('./match-scripts')
            if(!response.ok)throw Error('script prefetch failed')
            return new Uint8Array(await response.arrayBuffer())
        }).then(bytes=>{startup.scriptBytes=bytes})
        if(d3dx)read.warmObjects(async (i,start,n)=>{
            const response=await fetch('asset-'+i+'-'+start+'-'+n)
            if(!response.ok)throw Error('prefetch failed')
            return new Uint8Array(await response.arrayBuffer())
        })
    }
    const effects=await cachedEffects
    if(effects)startup.effects=effects.stats
    const network=netTrace?{}:undefined
    let reportedMissingPB=false
    cache=await savedMenu
    let snapshot,root
    if(cache){
        const version=JSON.stringify([remote.buildId,pack.hash,navigator.language,new Date().getTimezoneOffset()])
        // BF2 fills in default settings during the first launch. Compare
        // against the files at the save boundary, not the empty defaults.
        if(cache.entry?.version===version&&cache.sameProfiles(cache.entry.state?.profiles,await store.read()))
            root=cache.entry.state
        cache.entry=null
        snapshot={save:state=>cache.save({version,state})}
    }
    const runtimeOptions={streaming,snapshot,gpu,lan,online,accountKey,coreSeed,coreSystemParameters,entryDiagnostics,
        onRegistrationRead(){postMessage({registrationRead:true})},
        onMissingPunkBuster(){
            if(desktop&&room?.internet&&!reportedMissingPB){
                reportedMissingPB=true
                postMessage({missingPunkBuster:true})
            }
        },
        installationValue:desktop&&(lan?.internet||online)?installationValue:null,attachLan:fn=>{attachLan=fn},
        internet:room?.internet,join:room?.join?room.seat:false,network,profile,compiled,clockBursts:bursts,d3dx,frame,oman,
        control,longRun,interactive:play&&!control&&!frameLimit&&!benchmark&&!smoke&&!mapTest,profiles:store,audio:audioEnabled?sound=>postMessage({sound}):null}
    const vm=await load(async path=>{
        if(codec&&path==='codec.wasm')return codec
        const response=await fetch(moduleURL(path))
        if(!response.ok)throw Error(path+' '+response.status)
        const bytes=new Uint8Array(await response.arrayBuffer())
        if(entryDiagnostics&&path===(d3dx?'bf2fx.wasm':'bf2.wasm'))await fingerprint(bytes)
        return bytes
    },{list,read,effects},runtimeOptions)
    if(entryDiagnostics)startup.guestSeed=vm.initialSeed
    let audioRate=0
    let hosting=false
    self.onmessage=({data})=>{
        if(data.type==='desktopHost'&&connect&&!room){
            if(hosting)return
            hosting=true
            connect({mode:'host'}).then(channel=>{
                runtimeOptions.lan=channel
                attachLan(channel)
            }).catch(e=>{hosting=false;bridgeEvent({error:e.message})})
        }else if(data.type==='rtcHost'&&!room){
            if(!runtimeOptions.lan){
                runtimeOptions.lan=hostLan()
                if(data.discover)monitorServer(runtimeOptions.lan,server=>postMessage({localServer:server}))
                attachLan(runtimeOptions.lan)
            }
            if(data.port)runtimeOptions.lan.attach(data.seat,data.port)
            else if(data.seat)runtimeOptions.lan.detach(data.seat)
            else if(data.close){
                streaming?.cancel()
                runtimeOptions.lan.close()
                runtimeOptions.lan=null
                attachLan(null)
            }
        }else if(data.type==='audioReady')audioRate=data.sampleRate
        else if(data.type==='pointerEscape'){
            streaming?.pause()
            // Chrome can consume Esc when unlocking. BF2 can skip an input poll across a Present.
            if(play&&vm.wantsPointerLock()&&!escapeFrames){
                vm.receive({type:'keydown',code:'Escape',key:'Escape',keyCode:27})
                escapeFrames=12
            }
        }else{
            // Some browsers deliver only the physical keyup after unlocking.
            if(data.type==='keydown'&&data.code==='Escape')streaming?.pause()
            if(escapeFrames&&data.code==='Escape')return
            if(data.type==='blur')escapeFrames=0
            if((control||play)&&!vm.wantsPointerLock())tab.input(data)
            else vm.receive(data)
        }
    }
    seed=undefined
    startup.readyMs=performance.now()-started
    postMessage({inputReady:true})
    if(root){
        recovering=true
        const result=vm.resume(root)
        root=null
        await result
        if(recovering)throw Error('Startup state did not reach the menu')
    }else for(const n of ['msvcp71.dll','Memory.dll','dice_py.dll','BF2.exe']){
        if(!await vm.execute(n))break
    }
    streaming?.cancel()
    await effects?.flush()
    if(entryDiagnostics)for(const record of vm.records){
        if(!['returned','exit','frame limit'].includes(record.reason))record.build=startup.sha
    }
    const saved=await settings()
    store.close()
    runtimeOptions.lan?.close()
    online?.close()
    if(pack?.events)await pack.asyncRead([]) // Drain queued diagnostic messages.
    postMessage({assetEvents:pack?.events,pages:visited?[...visited.values()]:undefined,gpu:await gpu.verify(),network,profile,startup,benchResult,timing:control||frameLimit?times.report():undefined,browser:navigator.userAgent,frames,initial,saved,audioRate,calls:vm.calls,records:vm.records,imports:vm.imports,elapsed:vm.elapsed()})
}catch(e){
    if(recovering){
        await cache.clear()
        postMessage({retryCold:true})
    }else postMessage({error:String(e),stack:e.stack})
}
}
