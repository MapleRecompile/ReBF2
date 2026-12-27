import {sweepClicks,sweepControl} from './sweep_control.mjs'
import {publicServer} from './public_server.mjs'
import {localRooms} from './local_rooms.mjs'
import {installBridge} from './udp_bridge.mjs'
import {onlineSession} from './online_bridge.mjs'
import {accountKey,savedAccounts} from './saved_accounts.mjs'
import {playFailure,playDiagnostics} from './play_failure.mjs'
import {mapPreviews} from './map_previews.mjs'
import {favorites} from './directory_favorites.mjs'
import {storage,cacheKey,serveEffects} from './effect_cache.mjs'
import {workerSampler} from './worker_sampler.mjs'
import {startupRanges,scriptRanges} from '../web/asset_cache.mjs'
import {optionNames} from '../web/profiles.mjs'
import {omanControl} from './oman_control.mjs'
import {tabCandidate as candidate} from '../web/internet_tab.mjs'
import {menuInput,canvasPointer,captureMouse} from './menu_input.mjs'
import {gzipSync} from 'node:zlib'
import {rawTrace} from './trace.mjs'
import {Readable} from 'node:stream'
import {instrument,saveDraw} from './draw_capture.mjs'
import {scripts} from '../web/gpu.mjs'
import {assets,archiveBatch} from "./assets.mjs"
const wasmMode=process.env.BF2_WASM_MODE||'default'
const wasmOptions=new Map([
    ['default',null],
    ['indirect','--no-wasm-inlining-call-indirect'],
    ['eager','--no-wasm-lazy-compilation'],
    ['optimized','--no-liftoff --wasm-lazy-compilation']
])
if(!wasmOptions.has(wasmMode))throw Error('unknown Wasm compiler mode')
const wasmFlags=wasmOptions.get(wasmMode)
const offlineAudio=process.argv.includes('--offline-audio')
const interactive=process.argv.includes('--interactive')
const online=process.argv.includes('--online')
if(online&&!interactive)throw Error('--online requires --interactive')
const threadedGPU=process.argv.includes('--render-worker')||
    (process.env.BF2_D3DX==='1'&&process.env.BF2_INLINE_GPU!=='1')
const sceneCapture=process.argv.includes('--scene-capture')
const dalian=process.argv.includes('--dalian-test')
if(dalian&&process.argv.some(a=>['--benchmark','--spawn-test','--interactive','--oman-test','--scene-capture','--sample-worker'].includes(a)))
    throw Error('Run --dalian-test as a standalone map load')
const stationary=process.argv.includes('--sweep-test')
if(stationary&&(interactive||dalian||process.argv.includes('--sample-loading')||!process.argv.includes('--account')))
    throw Error('Use BF2_D3DX=1 node tools/browser.mjs --account --sweep-test')
const benchmark=stationary||dalian||process.argv.includes('--benchmark')
const profileClock=process.argv.includes('--profile-clock')
if(profileClock&&(!benchmark||interactive||process.argv.some(a=>a.startsWith('--profile-')&&a!=='--profile-clock')))
    throw Error('clock profiling requires a standalone headless benchmark')
const sampleWorker=process.argv.includes('--sample-worker')
const sampleLoading=process.argv.includes('--sample-loading')
if(sampleWorker&&sampleLoading)throw Error('choose only one sampling window')
const cpuSampling=sampleWorker||sampleLoading
if(cpuSampling&&(!benchmark||interactive||process.argv.some(a=>a.startsWith('--profile-'))))
    throw Error('CPU sampling requires a standalone headless benchmark')
let sampler,cpuSamples,loadPoints
const spawnTest=benchmark||process.argv.includes('--spawn-test')
const omanTest=stationary?sweepControl():dalian?omanControl(false,false,true):sceneCapture||spawnTest||process.argv.includes('--oman-test')?omanControl(spawnTest,spawnTest):null
const mapTest=process.argv.includes('--map-test')?omanControl():null
if(mapTest&&(interactive||omanTest||process.env.BF2_D3DX!=='1'||!process.argv.includes('--account')))
    throw Error('Use BF2_D3DX=1 node tools/browser.mjs --account --map-test')
let mapStart
const coreRoute=process.env.BF2_CORE_SCENE
const coreRuns=[]
const coreSeed=process.env.BF2_CORE_SEED===undefined?null:Number(process.env.BF2_CORE_SEED)
if(coreRoute&&(interactive||benchmark||mapTest||omanTest||!Number.isSafeInteger(coreSeed)))
    throw Error('invalid offline scene mode')
const switchTest=process.argv.includes('--packed-switch')
if(switchTest&&(!process.env.BF2_PACK_ROOT||coreRoute!=='return-menu'||!process.argv.includes('--trace-pages')))
    throw Error('--packed-switch requires BF2_PACK_ROOT, BF2_CORE_SCENE=return-menu and --trace-pages')
