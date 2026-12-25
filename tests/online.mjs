import assert from 'node:assert/strict'
import {createServer as tcpServer} from 'node:net'
import {createServer} from 'node:http'
import {createSocket} from 'node:dgram'
import {once} from 'node:events'
import ws from '../tools/vendor/ws/index.js'
import {installBridge} from '../tools/udp_bridge.mjs'
import {onlineSession,provider} from '../tools/online_bridge.mjs'
import {connectOnline} from '../web/online.mjs'
import {offline} from '../web/offline.mjs'

// Provider rules: verified identities only, fixed login ports, public game servers.
{
    const resolve=async host=>[host.startsWith('gpcm')?'5.252.33.100':'116.203.14.166']
    const p=await provider({resolve,verify:async ip=>ip})
    assert.equal(p.hosts['gpcm.gamespy.com'],'5.252.33.100')
    assert.equal(p.hosts['bf2web.gamespy.com'],'116.203.14.166')
    assert(p.streams('5.252.33.100',29900)&&p.streams('116.203.14.166',80))
    assert(!p.streams('5.252.33.100',22)&&!p.streams('8.8.8.8',29900)&&!p.streams('127.0.0.1',29900))
    assert(p.datagrams('8.8.8.8',16567)&&!p.datagrams('192.168.1.1',16567)&&!p.datagrams('8.8.8.8',53))
    await assert.rejects(provider({resolve,verify:async()=>{throw Error('identity')}}),/identity/)
    await assert.rejects(provider({resolve:async()=>['10.0.0.1'],verify:async ip=>ip}),/lookup failed/)
}
const big=new Uint8Array(200000).map((_,i)=>i*7)
const login=tcpServer(c=>{
    c.on('error',()=>{})
    c.write('\\lc\\1\\challenge\\TEST\\id\\1\\final\\')
    c.on('data',b=>{
        if(b.toString().startsWith('big'))c.write(big)
        else if(b.toString().startsWith('bye'))c.end()
        else c.write(b)
    })
})
const game=createSocket('udp4'),http=createServer()
game.on('message',(b,r)=>game.send(b,r.port,r.address))
login.listen(0,'127.0.0.1');http.listen(0,'127.0.0.1');game.bind(0,'127.0.0.1')
await Promise.all([once(login,'listening'),once(http,'listening'),once(game,'listening')])
const port=login.address().port,origin='http://127.0.0.1:'+http.address().port
// 127.0.0.1 is the guest's own loopback, so give the test service a second local address.
const ip=0x0200007f,address='127.0.0.2'
const second=tcpServer(c=>login.emit('connection',c)).listen(port,address)
const game2=createSocket('udp4').bind(game.address().port,address)
game2.on('message',(b,r)=>game2.send(b,r.port,r.address))
await Promise.all([once(second,'listening'),once(game2,'listening')])
const hosts={'gpcm.gamespy.com':address,'master.gamespy.com':address}
const stop=installBridge(http,'/test/',(msg,events)=>onlineSession(events,async()=>({hosts,
    streams:(host,p)=>host===address&&p===port,datagrams:host=>host===address})))
const Socket=class extends ws{constructor(url){super(url,{origin})}}
const failures=[]
const online=await connectOnline(e=>failures.push(e),Socket,origin+'/test/bridge')

const guest=new Uint8Array(400000),view=new DataView(guest.buffer)
const get=p=>view.getUint32(p,true),put=(p,n)=>view.setUint32(p,n,true)
let serial=10,heap=300000,parked=null
const handles=new Map()
const dispatch=offline({online,guest,view,get,put,teb:0,next:()=>serial++,handles,
    block:(test,ms,timedOut)=>{parked={test,timedOut,end:performance.now()+ms}},
    alloc:n=>{heap+=n;return heap-n},str:p=>new TextDecoder().decode(guest.subarray(p,guest.indexOf(0,p)))})
