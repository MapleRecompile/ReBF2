// This function also runs in the launcher page. Keep diagnostics on screen
// without displaying the entire execution trace or the player's profile.
export function playFailure(result){
    const last=result.records?.at(-1)
    const reason=last?.reason
    const normal=last?.name==='BF2.exe'&&
        (reason==='exit'&&last.exitCode===0||reason==='returned'&&Number(last.regs?.[0])===0)
    const problem=result.error||result.gpu?.errors?.[0]||(!normal&&last&&
        (reason==='exit'?'exit '+last.exitCode:reason==='returned'?'returned '+last.regs?.[0]:reason))
    if(!problem)return ''
    const details=[String(problem).slice(0,600)]
    if(last){
        if(reason==='guest fault 6'&&last.missingBlock){
            details.push('Last block: '+last.name+' at '+last.last)
            details.push('Unresolved target: '+last.missingBlock)
        }else if(last.lastBlock)details.push('Last block: '+last.lastBlock+' ('+last.last+')')
        else details.push(last.name+' at '+last.last)
        if(Number.isFinite(last.heapBytes))details.push('Heap '+Math.round(last.heapBytes/1048576)+' MiB')
    }
    return details.join('\n')
}

// Only send the small diagnostic subset to the local terminal. Import trace
// rows can carry extra arguments (including file paths) after the symbol.
export function playDiagnostics(result){
    const last=result.records?.at(-1)
    if(!last)return
    const {name,last:pc,lastBlock,steps,thread,threadCount,wasmStack}=last
    const imports=last.tail?.slice(-12).map(([from,ret,key])=>[from,ret,key])
    return {name,pc,lastBlock,steps,thread,threadCount,wasmStack,imports}
}