const createRoute=coreRoute?(await import('./core_scene.mjs'))[switchTest?'switchScene':'coreScene']:null
const control=!!coreRoute||!!mapTest||!!omanTest||process.argv.includes('--control')
const samples=[]
const timeoutMs=Number(process.env.BF2_TIMEOUT_MS||(interactive?14400000:omanTest?7200000:process.env.BF2_D3DX==='1'?900000:300000))
if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>86400000)throw Error('invalid timeout')
if(omanTest&&process.env.BF2_D3DX!=='1')throw Error('--oman-test requires BF2_D3DX=1')
const reloadTest=process.argv.includes('--reload')
const profileTest=process.argv.includes('--profile-test')
const replay=process.argv.includes('--replay')
const catalogue=replay||profileTest?{list:[]}:assets()
const menuTest=process.argv.includes('--packed-menu')
const packedRoot=(dalian||menuTest||coreRoute)&&process.env.BF2_PACK_ROOT
if(menuTest&&(!packedRoot||!process.argv.includes('--oman-test')||dalian||benchmark))
    throw Error('--packed-menu requires --oman-test and BF2_PACK_ROOT')
const transfers=[]
let phase='startup',holdUntil,selectedClicks
function transfer(file,start,bytes,url){
    if(menuTest||packedRoot&&reloadTest)transfers.push({phase,file,start,bytes,url,ms:performance.now()-launchTime})
}
const webRoot=process.env.BF2_WEB_ROOT||(packedRoot?packedRoot+'/site/client':'build/web')
let meta
const resources=new Map()
if(packedRoot){
    const {readIndex}=await import('./r2/pack.mjs')
    const {meta:entry,index}=readIndex(webRoot+'/..',webRoot)
    meta=entry
    for(const resource of [meta,...index.objects])resources.set(resource.url.slice(3),resource)
}
const rangeDelay=Number(process.env.BF2_RANGE_DELAY_MS||0)
if(packedRoot&&(!Number.isSafeInteger(rangeDelay)||rangeDelay<0||rangeDelay>10000))throw Error('invalid range delay')
const trace=process.env.BF2_TRACE_FILE||'build/controls/graphics.bin'
const afterClicks=JSON.parse(process.env.BF2_RELOAD_CLICKS||'[]')
const clicks=omanTest||mapTest?[[320,185],[530,414]]:JSON.parse(process.env.BF2_CLICKS||'[]')
for(const targets of [clicks,afterClicks])if(!Array.isArray(targets)||targets.some(a=>!Array.isArray(a)||a.length!==2||
    a.some(v=>!Number.isInteger(v)||v<0||v>4096)))throw Error('invalid click sequence')
