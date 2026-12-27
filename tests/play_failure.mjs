import assert from 'node:assert/strict'
import {playFailure,playDiagnostics} from '../tools/play_failure.mjs'

const game={name:'BF2.exe',last:'0x123',heapBytes:660*1048576,tail:['private']}
const run=fields=>({records:[{...game,...fields}]})
for(const check of [playFailure,Function('return ('+playFailure.toString()+')')()]){
    assert.equal(check(run({reason:'exit',exitCode:0})),'')
    assert.equal(check(run({reason:'returned',regs:['0x0']})),'')
    assert.match(check(run({reason:'exit',exitCode:1})),/exit 1/)
    assert.match(check(run({reason:'returned',regs:['0x1']})),/returned 0x1/)
    assert.equal(check(run({reason:'heap exhausted 64'})),'heap exhausted 64\nBF2.exe at 0x123\nHeap 660 MiB')
    for(const missingBlock of ['BF2.exe+0x456 (0x400456)','null','outside translated modules']){
        const result=run({reason:'guest fault 6',missingBlock,regs:['private'],callers:[[0,'private']]})
        assert.equal(check(result),'guest fault 6\nLast block: BF2.exe at 0x123\nUnresolved target: '+missingBlock+'\nHeap 660 MiB')
    }
    assert.equal(check({error:'worker stopped'}),'worker stopped')
    assert.equal(check({gpu:{errors:['device lost']}}),'device lost')
    assert.match(check(run({reason:'unreachable',lastBlock:'d3dx9_25.dll+0x1108ad'})),
        /Last block: d3dx9_25\.dll\+0x1108ad \(0x123\)/)
}
for(const report of [playDiagnostics,Function('return ('+playDiagnostics.toString()+')')()]){
    assert.equal(report({error:'worker stopped'}),undefined)
    const wasmStack=['wasm-function[20]:0x1f71b']
    const imports=[['0x100','0x110','kernel32.dll!CreateFileA']]
    const fields={steps:120000000001,thread:2,threadCount:4,wasmStack,lastBlock:'d3dx9_25.dll+0x1108ad'}
    const summary=report(run({...fields,regs:['private'],tail:[[...imports[0],'private']]}))
    assert.deepEqual(summary,{name:game.name,pc:game.last,...fields,imports})
}
