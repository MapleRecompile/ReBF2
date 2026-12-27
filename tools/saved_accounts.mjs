import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {randomBytes,randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {unpackAccounts} from '../web/profiles.mjs'

// One file for all BF2Hub accounts. A damaged file is set aside, so it cannot
// keep the game from starting or be silently overwritten.
export async function savedAccounts(req,res,dir,origin){
    const file=dir+'/bf2hub-accounts.json'
    res.setHeader('Cache-Control','no-store')
    try{
        if(req.method==='GET'){
            if(!existsSync(file))return res.writeHead(204).end()
            const text=readFileSync(file,'utf8')
            try{unpackAccounts(text)}catch{
                renameSync(file,file+'.damaged-'+Date.now())
                console.error('Saved BF2Hub accounts were unreadable and have been set aside')
                return res.writeHead(204).end()
            }
            return res.end(text)
        }
        if(req.method!=='POST'||req.headers.origin!==origin)return res.writeHead(403).end()
        const size=Number(req.headers['content-length'])
        if(!Number.isSafeInteger(size)||size<2||size>4194304)return res.writeHead(413).end()
        const chunks=[]
        for await(const part of req)chunks.push(part)
        const data=Buffer.concat(chunks)
        try{unpackAccounts(data.toString())}catch{return res.writeHead(400).end()}
        mkdirSync(dir,{recursive:true})
        const tmp=file+'.'+randomUUID()
        writeFileSync(tmp,data,{flag:'wx',mode:0o600})
        renameSync(tmp,file)
        return res.writeHead(204).end()
    }catch(err){
        console.error('Saved BF2Hub accounts',err.message)
        return res.writeHead(500).end()
    }
}

// Windows ties the key to the signed-in user, as DPAPI did for BF2 itself.
// Pass it over stdin, never on a command line that other processes can read.
function windowsProtect(verb,data){
    const script="$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;"+
        "$d=[Convert]::FromBase64String([Console]::In.ReadToEnd());"+
        "[Console]::Out.Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::"+verb+"($d,$null,'CurrentUser')))"
    return new Promise((resolve,reject)=>{
        const child=execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],
            {timeout:15000,windowsHide:true},(err,out)=>err?reject(Error('Windows data protection failed')):resolve(Buffer.from(out,'base64')))
        child.stdin.on('error',()=>{})
        child.stdin.end(data.toString('base64'))
    })
}
export async function accountKey(dir,protect=process.platform==='win32'?windowsProtect:async (_,data)=>data){
    const file=dir+'/bf2hub-accounts.key'
    if(existsSync(file)){
        try{
            const key=await protect('Unprotect',readFileSync(file))
            if(key.length===32)return key
        }catch{}
        // Copied from another user or PC. Saved passwords need to be typed again.
        console.error('The saved password key could not be opened. A new one was created')
    }
    const key=randomBytes(32)
    const data=await protect('Protect',key)
    mkdirSync(dir,{recursive:true})
    const tmp=file+'.'+randomUUID()
    writeFileSync(tmp,data,{flag:'wx',mode:0o600})
    renameSync(tmp,file)
    return key
}