if(stationary)clicks.splice(0,clicks.length,...sweepClicks)
const frameLimit=Number(process.env.BF2_FRAMES||0)
if(!Number.isInteger(frameLimit)||frameLimit<0||frameLimit>500)throw Error('invalid capture length')
const frames=mapTest?null:replay?mkdtempSync('build/replay-'):frameLimit||control?mkdtempSync('build/client-'):null
import {createServer} from 'node:http'
import {statSync,appendFileSync,readFileSync,existsSync,renameSync,createReadStream,mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {createHash,randomUUID} from 'node:crypto'
let effects
if(process.env.BF2_EFFECT_CACHE==='1'&&process.env.BF2_D3DX==='1'&&!profileTest&&!replay){
    try{effects=storage(cacheKey(catalogue,webRoot+'/bf2fx.wasm'))}
    catch(e){console.error('Shader cache unavailable',e.message)}
}
const previews=process.env.BF2_D3DX==='1'&&!profileTest&&!replay&&process.env.BF2_MAP_CACHE!=='0'?
    mapPreviews(catalogue):null
const room=process.env.BF2_SEAT?JSON.parse(readFileSync(process.env.BF2_SEAT)):null
if(process.env.BF2_JOIN==='1'){
    if(room?.seat!==2)throw Error('BF2_JOIN requires seat 2')
    room.join=true
}
let savedKey
const optionDir=interactive&&!room?'build/local-options':null
const base='/'+randomUUID()+'/'
const prefix=packedRoot?base+'client/':base
let chrome,launchTime,firstFrameMs
// Sample this test Chrome process tree only. Shared pages can be counted twice.
const memory={peakTreeRSSKiB:0,samples:0,intervalMs:1000}
function sample(){
    if(process.env.BF2_FUNCTIONAL==='1'||process.platform==='win32')return
    try{
        const rows=execFileSync('ps',['-Ao','pid=,ppid=,rss='],{encoding:'utf8',stdio:['ignore','pipe','ignore']})
            .trim().split('\n').map(line=>line.trim().split(/\s+/).map(Number))
        const tree=new Set([chrome.pid])
        let previous
        do{
            previous=tree.size
            for(const [pid,parent] of rows)if(tree.has(parent))tree.add(pid)
        }while(tree.size!==previous)
        const total=rows.reduce((n,[pid,,rss])=>tree.has(pid)?n+rss:n,0)
        if(total>0){memory.peakTreeRSSKiB=Math.max(memory.peakTreeRSSKiB,total);memory.samples++}
    }catch{memory.unavailable=true}
}
const costProfile=process.argv.includes('--profile-cost')
const server=createServer(async(req,res)=>{
    if(costProfile||process.env.BF2_D3DX==='1'){
        res.setHeader('Cross-Origin-Opener-Policy','same-origin')
        res.setHeader('Cross-Origin-Embedder-Policy','require-corp')
    }
    const resource=packedRoot&&req.url.startsWith(base)&&resources.get(req.url.slice(base.length))
    if(resource&&req.method==='GET'){
        const range=/^bytes=(\d+)-(\d+)$/.exec(req.headers.range)
        if(!range)return res.writeHead(416).end()
        const start=Number(range[1]),end=Number(range[2])
        if(start>end||end>=resource.size||end-start>=8388608)return res.writeHead(416).end()
        // Measure OPFS replay independently of the HTTP cache.
        if(reloadTest)res.setHeader('Cache-Control','no-store')
        transfer(resource===meta?'index':'assets',start,end-start+1,resource.url)
        if(rangeDelay)await new Promise(resolve=>setTimeout(resolve,rangeDelay))
        res.writeHead(206,{'Content-Range':'bytes '+start+'-'+end+'/'+resource.size,'Content-Length':end-start+1})
        return createReadStream(webRoot+'/'+resource.url,{start,end}).on('error',()=>res.destroy()).pipe(res)
    }
    if(!req.url.startsWith(prefix)){res.writeHead(404).end();return}
    const path=req.url.slice(prefix.length)
    if(packedRoot&&path==='pack-v2.json'){
        const body=JSON.stringify(meta)
        transfer(path,0,Buffer.byteLength(body))
        return res.end(body)
    }
    if(menuTest&&/^(bf2fx|codec|vertex|zstd)\.wasm$/.test(path))transfer(path,0,statSync(webRoot+'/'+path).size)
    if(packedRoot&&/^(?:(?:build|packed|io|index|scheduler|page_cache|zstd)\.mjs|zstd\.wasm)$/.test(path)){
        res.setHeader('Content-Type',path.endsWith('.wasm')?'application/wasm':'text/javascript')
        if(path==='io.mjs'&&process.argv.includes('--no-opfs'))
            res.write("Object.defineProperty(navigator,'storage',{value:undefined});\n")
        return createReadStream(webRoot+'/'+path).on('error',()=>res.writeHead(404).end()).pipe(res)
    }
    if(previews&&/^map-mips-[0-9]+$/.test(path)&&req.method==='POST'){
        if(req.headers.origin!=='http://127.0.0.1:'+server.address().port||Number(req.headers['content-length'])!==699064)
            return res.writeHead(400).end()
        const chunks=[]
        for await(const chunk of req)chunks.push(chunk)
        try{
            const saved=previews.save(Number(path.slice(9)),Buffer.concat(chunks))
            return res.writeHead(saved?204:400).end()
        }catch{return res.writeHead(500).end()}
    }
    if(interactive&&path==='internet-favorites')
        return favorites(req,res,'build/local-options','http://127.0.0.1:'+server.address().port)
    if(online&&path==='accounts')
        return savedAccounts(req,res,'build/local-options','http://127.0.0.1:'+server.address().port)
    if(online&&path==='account-key'){
        res.setHeader('Cache-Control','no-store')
        try{return res.end(await (savedKey??=accountKey('build/local-options')))}catch(err){
            savedKey=null
            console.error('Saved password key',err.message)
            return res.writeHead(500).end()
        }
    }
    if(optionDir&&path.startsWith('option-')&&optionNames.includes(path.slice(7))){
        const file=optionDir+'/'+path.slice(7)+'.con'
        res.setHeader('Cache-Control','no-store')
        try{
            if(req.method==='GET'){
                if(!existsSync(file))return res.writeHead(204).end()
                return res.end(readFileSync(file))
            }
            if(req.method!=='POST'||req.headers.origin!=='http://127.0.0.1:'+server.address().port)
                return res.writeHead(403).end()
            const size=Number(req.headers['content-length'])
            if(!Number.isSafeInteger(size)||size<1||size>1048576)return res.writeHead(413).end()
            const chunks=[]
            for await(const part of req)chunks.push(part)
            const data=Buffer.concat(chunks)
            if(data.length!==size)return res.writeHead(400).end()
            mkdirSync(optionDir,{recursive:true})
            const tmp=file+'.'+randomUUID()
            writeFileSync(tmp,data,{flag:'wx'})
            renameSync(tmp,file)
            return res.writeHead(204).end()
        }catch(err){
            console.error('Local option file',err.message)
            return res.writeHead(500).end()
        }
    }
    if(effects&&path==='effects')return serveEffects(effects,req,res)
    if(!path){
        res.setHeader('Content-Type','text/html; charset=utf-8')
        if(profileTest)return res.end(`<script>
            function phase(name){
                const w=new Worker('profile-worker.mjs',{type:'module'})
                function finish(result){
                    w.terminate()
                    if(name==='write'&&result.phase===name)phase('read')
                    else fetch('result',{method:'POST',body:JSON.stringify(result)})
                }
                w.onmessage=e=>finish(e.data)
                w.onerror=e=>finish({error:e.message})
                w.postMessage(name)
            }
            phase('write')
        </script>`)
        res.end(`<!doctype html><title>BF2</title>
        ${interactive?`<style>
        html,body{margin:0;width:100%;height:100%;overflow:hidden;background:black}
        #view{display:block;width:100%;height:100%;object-fit:fill;outline:none}
        #out{position:fixed;top:0;left:0;max-width:100%;max-height:100%;white-space:pre-wrap;overflow:auto;color:white;background:#000b;margin:0}
        #out:empty,#shaderStatus:empty{display:none}
        #out.joining{inset:0;display:grid;place-content:center;text-align:center;background:#202020;color:#ffca26;
            font:bold clamp(16px,2vh,26px)/1.7 sans-serif;pointer-events:none;overflow-wrap:anywhere}
        #out.joining.live{inset:auto 0 0 auto;padding:.4em 1em;background:#111e;font-size:15px}
        #shaderStatus{position:fixed;bottom:0;left:50%;transform:translateX(-50%);pointer-events:none;
            font:bold 2vh/4vh sans-serif;color:#ffca26;background:#111e;padding:0 1em;white-space:nowrap}
        </style>`:''}<canvas id="view"></canvas><pre id="out">Loading Worker</pre><div id="shaderStatus"></div><script>
        ;(async()=>{
        const out=document.getElementById('out')
        const localRoom=${JSON.stringify(room)}
        const restore=JSON.parse(sessionStorage.getItem('returnToList'))
        sessionStorage.removeItem('returnToList')
        const audioOut=(await import('./audio.mjs')).output()
        let context
        await launch(null,null)
        // BF2 reads +joinServer at boot. Keep the compiled code, never the guest
        // memory, canvas, or input handlers belonging to the previous session.
        async function launch(joining,engineModule){
        const view=document.getElementById('view')
        const inputs=new AbortController()
        const {signal}=inputs
        let shaderTimer,joinTimer
        const w=new Worker('worker.mjs',{type:'module'})
        function joinServer(row){
            if(signal.aborted)return
            setRelative?.(false)
            inputs.abort()
            local?.stop()
            w.onmessage=w.onerror=null
            w.terminate()
            audioOut.receive({op:'reset'})
            clearTimeout(shaderTimer)
            clearTimeout(joinTimer)
            shaderStatus.textContent=''
            view.replaceWith(view.cloneNode(false))
            launch(row,engineModule).catch(error=>{
                out.className=''
                out.textContent=String(error)
            })
        }
        function progress(stage){
            out.className='joining'
            out.textContent=stage+' · '+joining.internet.name+'\\nF8 to return to list'
        }
        function returnToList(reason){
            sessionStorage.setItem('returnToList',JSON.stringify({...joining,reason}))
            location.reload()
        }
        const previous=sessionStorage.getItem('startup')
        if(joining)progress('Preparing connection')
        window.addEventListener('keydown',e=>{
            if(visitor&&e.code==='F8'){e.preventDefault();location.reload()}
            if(joining&&e.code==='F8'){e.preventDefault();returnToList('Connection cancelled')}
        },{signal})
        // Render a bounded sample from the first real source. Keep PCM local.
        const offline=${offlineAudio}?new OfflineAudioContext(2,480000,48000):null
        let rendered=null,origin=null
        if(offline)audioOut.unlock(offline)
        function sound(message){
            if(rendered)return
            if(!offline)return audioOut.receive(message)
            if(message.op==='play')origin??=performance.now()
            const elapsed=origin===null?0:(performance.now()-origin)/1000
            if(elapsed<10)audioOut.receive(message,elapsed)
            else render()
        }
        function render(){
            if(!rendered&&origin!==null){
                rendered=offline.startRendering().then(buffer=>{
                    let peak=0,nonzero=0
                    for(let i=0;i<buffer.numberOfChannels;i++){
                        for(const x of buffer.getChannelData(i)){
                            peak=Math.max(peak,Math.abs(x))
                            if(x!==0)nonzero++
                        }
                    }
                    return {peak,nonzero,rate:buffer.sampleRate,frames:buffer.length}
                })
            }
        }
        const local=${interactive}&&!localRoom&&!joining?(await import('./desktop.mjs')).desktopMenu(view,w):null
        const visitor=await local?.resume()
        if(visitor)out.textContent='Joining local server · F8 to leave'
        const candidate=(${candidate.toString()})
        const installationValue=(joining?.internet||${online}&&!localRoom&&!visitor)&&${interactive}?
            await (await import('./desktop.mjs')).askInstallationValue():null
        if(joining)progress('Checking server directory')
        const canvas=view.transferControlToOffscreen()
        w.postMessage({canvas,stationary:${stationary},packed:${!!packedRoot},tracePages:${process.argv.includes('--trace-pages')},engineModule,installationValue,coreSeed:${coreSeed},coreSystemParameters:${process.argv.includes('--core-system-parameters')},entryDiagnostics:${process.argv.includes('--entry-diagnostics')},mapTest:${!!mapTest},missingPreviews:${JSON.stringify(previews?.missing||[])},desktop:${interactive},online:${online},room:localRoom||visitor||joining,netTrace:${process.argv.includes('--net-trace')},useEffects:${!!effects},prefetch:${process.env.BF2_PREFETCH!=='0'},threadedGPU:${threadedGPU},play:${interactive},benchmark:${benchmark},profileClock:${profileClock},sampleWorker:${sampleWorker},splitLoading:${process.argv.includes('--split-loading')},profileCPU:${process.argv.includes('--profile-cpu')},profileTime:${costProfile||process.argv.includes('--profile-time')},costProfile:${costProfile},sceneCapture:${sceneCapture},continueAfterCapture:${spawnTest},audioEnabled:${offlineAudio||process.argv.includes('--audio')},longRun:${interactive||control},control:${control},oman:${process.argv.includes('--oman')},beforeReload:${reloadTest}&&!previous,account:${!!omanTest||process.argv.includes('--account')},frameLimit:${frameLimit},d3dx:${process.env.BF2_D3DX==='1'},replayMode:${replay},smoke:${process.argv.includes('--gpu-test')}},installationValue?[canvas,installationValue.buffer]:[canvas])
        const targets=previous?${JSON.stringify(afterClicks)}:${JSON.stringify(clicks)}
        const script=(${menuInput.toString()})(view,targets)
        function frame(data){
            if(data.number===1&&!previous)fetch('./first-present',{method:'POST'})
            if(joining&&data.number===1){
                out.classList.add('live')
                out.textContent='Connecting to '+joining.internet.name+' · F8 to return to list'
                joinTimer=setTimeout(()=>{out.className='';out.textContent=''},12000)
            }
            if(data.clicks)targets.push(...data.clicks)
            script.frame(data)
        }
        let cacheWarning
        async function done(data){
            if(cacheWarning)data.cacheWarning=cacheWarning
            local?.stop()
            if(offline){render();data.offlineAudio=await rendered}
            if(script.actions.length)data.actions=script.actions
            if(${reloadTest}&&!previous&&!data.error&&(!${!!coreRoute}||data.records?.at(-1)?.reason==="frame limit")&&(data.frames?.length||data.gpu?.stats?.presents)){
                sessionStorage.setItem('startup',JSON.stringify(data))
                location.reload()
                return
            }
            if(previous)data.beforeReload=JSON.parse(previous)
            const failure=${interactive}&&(${playFailure.toString()})(data)
            if(failure){
                setRelative?.(false)
                w.terminate()
                clearTimeout(joinTimer)
                out.className=''
                out.textContent='BF2 stopped. Reload this page to restart.\\n'+failure
            }
            fetch('result',{method:'POST',body:JSON.stringify(failure?
                {error:failure,diagnostics:(${playDiagnostics.toString()})(data)}:data)})
        }
        let setRelative,openInternet
        function connectInput(){
            if(joining)progress('Preparing first frame')
            else out.textContent=''
            async function unlock(e){
                if(!e.isTrusted)return
                try{
                    context??=new AudioContext()
                    await context.resume()
                    if(!signal.aborted&&context.state==='running'){
                        view.removeEventListener('mousedown',unlock)
                        view.removeEventListener('keydown',unlock)
                        audioOut.unlock(context)
                        w.postMessage({type:'audioReady',sampleRate:context.sampleRate})
                    }
                }catch(error){out.textContent='Audio '+String(error)}
            }
            if(context?.state==='running')w.postMessage({type:'audioReady',sampleRate:context.sampleRate})
            view.addEventListener('mousedown',unlock)
            view.addEventListener('keydown',unlock)
            const pointer=(${canvasPointer.toString()})(view)
            openInternet=async()=>{
                const {internetMenu}=await import('./internet_menu.mjs')
                if(signal.aborted)return
                openInternet=internetMenu(view,e=>w.postMessage({type:'mousemove',...pointer(e)}),${interactive},localRoom?null:joinServer,joining?null:restore,fetch,signal)
                openInternet()
            }
            if(${interactive})setRelative=(${captureMouse.toString()})(view,event=>w.postMessage(event),signal)
            view.tabIndex=0
            view.focus()
            if(restore&&!joining)openInternet()
            for(const type of ['keydown','keyup','mousedown','mouseup','mousemove','wheel','focus','blur']){
                const target=['focus','blur'].includes(type)?window:view
                target.addEventListener(type,e=>{
                    if(e.repeat)return
                    if(type==='mousedown')view.focus()
                    if(e.cancelable)e.preventDefault()
                    const point=pointer(e)
                    const tab=candidate(e,point,view,!!local&&!visitor)
                    // BF2's own server list works once the account service is connected.
                    const tabCandidate=${online}&&tab?.[2]==='internet'?undefined:tab
                    w.postMessage({type,tabCandidate,code:e.code,key:e.key,keyCode:e.keyCode,button:e.button,...point,
                        wheel:type==='wheel'?-120*Math.sign(e.deltaY):0})
                },{passive:false,signal})
            }
            view.addEventListener('contextmenu',e=>e.preventDefault())
        }
        w.onmessage=({data})=>{
            if(data.progress?.part==='cache')cacheWarning=data.progress.reason
            if(data.progress)return
            if(data.engineModule){engineModule=data.engineModule;return}
            if(data.joinStage)return progress(data.joinStage)
            if(data.registrationRead){
                if(${process.env.BF2_JOIN_LOG==='1'})fetch('./registration-read',{method:'POST'})
                return
            }
            if(data.missingPunkBuster){
                shaderStatus.textContent='BF2 could not load the PunkBuster client (pbcl.dll)'
                clearTimeout(shaderTimer)
                shaderTimer=setTimeout(()=>shaderStatus.textContent='',8000)
                if(${process.env.BF2_JOIN_LOG==='1'})fetch('./missing-pb-client',{method:'POST'})
                return
            }
            if(data.firstReply){
                if(out.classList.contains('live'))out.textContent='Server responded · '+joining.internet.name+' · F8 to return to list'
                return
            }
            if(joining&&(data.bridgeError||data.error))return returnToList(data.bridgeError||data.error)
            if(data.bridgeError||visitor&&data.error){
                out.textContent=(data.bridgeError||data.error)+(visitor?' · F8 to leave':'')
                return
            }
            if(data.shaderWrites){
                shaderStatus.textContent='Compiling shaders · '+data.shaderWrites+' files written'
                clearTimeout(shaderTimer)
                shaderTimer=setTimeout(()=>shaderStatus.textContent='',2500)
            }
            else if(data.localTab)setTimeout(()=>local?.open(data.localTab),100)
            else if(data.internet)openInternet()
            else if('relative' in data)setRelative?.(data.relative)
            else if(data.sound)sound(data.sound)
            else if(data.inputReady)connectInput()
            else if(data.frame)frame(data.frame)
            else done(data)
        }
        w.onerror=e=>done({error:e.message})
        }
        })().catch(e=>document.getElementById('out').textContent=String(e))</script>`)
    }else if(path==='registration-read'&&req.method==='POST'&&interactive&&process.env.BF2_JOIN_LOG==='1'){
        console.error('[BF2 join] BF2 read the installation record')
        res.end()
    }else if(path==='missing-pb-client'&&req.method==='POST'&&interactive&&process.env.BF2_JOIN_LOG==='1'){
        console.error('[BF2 join] PunkBuster client load failed (pbcl.dll)')
        res.end()
    }else if(path==='first-present'&&req.method==='POST'){
        firstFrameMs??=performance.now()-launchTime
        res.end()
    }else if(path==='result'&&req.method==='POST'){
        let body=''
        for await(const data of req)body+=data
        res.end()
        const result=JSON.parse(body)
        if(packedRoot&&reloadTest)result.transfers=transfers
        if(coreRoute)result.coreRuns=coreRuns.map(run=>({history:run.history,ended:run.ended}))
        if(switchTest){
            const sessions=result.assetEvents?.filter(e=>e.reason==='session'&&e.phase==='loading')||[]
            if(!coreRuns.at(-1)?.ended||sessions.at(-1)?.level!=='strike_at_karkand')
                result.error||='Expected Karkand after disconnect'
        }
        if(interactive&&result.error){
            console.error('BF2 stopped',result.error)
            if(result.diagnostics)console.error('BF2 diagnostics',JSON.stringify(result.diagnostics))
            return
        }
        if(wasmFlags)result.wasmFlags=wasmFlags
        if(firstFrameMs!==undefined)result.launchToFirstFrameMs=firstFrameMs
        if(stationary&&!result.benchResult)
            result.error||=result.records?.at(-1)?.reason||'Clean Sweep benchmark did not finish'
        if(omanTest){
            result.navigation=omanTest.history
            result.samples=samples
            if(menuTest){
                result.transfers=transfers
                if(phase!=='joined')result.error||='Oman did not reach Join Game'
            }
            if(dalian){
                const at=state=>samples.find(s=>s.frame===omanTest.history.find(e=>e.state===state)?.number)
                const from=at('selection'),to=at('loading')
                if(!from||!to)result.error||='Dalian Plant 16 did not reach Join Game'
                else result.dalian={packed:!!packedRoot,rangeDelayMs:packedRoot?rangeDelay:0,ms:to.elapsedMs-from.elapsedMs,readMs:to.readMs-from.readMs,
                    reads:to.reads-from.reads,bytes:to.bytes-from.bytes}
            }
        }
        if(mapTest){
            result.mapFrames=samples
            const rows=samples.filter(x=>x.offset&&x.offset%60===0)
            if(rows.length!==17||new Set(rows.map(x=>x.hash)).size!==17)
                result.error||='Expected 17 distinct singleplayer selections'
        }
        if(cpuSamples)result.cpuSamples=cpuSamples
        if(frames)result.directory=frames
        if(result.beforeReload)result.beforeReload.directory=frames+'/before'
        sample()
        result.memory=memory
        console.log(JSON.stringify(result,null,2))
        if(result.error||result.gpu?.errors.length)process.exitCode=1
        chrome.kill();server.close();clearTimeout(timeout)
    }else{
        if(sceneCapture&&req.method==='POST'&&/^scene-(stream|[0-3])$/.test(path)){
            const parts=[]
            for await(const part of req)parts.push(part)
            if(path==='scene-stream')appendFileSync(frames+'/scene.bin.gz',gzipSync(Buffer.concat(parts),{level:1}))
            else writeFileSync(frames+'/'+path+'.rgba',Buffer.concat(parts))
            return res.end()
        }
        if(sampleWorker&&req.method==='POST'&&(path==='sample-start'||path==='sample-stop')){
            try{
                if(path==='sample-start')await sampler.start()
                else{
                    let body=''
                    for await(const data of req)body+=data
                    cpuSamples=await sampler.stop(body?JSON.parse(body):undefined)
                }
                return res.end()
            }catch(error){
                console.error(error)
                return res.writeHead(500).end()
            }
        }
        if(benchmark&&path==='bench-progress'&&req.method==='POST'){
            console.error('benchmark progress',Number(req.headers['x-frame']),Number(req.headers['x-age']))
            return res.end()
        }
        if(control&&path==='snapshot'&&req.method==='POST'){
            const data=[]
            for await(const part of req)data.push(part)
            const pixels=Buffer.concat(data)
            if(coreRoute){
                try{
                    const number=Number(req.headers['x-frame'])
                    if(!coreRuns.length||coreRuns.at(-1).ended)coreRuns.push(createRoute(coreRoute))
                    if(coreRuns.length>2)throw Error('unexpected extra scene run')
                    const run=coreRuns.at(-1)
                    const reply=run.next(pixels,number,Number(req.headers['x-draws']),req.headers['x-map-detached']==='true')
                    const step=run.history.at(-1)
                    if(step?.number===number)console.error('CORE_SCENE',coreRuns.length,step.state,number,step.hash)
                    else if(number%300===0||(['move','disconnect'].includes(step?.state)&&number%60===0)){
                        console.error('CORE_WAIT',coreRuns.length,step?.state,number,req.headers['x-scene-cursor'],req.headers['x-map-detached'])
                    }
                    return res.end(JSON.stringify(reply))
                }catch(error){
                    return res.end(JSON.stringify({sceneError:String(error)}))
                }
            }
            if(!mapTest){
                writeFileSync(frames+'/latest.tmp',pixels)
                renameSync(frames+'/latest.tmp',frames+'/latest.rgba')
            }
            const progress={frame:Number(req.headers['x-frame']),elapsedMs:Number(req.headers['x-elapsed']),
                heapBytes:Number(req.headers['x-heap']),indexedDrawCalls:Number(req.headers['x-draws'])}
            if(benchmark)Object.assign(progress,{steps:Number(req.headers['x-steps']),
                batchedCharacters:Number(req.headers['x-batched-characters']||0),
                reads:Number(req.headers['x-reads']),bytes:Number(req.headers['x-bytes']),
                pageBatches:Number(req.headers['x-page-batches']||0),readMs:Number(req.headers['x-read-ms'])})
            if(benchmark)for(const key of ['scheduled','bytes','hits','served','waitMs'])
                progress['ahead_'+key]=Number(req.headers['x-ahead-'+key.toLowerCase()]||0)
            if(benchmark&&req.headers['x-folded-bytes']!==undefined){
                progress.foldedBytes=Number(req.headers['x-folded-bytes'])
                progress.hashedBytes=Number(req.headers['x-hashed-bytes'])
                progress.comparedNodes=Number(req.headers['x-compared-nodes']||0)
            }
            if(benchmark&&req.headers['x-dispatch-reuses']!==undefined){
                progress.dispatchReuses=Number(req.headers['x-dispatch-reuses'])
                progress.dispatchMisses=Number(req.headers['x-dispatch-misses'])
            }
            if(mapTest){
                if(!mapStart){
                    const ops=mapTest.next(pixels,progress.frame)
                    if(mapTest.history.at(-1)?.state!=='maps')return res.end(JSON.stringify(ops))
                    mapStart=progress.frame
                }
                const offset=progress.frame-mapStart
                samples.push({offset,ms:progress.elapsedMs,gap:Number(req.headers['x-map-gap']),hash:createHash('sha256').update(pixels).digest('hex')})
                if(offset>=17*60)return res.end('"stop"')
                const row=offset/60
                return res.end(JSON.stringify(Number.isInteger(row)?[[84,Math.round(265+row*15.65)]]:[]))
            }
            if(omanTest)samples.push(progress)
            writeFileSync(frames+'/progress.json',JSON.stringify(progress))
            const input=frames+'/input.json'
            if(!existsSync(input)){
                if(menuTest&&phase==='idle'){
                    if(performance.now()<holdUntil)return res.end('[]')
                    phase='loading'
                    samples.at(-1).startMap=true
                    return res.end(JSON.stringify(selectedClicks))
                }
                const clicks=omanTest?.next(pixels,Number(req.headers['x-frame']))??[]
                if(menuTest&&clicks.length){
                    const event=omanTest.history.at(-1)
                    console.error('packed-menu',event.state,progress.elapsedMs,transfers.length)
                    if(event.state==='menu')phase='browse'
                    if(event.state==='selection'){
                        phase='idle'
                        selectedClicks=clicks
                        holdUntil=performance.now()+60000
                        return res.end('[]')
                    }
                    if(event.state==='loading'){
                        phase='joined'
                        return res.end('"stop"')
                    }
                }
                // Use the same verified transitions as check_targets. The worker
                // is waiting for this response, so no load work escapes the window.
                if(sampleLoading){
                    const event=omanTest.history.at(-1)
                    if(event?.number===progress.frame&&event.state==='selection'){
                        await sampler.start()
                        loadPoints=[]
                    }
                    loadPoints?.push({time:performance.now(),frame:progress.frame,steps:progress.steps})
                    if(event?.number===progress.frame&&event.state==='loading'){
                        cpuSamples={window:'selectionToJoin',...await sampler.stop({loading:loadPoints})}
                        loadPoints=undefined
                    }
                }
                if(benchmark&&omanTest.history.at(-1)?.state==='selected')
                    return res.end(JSON.stringify({benchmark:true,clicks}))
                return res.end(JSON.stringify(clicks))
            }
            const ops=JSON.parse(readFileSync(input))
            renameSync(input,frames+'/received.json')
            return res.end(JSON.stringify(ops))
        }
        if(replay&&path==='trace')return Readable.from(rawTrace(trace)).on('error',err=>res.destroy(err)).pipe(res)
        if(replay&&req.method==='POST'&&path.startsWith('draw-')){
            const parts=[]
            for await(const data of req)parts.push(data)
            saveDraw(frames,path,Buffer.concat(parts))
            return res.end()
        }
        if(frames&&req.method==='POST'&&/^(?:before-)?frame-[0-9]+$/.test(path)){
            if(process.env.BF2_DRAWS_ONLY==='1'){req.resume();return res.end()}
            const chunks=[]
            for await(const data of req)chunks.push(data)
            const dir=path.startsWith('before-')?frames+'/before':frames
            if(dir!==frames)mkdirSync(dir,{recursive:true})
            writeFileSync(dir+'/'+path.split('-').at(-1).padStart(6,'0')+'.rgba',Buffer.concat(chunks))
            return res.end()
        }
        if(path==='startup-assets'||path==='match-scripts'){
            try{
                const ranges=(path==='match-scripts'?scriptRanges:startupRanges)(catalogue.list)
                res.setHeader('Content-Length',ranges.reduce((n,r)=>n+r[2],0))
                for(const range of ranges)res.write(catalogue.read(...range))
                return res.end()
            }catch{res.destroy();return}
        }
        if(path==="index")return res.end(JSON.stringify(catalogue.list))
        if(path.startsWith('asset-pages-')){
            if(!/^asset-pages-\d{1,8}(-\d{1,8}){2,8}$/.test(path))return res.writeHead(416).end()
            const [i,...pages]=path.slice(12).split('-').map(Number)
            try{
                const data=archiveBatch(catalogue,i,pages)
                if(process.env.BF2_LOG_RANGES==='1')
                    for(const p of pages)console.error('asset-range',i,p*262144,262144)
                return res.end(data)
            }catch{return res.writeHead(416).end()}
        }
        const range=path.match(/^asset-([0-9]+)-([0-9]+)-([0-9]+)$/)
        if(range&&process.env.BF2_LOG_RANGES==='1')console.error('asset-range',...range.slice(1))
        if(range){try{return res.end(catalogue.read(...range.slice(1).map(Number)))}catch{return res.writeHead(416).end()}}
        const gpu=scripts.find(name=>path==='gpu/'+name+'.js')
        const file=profileTest&&path==='profile-worker.mjs'?'tests/profile-worker.mjs':gpu?'web/gpu/'+gpu+'.js':['rtc.mjs','internet_tab.mjs','internet_menu.mjs','directory.mjs','map_previews.mjs','lan.mjs','online.mjs','transport.mjs','desktop.mjs','effects.mjs','render_queue.mjs','render_worker.mjs','asset_cache.mjs','archive_pages.mjs','archive_prefetch.mjs','archive_worker.mjs','scene_capture.mjs','timing.mjs','audio.mjs','strings.mjs','codec.mjs','threads.mjs','offline.mjs','profiles.mjs','input.mjs','replay.mjs','gpu.mjs','d3d9.mjs',"files.mjs",'boot.mjs','worker.mjs'].includes(path)?'web/'+path:
          ['codec.wasm','vertex.wasm','bf2.wasm','bf2fx.wasm'].includes(path)?webRoot+'/'+path:null;
        if(!file){res.writeHead(404).end();return}
        res.setHeader('Content-Type',path.endsWith('js')?'text/javascript':path.endsWith('.wasm')?'application/wasm':'application/octet-stream')
        if(replay&&gpu==='d9wg_frame_replayer')return res.end(instrument(file))
        createReadStream(file).on('error',()=>res.writeHead(404).end()).pipe(res)
    }
})
if(interactive){
    const rooms=localRooms()
    const diagnostics=process.env.BF2_JOIN_LOG==='1'
    let attempt=0
    async function join(target,events){
        if(!diagnostics)return publicServer(target,events)
        const id=++attempt
        const log=(ms,...fields)=>console.error('[BF2 join '+id+' +'+ms+'ms]',...fields)
        try{return await publicServer(target,events,undefined,log)}
        catch(error){console.error('[BF2 join '+id+'] directory check failed');throw error}
    }
    const stopBridge=installBridge(server,prefix,(msg,events)=>
        msg.mode==='online'?(online?onlineSession(events):Promise.reject(Error('Start with --online'))):
        msg.mode==='internet'?join(msg.target,events):rooms(msg,events))
    server.once('close',stopBridge)
}
server.listen(0,'127.0.0.1')
await once(server,'listening')
const timeout=setTimeout(()=>{chrome.kill();server.close();process.exitCode=1},timeoutMs)
const temporaryProfile=mkdtempSync(tmpdir()+'/bf2-worker-')
launchTime=performance.now()
chrome=spawn(process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    [...(interactive?[]:['--headless=new']),'--no-first-run','--disable-background-networking',
    ...(cpuSampling?['--remote-debugging-pipe']:[]),
    ...(wasmFlags?['--js-flags='+wasmFlags]:[]),
    '--user-data-dir='+temporaryProfile,'http://127.0.0.1:'+server.address().port+prefix],
    {stdio:['ignore','ignore',coreRoute?'ignore':'inherit',...(cpuSampling?['pipe','pipe']:[])]})
// A controller exception must not leave the private browser running or
// keep the Python supervisor's stderr pipe open via Chrome descendants.
const stopSceneBrowser=()=>chrome.kill()
if(coreRoute)process.once('exit',stopSceneBrowser)
if(cpuSampling)sampler=workerSampler(chrome,'http://127.0.0.1:'+server.address().port+prefix+'worker.mjs')
const sampling=setInterval(sample,memory.intervalMs)
sampling.unref()
chrome.once('exit',()=>{
    process.off('exit',stopSceneBrowser)
    clearInterval(sampling);clearTimeout(timeout);server.close()
    // Only the private directory created for this child, never a user profile.
    try{rmSync(temporaryProfile,{recursive:true,force:true,maxRetries:3})}
    catch(e){console.error('Temporary profile cleanup failed',temporaryProfile,e.message)}
})
