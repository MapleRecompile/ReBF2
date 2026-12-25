import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {accountKey,savedAccounts} from '../tools/saved_accounts.mjs'
import {accountFile,keepAccounts} from '../web/profiles.mjs'

const root='c:/documents and settings/player/my documents/battlefield 2/profiles/'
const dir=mkdtempSync(tmpdir()+'/bf2-accounts-')
const server=createServer((req,res)=>savedAccounts(req,res,dir,origin)).listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
let posts=0
const request=(path,options={})=>{
    if(options.method)posts++
    return fetch(origin+'/'+path,{...options,headers:{origin}})
}
const memory=(files=[])=>({files,read:async function(){return this.files},write:async function(x){this.files=x}})
const bytes=s=>new TextEncoder().encode(s)
const local=[root+'1/video.con',bytes('local')]
try{
    for(const name of ['1/video.con','01/video.con','../x.con','2/../1/a.con','2/a.txt','x/a.con'])assert(!accountFile(name),name)
    const first=memory([local])
    await keepAccounts(first,request)
    assert.equal(posts,0)
    const video=Uint8Array.from({length:256},(_,i)=>i)
    const all=[local,[root+'global.con',bytes('user 2')],[root+'2/profile.con',bytes('account')],[root+'2/video.con',video]]
    await first.write(all);await first.write(all)
    assert.equal(posts,1)
    // A new launch starts with only LocalPlayer in a fresh browser profile.
    const second=memory([local])
    await keepAccounts(second,request)
    const files=new Map(second.files)
    assert.deepEqual(files.get(root+'2/video.con'),video)
    assert.deepEqual(files.get(root+'global.con'),bytes('user 2'))
    assert.deepEqual(files.get(local[0]),local[1])
    // Deleting the account in the game also removes it from disk.
    await second.write([local])
    const third=memory([local])
    await keepAccounts(third,request)
    assert.deepEqual(third.files,[local])
    assert.equal((await fetch(origin+'/accounts',{method:'POST',body:'{}',headers:{origin:'http://x'}})).status,403)
    assert.equal((await request('accounts',{method:'POST',body:'{"1/video.con":""}'})).status,400)
    writeFileSync(dir+'/bf2hub-accounts.json','{broken')
    assert.equal((await request('accounts')).status,204)
    assert(readdirSync(dir).some(f=>f.includes('.damaged-')))
    // The password key survives launches and is replaced when it cannot be opened.
    const key=await accountKey(dir)
    assert.equal(key.length,32)
    assert.deepEqual(await accountKey(dir),key)
    if(process.platform==='win32')assert(!readFileSync(dir+'/bf2hub-accounts.key').includes(key))
    writeFileSync(dir+'/bf2hub-accounts.key','broken')
    assert.notDeepEqual(await accountKey(dir),key)
}finally{
    server.close();server.closeAllConnections()
    rmSync(dir,{recursive:true,force:true})
}
console.log('Saved accounts and settings passed')
