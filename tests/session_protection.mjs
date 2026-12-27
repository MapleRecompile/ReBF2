import assert from 'node:assert/strict'
import {sessionProtection} from '../web/boot.mjs'

const guest=new Uint8Array(4096),view=new DataView(guest.buffer)
const get=p=>view.getUint32(p,true),put=(p,v)=>view.setUint32(p,v,true)
let top=1024
const allocated=new Set()
const vm={guest,get,put,teb:0,alloc(n){const p=top;top+=n;allocated.add(p);return p},
    release(p){assert.ok(allocated.delete(p))}}
const session=sessionProtection(vm)
const protect=(flags=0,desc=200)=>session.invoke('CryptProtectData',[80,desc,96,0,0,flags,112])
const unprotect=(s=session)=>s.invoke('CryptUnprotectData',[112,128,96,0,0,0,144])
const sample=Uint8Array.of(0,1,2,3,255,0)
guest.set(sample,256);put(80,sample.length);put(84,256)
put(96,1);put(100,270);guest[270]=42
guest.set([65,0,66,0,0,0],200)
assert.equal(await protect(),1)
const first=get(116)
assert.equal(await unprotect(),1)
assert.deepEqual(guest.slice(get(148),get(148)+get(144)),sample)
assert.deepEqual([...guest.slice(get(128),get(128)+6)],[65,0,66,0,0,0])
for(const p of [get(148),get(128)]){
    assert.equal(session.free(p),0)
    assert.equal(session.free(p),p)
    assert.ok(guest.slice(p,p+6).every(x=>!x))
}
assert.equal(await unprotect(sessionProtection(vm)),0)
assert.equal(get(52),13)
guest[270]++
assert.equal(await unprotect(),0)
guest[270]--
guest[first+15]^=1
assert.equal(await unprotect(),0)
assert.deepEqual([get(128),get(144),get(148)],[0,0,0])
assert.equal(session.free(first),0)
assert.equal(await protect(1,0),1)
assert.equal(session.free(get(116)),0)
assert.equal(await protect(8),0)
assert.equal(get(52),50)
put(84,4095)
assert.equal(await protect(),0)
assert.equal(get(52),87)
assert.equal(allocated.size,0)
// A key supplied by the launcher opens records from an earlier launch.
const secret=new Uint8Array(32).fill(7)
put(84,256)
assert.equal(await sessionProtection({...vm,secret}).invoke('CryptProtectData',[80,200,96,0,0,0,112]),1)
assert.equal(await unprotect(sessionProtection({...vm,secret})),1)
assert.deepEqual(guest.slice(get(148),get(148)+get(144)),sample)
assert.equal(await unprotect(sessionProtection({...vm,secret:new Uint8Array(32)})),0)
assert.equal(await unprotect(sessionProtection(vm)),0)
