import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {brotliDecompressSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {release,manifestPath} from '../../tools/r2/release.mjs'
import {readIndex,assetPath} from '../../tools/r2/pack.mjs'
import {resolve,dirname} from 'node:path'
const root=resolve(process.env.BF2_PACK_ROOT||'build/r2','site')
const {meta,index}=readIndex(root,root+'/client')
assert.deepEqual(meta,readIndex(dirname(root)).meta)
const {rows,version}=release(root)
assert.deepEqual(rows.filter(r=>r.group==='assets').map(r=>r.path),
    [...index.objects,meta].map(o=>o.url.slice(3)))
assert.deepEqual(rows.filter(r=>r.group==='entry').map(r=>r.path),[manifestPath])
assert.equal(rows.length,index.objects.length+13)
const license=rows.find(r=>r.group==='licenses'&&r.path==='licenses/AGPL-3.0-only.txt')
assert(license&&readFileSync(root+'/'+license.source).equals(readFileSync(new URL('../../LICENSE',import.meta.url))))
assert(rows.every(r=>!r.path.includes('bf2.assets')&&!r.path.endsWith('/pack.json')))
for(const object of index.objects){
    const data=readFileSync(assetPath(root,object.url))
    assert.equal(data.length,object.size)
    assert.equal(createHash('sha256').update(data).digest('hex'),object.hash)
}
const seen=new Set()
function walk(p){
    if(seen.has(p))return
    seen.add(p)
    assert(p.startsWith(root+'/'))
    const text=readFileSync(p,'utf8')
    for(const [,name] of text.matchAll(/['"](\.\/[^'"\s]+\.mjs)['"]/g))
        walk(resolve(dirname(p),name))
}
walk(root+'/loader.mjs')
for(const name of ['audio','gpu','render_worker','archive_worker','worker'])
    assert(seen.has(root+'/client/'+name+'.mjs'),name)
for(const name of ['bf2fx','codec','vertex','zstd']){
    const p=root+'/client/'+name+'.wasm'
    const bytes=readFileSync(p)
    assert(WebAssembly.validate(bytes))
    const br=name==='bf2fx'||name==='codec'
    const row=rows.find(r=>r.path==='client/'+version+'/'+name+'.wasm')
    assert.equal(row.group,br?'brotli':'wasm')
    assert.equal(root+'/'+row.source,p+(br?'.br':''))
    if(br)assert(bytes.equals(brotliDecompressSync(readFileSync(p+'.br'))))
}
assert(!existsSync(root+'/bf2'))
console.log(seen.size,'modules OK')

// Simulate a Brotli HTTP response. Fetch exposes decoded bytes even when
// Content-Length is smaller, so it must never be used as the progress total.
const {compileEngine}=await import(root+'/client/packed.mjs')
const events=[]
const raw=new Uint8Array([0,97,115,109,1,0,0,0])
const module=await compileEngine(new Response(raw,{headers:{'Content-Type':'application/wasm','Content-Length':'3'}}),8,e=>events.push(e))
assert(module instanceof WebAssembly.Module)
assert.equal(events[0].loaded,0)
assert.equal(events.at(-1).loaded,8)
assert.equal(events.at(-1).done,true)
assert(events.every(e=>e.total===8&&e.loaded<=e.total))
await assert.rejects(compileEngine(new Response(raw),10,()=>{}),/engine size/)
await assert.rejects(compileEngine(new Response(raw,{headers:{'Content-Type':'application/wasm'}}),10,()=>{}),/engine size/)
assert(await compileEngine(new Response(raw),8,()=>{}) instanceof WebAssembly.Module)
