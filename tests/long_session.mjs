// Issue #2. Exercise the two real D3DX loops in the packaged Wasm without
// waiting for 120 billion dispatched blocks or requiring game assets.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {executionLimit} from '../web/boot.mjs'

const module=await WebAssembly.compile(readFileSync(process.argv[2]??'build/web/bf2fx.wasm'))
const env=Object.fromEntries(WebAssembly.Module.imports(module).map(({name})=>
    [name,()=>assert.fail('unexpected import '+name)]))
const w=new WebAssembly.Instance(module,{env}).exports
const memory=w.memory.buffer
const cpu=new Uint32Array(memory,w.regs(),w.cpu_bytes()/4)
const data=new Uint32Array(memory,w.guest(),0x6000/4)
const src=0x3100,dst=0x4000,bp=0x5000
const transpose=0x85108ad,copy=0x851377a
function prepare(pc){
    cpu[8]=pc
    cpu[5]=bp
    cpu[cpu.length-1]=4095 // X86.backedge_count, poll on the first taken branch
    data.fill(0,dst/4,dst/4+16)
    for(let i=0;i<4;i++)data[src/4+i]=0x3f800000+i
    if(pc===transpose){
        cpu[0]=0
        cpu[1]=dst
        cpu[2]=0x3000
        data[0x3000/4]=src
        cpu[6]=cpu[7]=4
    }else{
        cpu[2]=dst
        cpu[7]=src
        data[(bp+0x14)/4]=4
    }
}

// Locate the driver's aligned uint64_t steps by observing two increments
// outside the guest arena. No fixed linker address or test-only Wasm export.
function stepCounter(){
    w.enter(copy,0xeffff00)
    prepare(copy)
    assert.equal(w.run(1,1),0)
    assert.equal(w.count(),2)
    const candidates=[]
    for(const region of [new Uint32Array(memory,0,w.guest()/4),
        new Uint32Array(memory,w.guest()+w.capacity())]){
        for(let i=region.indexOf(2);i>=0;i=region.indexOf(2,i+1)){
            const offset=region.byteOffset+i*4
            if(offset%8===0&&region[i+1]===0)candidates.push(new BigUint64Array(memory,offset,1))
        }
    }
    prepare(copy)
    assert.equal(w.run(1,1),0)
    assert.equal(w.count(),4)
    const matches=candidates.filter(row=>row[0]===4n)
    assert.equal(matches.length,1,'expected a unique Wasm step counter')
    return matches[0]
}
const count=stepCounter()
const live={interactive:true,d3dx:true,longRun:true}
assert.equal(executionLimit('BF2.exe',live),Infinity)
assert.equal(executionLimit('BF2.exe',{...live,interactive:false}),120000000000)
for(const pc of [transpose,copy]){
    for(const start of [119999999998,119999999999,240000000000]){
        w.enter(pc,0xeffff00)
        prepare(pc)
        count[0]=BigInt(start)
        assert.equal(w.count(),start)
        assert.equal(w.run_quantum(1,1,start+1),0)
        assert.equal(w.last(),pc)
        assert.equal(cpu[8],pc===transpose?0x85108bc:0x8513789)
        assert.equal(w.count(),start+2)
        for(let i=0;i<4;i++)assert.equal(data[dst/4+i*(pc===transpose?4:1)],data[src/4+i])
    }
}
// More polls than the per-slice watchdog allows, spread over short slices.
// Keep one session throughout so enter() cannot hide a missing slice reset.
w.enter(copy,0xeffff00)
const slices=(1<<20)+1
for(let i=0;i<slices;i++){
    prepare(copy)
    assert.equal(w.run(1,1),0)
}
assert.equal(w.count(),2*slices)
console.log('Both D3DX loops crossed the old lifetime limit and the slice watchdog reset correctly')
