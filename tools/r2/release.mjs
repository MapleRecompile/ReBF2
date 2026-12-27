// Derive the complete R2 allowlist from the validated export, never from a directory walk.
import {createHash} from 'node:crypto'
import {readFileSync,statSync,writeFileSync,copyFileSync,constants,mkdirSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readIndex} from './pack.mjs'

export const base='https://resource2.19930724.xyz/game/battlefield2/'
export const origin='https://retrogaming.dpdns.org'
export const manifestPath='client/pack-v2.json'
const sha=data=>createHash('sha256').update(data).digest('hex')
export function release(root){
    const {meta,index}=readIndex(root,root+'/client')
    const build=readFileSync(root+'/client/build.mjs','utf8')
    const clientVersion=sha(build).slice(0,16)
    const version=build.match(/^export const wasmVersion='([a-f0-9]{16})'$/m)?.[1]??clientVersion
    const rows=[]
    function add(group,path,source=path){
        if(!/^[a-zA-Z0-9_./-]+$/.test(path)||path.split('/').some(s=>!s||s==='.'||s==='..')||
           rows.some(r=>r.path===path))throw Error('invalid release path '+path)
        const size=statSync(root+'/'+source).size
        if(!size)throw Error('empty '+source)
        rows.push({group,path,source,size})
    }
    for(const {url} of [...index.objects,meta])add('assets',url.slice(3))
    for(const name of ['bf2fx','codec','vertex','zstd']){
        const br=['bf2fx','codec'].includes(name)
        add(br?'brotli':'wasm','client/'+version+'/'+name+'.wasm','client/'+name+'.wasm'+(br?'.br':''))
    }
    for(const name of ['AGPL-3.0-only','recomp-kit-NOTICE','recomp-kit','v86-source','v86','zlib'])
        add('licenses','licenses/'+name+'.txt')
    add('licenses','client/ZSTD-LICENSE')
    add('entry',manifestPath)
    return {rows,version,clientVersion,meta,index}
}

async function probe(path,status,range){
    const response=await fetch(new URL(path,base),{redirect:'error',signal:AbortSignal.timeout(60000),
        headers:{Origin:origin,...(range?{Range:range}:{})}})
    const h=response.headers
    console.log(path,response.status,h.get('cf-cache-status'))
    if(response.status!==status||![origin,'*'].includes(h.get('access-control-allow-origin'))){
        await response.body?.cancel()
        throw Error('HTTP or CORS failure for '+path)
    }
    return response
}
async function check(root,{rows,meta,index},entry){
    const bytes=async(path,response,start=0,end)=>{
        const actual=Buffer.from(await response.arrayBuffer())
        if(!actual.equals(readFileSync(root+'/'+path).subarray(start,end)))throw Error('public bytes '+path)
    }
    if(entry){
        const r=await probe(manifestPath,200)
        if(!/no-cache|no-store|max-age=0\b/i.test(r.headers.get('cache-control')))throw Error('entry cache')
        return bytes(manifestPath,r)
    }
    for(const obj of [meta,index.objects[0],index.objects.at(-1),index.objects[0]]){
        const path=obj.url.slice(3),start=1,end=Math.min(4097,obj.size)
        const r=await probe(path,206,'bytes='+start+'-'+(end-1)),h=r.headers
        if(h.get('content-range')!=='bytes '+start+'-'+(end-1)+'/'+obj.size||
           !/(?:^|,\s*)(content-range|\*)\s*(,|$)/i.test(h.get('access-control-expose-headers')||'')||
           h.has('content-encoding')||!h.get('cache-control')?.includes('immutable'))throw Error('Range headers '+path)
        await bytes(path,r,start,end)
    }
    for(const {group,path,source} of rows.filter(r=>['wasm','brotli'].includes(r.group))){
        const r=await probe(path,200)
        if(r.headers.get('content-type')!=='application/wasm'||(group==='brotli'&&r.headers.get('content-encoding')!=='br'))
            throw Error('WASM headers '+path)
        await bytes(source.replace(/\.br$/,''),r)
    }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
    const root=resolve(process.env.BF2_PACK_ROOT||'build/r2','site')
    const plan=release(root),[action,dir]=process.argv.slice(2)
    if(action==='stage'){
        for(const {group,path,source} of plan.rows){
            const dest=dir+'/files/'+path
            mkdirSync(dirname(dest),{recursive:true})
            copyFileSync(root+'/'+source,dest,constants.COPYFILE_FICLONE)
            writeFileSync(dir+'/'+group,path+'\n',{flag:'a'})
        }
    }else if(action==='verify'||action==='entry')await check(root,plan,action==='entry')
    else if(action==='list')console.log(JSON.stringify(plan.rows,null,2))
    else throw Error('unknown release command')
}