async function call(name,...args){
    let {n,value}=dispatch(name,i=>args[i])
    assert.equal(n,args.length,name)
    const wait=parked;parked=null
    if(wait){
        for(;;){
            value=wait.test()
            if(value!==undefined)break
            if(performance.now()>wait.end){value=wait.timedOut;break}
            await new Promise(r=>setTimeout(r,2))
        }
        if(typeof value==='object'){put(52,value.lastError);value=value.value}
    }
    return value
}
const text=(p,s)=>guest.set(new TextEncoder().encode(s+'\0'),p)
const read=(p,n)=>new TextDecoder().decode(guest.subarray(p,p+n))
const err=()=>call('WSAGetLastError')
function sockaddr(p,addr,to){put(p,2);view.setUint16(p+2,to);put(p+4,addr)}
async function select(fd,write=false,ms=3000){
    put(900,1);put(904,fd);put(920,Math.floor(ms/1000));put(924,ms%1000*1000)
    return call('select',0,write?0:900,write?900:0,0,920)
}
const timeout=setTimeout(()=>{console.error('online test timed out');process.exit(1)},30000)
try{
    assert.equal(await call('WSAStartup',0x202,2000),0)
    for(const [name,ok] of [['GPCM.gamespy.com',true],['battlefield2.ms14.gamespy.com',true],
        ['example.com',false],['evil.ms14.gamespy.com',false]]){
        text(600,name)
        const h=await call('gethostbyname',600)
        assert.equal(!!h,ok,name)
        if(ok){assert.equal(get(get(get(h+12))),ip);assert.equal(read(get(h),name.length),name.toLowerCase())}
    }
    // A listed game server is looked up by its numeric address when joining.
    text(600,'85.17.145.41')
    assert.equal(get(get(get(await call('gethostbyname',600)+12))),0x29911155)
    text(600,'85.17.145.999');assert.equal(await call('gethostbyname',600),0)
    // Nonblocking login, as GameSpy Presence performs it.
    const a=await call('socket',2,1,6)
    put(700,1);assert.equal(await call('ioctlsocket',a,0x8004667e,700),0)
    put(704,32768);assert.equal(await call('setsockopt',a,65535,0x1001,704,4),0)
    sockaddr(720,ip,port)
    assert.equal(await call('connect',a,720,16),-1);assert.equal(await err(),10035)
    assert.equal(await call('send',a,800,4,0),-1);assert.equal(await err(),10057)
    for(let i=0;i<200&&!await select(a,true,0);i++)await new Promise(r=>setTimeout(r,5))
    assert.equal(await select(a,true,0),1)
    assert.equal(await select(a),1)
    assert.equal(await call('recv',a,1000,4,2),4);assert.equal(read(1000,4),'\\lc\\')
    let n=await call('recv',a,1000,500,0)
    assert.equal(read(1000,n),'\\lc\\1\\challenge\\TEST\\id\\1\\final\\')
    assert.equal(await call('recv',a,1000,500,0),-1);assert.equal(await err(),10035)
    text(800,'\\login\\');assert.equal(await call('send',a,800,7,0),7)
    assert.equal(await select(a),1)
    assert.equal(await call('recv',a,1000,500,0),7);assert.equal(read(1000,7),'\\login\\')
    // Blocking connect and a large reply, as the server list performs it.
    const b=await call('socket',2,1,6)
    assert.equal(await call('connect',b,720,16),0)
    assert.equal(await call('recv',b,1000,500,0),32)
    text(800,'big');assert.equal(await call('send',b,800,3,0),3)
    let at=0
    while(at<big.length){
        n=await call('recv',b,10000,8000,0);assert(n>0)
        assert(Buffer.from(big.subarray(at,at+n)).equals(Buffer.from(guest.subarray(10000,10000+n))),'offset '+at)
        at+=n
    }
    text(800,'bye');assert.equal(await call('send',b,800,3,0),3)
    assert.equal(await call('recv',b,1000,500,0),0)
    // Disallowed endpoints fail like a refused connection.
    const c=await call('socket',2,1,6)
    sockaddr(740,ip,port===22?23:22)
    assert.equal(await call('connect',c,740,16),-1);assert.equal(await err(),10061)
    for(const fd of [a,b,c])assert.equal(await call('closesocket',fd),0)
    // Guest loopback streams are unchanged with the link active.
    const s=await call('socket',2,1,6),t=await call('socket',2,1,6)
    sockaddr(760,0x0100007f,5000)
    assert.equal(await call('bind',s,760,16),0);assert.equal(await call('listen',s,1),0)
    assert.equal(await call('connect',t,760,16),0)
    // Game server datagrams keep their real source address.
    const u=await call('socket',2,2,17)
    sockaddr(780,ip,game.address().port);text(800,'query')
    assert.equal(await call('sendto',u,800,5,0,780,16),5)
    assert.equal(await select(u),1)
    put(840,16)
    assert.equal(await call('recvfrom',u,1000,100,0,820,840),5)
    assert.equal(get(824),ip);assert.equal(view.getUint16(822),game.address().port)
    assert.equal(await call('closesocket',u),0)
    assert.deepEqual(failures,[])
}finally{
    clearTimeout(timeout);online.close();stop()
    for(const x of [login,second,http])x.close()
    http.closeAllConnections();game.close();game2.close()
}
console.log('Online login, server list, datagrams and endpoint rules passed')
