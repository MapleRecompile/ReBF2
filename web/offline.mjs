import {onlineStreams} from './online.mjs'
// In-memory IPv4 datagrams and loopback streams. No access to host DNS or network devices.
// RecompCore: winsock
// Winsock 2 on 32-bit Windows. fd_set uses a count followed by SOCKET words.
function coreSocketSpan(bytes,p,n){
    return Number.isInteger(p)&&p>0&&Number.isInteger(n)&&n>=0&&p<=bytes.byteLength-n
}

function coreSocketStartup(guest,put,version,out){
    if(!coreSocketSpan(guest,out,400))return 10014
    const major=version&255,minor=(version>>>8)&255
    if(!major)return 10092
    const selected=major===1?(minor?0x101:1):major>2?0x202:2+(Math.min(minor,2)<<8)
    guest.fill(0,out,out+400)
    put(out,(0x202<<16)|selected)
    guest.set(new TextEncoder().encode('Offline loopback'),out+4)
    if(major===1)put(out+390,(65467<<16)|128)
    return 0
}

// Snapshot all input sets before writing any result. Invalid descriptors
// and malformed timeouts must leave every set untouched.
function coreSocketSelect(guest,get,put,lookup,sets,timeout){
    const span=(p,n)=>coreSocketSpan(guest,p,n)
    let ms=Infinity
    if(timeout){
        if(!span(timeout,8))return {error:10014}
        const sec=get(timeout)|0,usec=get(timeout+4)|0
        if(sec<0||usec<0||usec>=1000000)return {error:10022}
        ms=sec*1000+usec/1000
    }
    const lists=[]
    let total=0
    for(const ptr of sets){
        const sockets=[]
        lists.push(sockets)
        if(!ptr)continue
        if(!span(ptr,4))return {error:10014}
        const count=get(ptr)
        if(!span(ptr,4+count*4))return {error:10014}
        for(let i=0;i<count;i++){
            const fd=get(ptr+4+i*4),socket=lookup(fd)
            if(!socket?.udp&&!socket?.tcp)return {error:10038}
            sockets.push({fd,socket})
        }
        total+=count
    }
    if(!total)return {error:10022}
    function ready(){
        for(const list of lists)for(const {fd,socket} of list)if(lookup(fd)!==socket)return -1
        let count=0
        for(let i=0;i<sets.length;i++){
            const ptr=sets[i]
            if(!ptr)continue
            let n=0
            for(const {fd,socket} of lists[i]){
                const canRead=socket.tcp?(socket.pending?.length||socket.bytes||socket.eof):socket.queue.length
                const canWrite=!socket.writeClosed&&(!socket.tcp||
                    socket.peer&&!socket.peer.readClosed&&socket.peer.bytes<socket.capacity)
                if(i===1&&canWrite||i===0&&canRead)put(ptr+4+4*n++,fd)
            }
            put(ptr,n)
            count+=n
        }
        return count
    }
    return {ms,ready,readable:lists[0].length>0}
}

// A connected offline datagram socket is still a local queue. No host
// connection, resolver, LAN discovery or transport is used by this path.
function coreUdpPeer(socket,view,address,size,freePort){
    if(!socket?.udp)return 10038
    if((size|0)<16||!coreSocketSpan(view,address,16))return 10014
    if(view.getUint16(address,true)!==2)return 10047
    const addr=view.getUint32(address+4,true),port=view.getUint16(address+2)
    if(!addr){
        delete socket.peer
        return 0
    }
    if(addr!==0x0100007f)return 10051
    if(!port)return 10049
    const bound=socket.port||freePort()
    if(!bound)return 10048
    socket.queue=socket.queue.filter(packet=>packet.port===port&&packet.addr===addr)
    socket.port=bound
    socket.peer={addr,port}
    return 0
}

function coreUdpShutdown(socket,how){
    if(!socket?.udp)return 10038
    if(how!==0&&how!==1&&how!==2)return 10022
    if(!socket.peer)return 10057
    if(how!==1){socket.readClosed=true;socket.queue.length=0}
    if(how!==0)socket.writeClosed=true
    return 0
}

// Legacy Winsock x86 protoent and servent use 32-bit guest pointers.
// Keep a small fixed database independent of host network configuration.
function coreSocketDatabase(api,a,b,{guest,view,put,buffer,error}){
    const text=p=>{
        if(!coreSocketSpan(guest,p,1))return null
        const bytes=guest.subarray(p,p+256),end=bytes.indexOf(0)
        return end<0?null:String.fromCharCode(...bytes.subarray(0,end)).toLowerCase()
    }
    const fail=code=>{error(code);return 0}
    const protocol=api==='getprotobyname',byPort=api==='getservbyport'
    const name=byPort?'':text(a),transport=protocol||!b?'':text(b)
    if(name===null||transport===null)return fail(10014)
    const services=[['domain',53,'udp'],['domain',53,'tcp'],['http',80,'tcp'],['https',443,'tcp']]
    const port=(a&255)<<8|(a>>>8)&255
    const entry=protocol?[['tcp',6],['udp',17]].find(e=>e[0]===name):
        services.find(([n,p,t])=>(byPort?p===port:n===name)&&(!transport||transport===t))
    if(!entry)return fail(11004)
    const out=buffer(protocol?'protoent':'servent',48)
    guest.fill(0,out,out+48)
    put(out,out+20);put(out+4,out+16)
    view.setUint16(out+8,entry[1],protocol)
    guest.set(new TextEncoder().encode(entry[0]),out+20)
    if(!protocol){
        put(out+12,out+36)
        guest.set(new TextEncoder().encode(entry[2]),out+36)
    }
    return out
}

// Stream endpoints are paired in this guest only. No host sockets or LAN hooks.
function coreLoopbackStreams({guest,view,get,put,handles,next,error}){
    const loop=0x0100007f,capacity=65536
    const span=(p,n)=>coreSocketSpan(guest,p,n)
    const socket=()=>({tcp:true,addr:0,port:0,bytes:0,head:0,capacity})
    function add(sock){
        const id=next()
        handles.set(id,sock)
        return id
    }
    function bind(sock,addr,port){
        if(sock.port)return 10022
        if(addr&&addr!==loop)return 10049
        const used=new Set()
        for(const h of handles.values())if(h?.tcp)used.add(h.port)
        if(!port){
            port=49152
            while(port<=65535&&used.has(port))port++
        }
        if(port>65535||used.has(port))return 10048
        sock.addr=addr
        sock.port=port
        return 0
    }
    function close(sock){
        sock.readClosed=sock.writeClosed=true
        sock.bytes=0
        sock.data=null
        if(sock.pending){
            for(const child of sock.pending)close(child)
            sock.pending.length=0
        }
        if(sock.peer)sock.peer.eof=true
    }
    function dispatch(api,id,b,c,d){
        const h=handles.get(id)
        const fail=code=>{error(code);return -1}
        function address(target){
            if(!span(c,4)||!span(b,16)||(get(c)|0)<16)return fail(10014)
            guest.fill(0,b,b+16)
            put(b,2);view.setUint16(b+2,target.port);put(b+4,target.addr);put(c,16)
            return 0
        }
        switch(api){
        case 'bind':case 'connect':{
            if((c|0)<16||!span(b,16))return fail(10014)
            if(view.getUint16(b,true)!==2)return fail(10047)
            const addr=get(b+4),port=view.getUint16(b+2)
            if(api==='bind'){
                const code=bind(h,addr,port)
                return code?fail(code):0
            }
            if(h.peer)return fail(10056)
            if(h.pending)return fail(10022)
            if(addr!==loop)return fail(10051)
            let server
            for(const s of handles.values())if(s?.tcp&&s.pending&&s.port===port){server=s;break}
            if(!server||server.pending.length>=server.backlog)return fail(10061)
            if(!h.port){
                const code=bind(h,loop,0)
                if(code)return fail(code)
            }
            h.addr=loop
            h.peer={...socket(),addr:loop,port,peer:h,nonblocking:server.nonblocking}
            server.pending.push(h.peer)
            return 0
        }
        case 'listen':
            if(!h.port)return fail(10022)
            if(h.peer)return fail(10056)
            h.pending??=[]
            h.backlog=Math.min(128,Math.max(1,b|0))
            return 0
        case 'accept':
            if(!h.pending)return fail(10022)
            if(!h.pending.length)return fail(10035)
            if(b&&address(h.pending[0].peer)<0)return -1
            return add(h.pending.shift())
        case 'getsockname':return h.port?address(h):fail(10022)
        case 'getpeername':return h.peer?address(h.peer):fail(10057)
        case 'ioctlsocket':
            if(!span(c,4))return fail(10014)
            if(b===0x8004667e)h.nonblocking=!!get(c)
            else if(b===0x4004667f)put(c,h.bytes)
            else return fail(10022)
            return 0
        case 'shutdown':
            if(!h.peer)return fail(10057)
            if(b>2)return fail(10022)
            if(b!==1){h.readClosed=true;h.data=null;h.bytes=0}
            if(b!==0){h.writeClosed=true;h.peer.eof=true}
            return 0
        case 'send':case 'recv':{
            if(!h.peer)return fail(10057)
            const sending=api==='send',dest=sending?h.peer:h
            if(sending?h.writeClosed:h.readClosed)return fail(10058)
            if((c|0)<0||c&&!span(b,c))return fail(10014)
            if(d&&(sending||d!==2))return fail(10045)
            if(!c)return 0
            if(sending&&dest.readClosed)return fail(10054)
            const n=Math.min(c,sending?capacity-dest.bytes:dest.bytes)
            if(!n)return !sending&&h.eof?0:fail(10035)
            const start=(dest.head+(sending?dest.bytes:0))%capacity
            const first=Math.min(n,capacity-start)
            if(sending){
                dest.data??=new Uint8Array(capacity)
                dest.data.set(guest.subarray(b,b+first),start)
                dest.data.set(guest.subarray(b+first,b+n))
                dest.bytes+=n
            }else{
                guest.set(dest.data.subarray(start,start+first),b)
                guest.set(dest.data.subarray(0,n-first),b+first)
                if(!d){dest.head=(start+n)%capacity;dest.bytes-=n}
            }
            return n
        }
        case 'closesocket':close(h);handles.delete(id);return 0
        default:return fail(10045)
        }
    }
    return {open:()=>add(socket()),dispatch}
}
// End RecompCore
export function offline({lan,online,block,thread=()=>1,attachLan,trace,guest,view,get,put,str,handles,alloc,teb,next}){
    const loop=0x0100007f
    const span=(p,n)=>coreSocketSpan(guest,p,n)
    const streams=coreLoopbackStreams({guest,view,get,put,handles,next,error:code=>put(teb+52,code)})
    const net=online?onlineStreams({online,guest,view,get,put,handles,block,error:code=>put(teb+52,code)}):null
    const streamWords=new Map(Object.entries({bind:3,connect:3,listen:2,accept:3,getsockname:3,
        getpeername:3,ioctlsocket:3,send:4,recv:4,shutdown:2,closesocket:1,setsockopt:5,
        getsockopt:5,sendto:6,recvfrom:6}))
    const close=(id,sock)=>{
        if(sock.port)lan?.release?.(sock.port)
        if(sock.port)online?.release(sock.port)
        handles.delete(id)
    }
    function freePort(id){
        const used=new Set()
        for(const h of handles.values())if(h?.udp)used.add(h.port)
        for(let i=0;i<16384;i++){
            const port=49152+((id+i)%16384)
            if(!used.has(port))return port
        }
        return 0
    }
    const ipv4=name=>{
        const octets=name.split('.')
        return octets.length===4&&octets.every(p=>/^\d{1,3}$/.test(p)&&+p<=255)?
            octets.reduce((x,p,i)=>x|(+p<<(8*i)),0)>>>0:null
    }
    function deliver(port,dest,bytes,addr){
        for(const h of handles.values()){
            if(!h?.udp||h.port!==dest||!dest)continue
            if(addr!==loop&&h.addr===loop)continue
            if(h.readClosed||h.peer&&(h.peer.port!==port||h.peer.addr!==addr))continue
            if(h.queue.length<256)h.queue.push({port,bytes,addr})
            break
        }
    }
    const reachable=addr=>lan&&(lan.hasPeer?lan.hasPeer(addr):addr===lan.peer)
    function attach(next){
        if(lan)lan.receive=undefined
        lan=next
        if(lan)lan.receive=(port,dest,bytes,source=lan.peer)=>deliver(port,dest,bytes,source)
    }
    attach(lan)
    if(online)online.receive=(ip,src,dst,data)=>deliver(src,dst,data,ip)
    attachLan?.(attach)
    if(!trace)return dispatch
    // Bounded metadata only. Never record player data or packet bodies.
    let rows=0
    return (s,arg)=>{
        const result=dispatch(s,arg)
        let key=s
        if(s==='socket')key+=' '+[arg(0),arg(1),arg(2)].join('/')
        if(s==='bind'||s==='sendto'||s==='recvfrom'&&result.value>=0){
            const p=arg(s==='bind'?1:4)
            if(p&&p+8<=guest.length)key+=' '+guest.subarray(p+4,p+8).join('.')+':'+view.getUint16(p+2)
            if(s==='sendto')key+=' '+arg(2)+'B'
        }
        if(result.value===-1&&s!=='inet_addr')key+=' error '+get(teb+52)
        else if(['bind','recv','recvfrom','sendto','select'].includes(s))key+=' => '+result.value
        if(!Object.hasOwn(trace,key)){
            if(rows>=256){trace.omitted=(trace.omitted||0)+1;return result}
            trace[key]=0
            rows++
        }
        trace[key]++
        return result
    }
    function dispatch(s,arg){
        const [a,b,c,d]=[0,1,2,3].map(arg)
        let n=0,value=0,delay=null
        const stream=net&&streamWords.has(s)?handles.get(a):null
        if(stream?.tcp){
            const words=streamWords.get(s)
            if(s==='setsockopt'||s==='getsockopt')
                return {n:words,value:net.option(s==='getsockopt',stream,c,d,arg(4)),delay}
            if(s==='connect'&&!stream.peer&&!stream.pending&&(c|0)>=16&&span(b,16)&&
                view.getUint16(b,true)===2&&get(b+4)!==loop)
                return {n:words,value:net.connect(stream,get(b+4),view.getUint16(b+2)),delay}
            if(stream.remote&&['connect','send','sendto','recv','recvfrom','shutdown','closesocket'].includes(s))
                return {n:words,value:net.dispatch(s,a,b,c,d),delay}
        }
        if(streamWords.has(s)&&handles.get(a)?.tcp)
            return {n:streamWords.get(s),value:streams.dispatch(s,a,b,c,d),delay}
        switch(s){
        case '__WSAFDIsSet':{
            n=2
            if(!span(b,4)||!span(b,4+4*get(b))){put(teb+52,10014);break}
            for(let i=0;i<get(b);i++)if(get(b+4+i*4)===a){value=1;break}
            break
        }
        case 'select':{
            n=5
            const request=coreSocketSelect(guest,get,put,id=>handles.get(id),[b,c,d],arg(4))
            if(request.error){value=-1;put(teb+52,request.error);break}
            if(b)lan?.poll?.()
            const {ready,ms,readable}=request
            value=ready()
            if(value<0){put(teb+52,10038);break}
            if(!value&&ms){
                if(block&&readable){
                    block(()=>{
                        lan?.poll?.()
                        const count=ready()
                        if(count<0)return {value:-1,lastError:10038}
                        return count||undefined
                    },ms,0,!!lan||!!online)
                }else if(Number.isFinite(ms))delay=ms
            }
            break
        }
        case 'setsockopt':case 'getsockopt':{
            n=5
            const sock=handles.get(a),read=s==='getsockopt'
            if(!sock?.udp){value=-1;put(teb+52,10038);break}
            if((b&65535)!==65535||![4,32,0x1001,0x1002].includes(c)){
                value=-1;put(teb+52,10042);break
            }
            if(!span(d,4)||read&&!span(arg(4),4)||((read?get(arg(4)):arg(4))|0)<4){value=-1;put(teb+52,10014);break}
            sock.opts??={4:0,32:0,4097:8192,4098:8192}
            if(read){put(d,sock.opts[c]);put(arg(4),4)}
            else sock.opts[c]=get(d)
            break
        }
        case 'listen':case 'accept':
            n=s==='listen'?2:3
            value=-1;put(teb+52,handles.get(a)?.udp?10045:10038);break
        case 'connect':case 'shutdown':{
            n=s==='connect'?3:2
            const sock=handles.get(a)
            const code=s==='connect'?coreUdpPeer(sock,view,b,c,()=>freePort(a)):coreUdpShutdown(sock,b)
            if(code){value=-1;put(teb+52,code)}
            break
        }
        case 'getpeername':case 'getsockname':{
            n=3
            const sock=handles.get(a)
            if(!sock?.udp){value=-1;put(teb+52,10038);break}
            const endpoint=s==='getpeername'?sock.peer:sock
            if(!endpoint){value=-1;put(teb+52,10057);break}
            if(!endpoint.port){value=-1;put(teb+52,10022);break}
            if(!span(c,4)||!span(b,16)||(get(c)|0)<16){value=-1;put(teb+52,10014);break}
            guest.fill(0,b,b+16);put(b,2);view.setUint16(b+2,endpoint.port)
            put(b+4,endpoint.addr||0);put(c,16)
            break
        }
        case 'send':case 'sendto':case 'recv':case 'recvfrom':{
            n=s==='recv'||s==='send'?4:6
            const sock=handles.get(a),address=n===4?0:arg(4),size=n===4?0:arg(5)
            if(!sock?.udp){value=-1;put(teb+52,10038);break}
            if(s==='send'||s==='sendto'?sock.writeClosed:sock.readClosed){value=-1;put(teb+52,10058);break}
            if((c|0)<0||c&&!span(b,c)){value=-1;put(teb+52,10014);break}
            if(s==='send'){
                if(!sock.peer){value=-1;put(teb+52,10057);break}
                if(c>65507){value=-1;put(teb+52,10040);break}
                deliver(sock.port,sock.peer.port,guest.slice(b,b+c),loop)
                value=c
            }else if(s==='sendto'){
                if((size|0)<16||!span(address,16)){value=-1;put(teb+52,10014);break}
                if(view.getUint16(address,true)!==2){value=-1;put(teb+52,10047);break}
                const addr=get(address+4)
                const local=addr===loop||lan&&addr===lan.addr
                const outside=online&&!local&&!(lan&&(reachable(addr)||[0xffffffff,0xff00560a].includes(addr)))
                if(!local&&!outside&&(!lan||!reachable(addr)&&(lan.internet||![0xffffffff,0xff00560a].includes(addr)))){
                    value=-1;put(teb+52,10051);break
                }
                if(c>65507){value=-1;put(teb+52,10040);break}
                const port=view.getUint16(address+2)
                sock.port||=freePort(a)
                if(!sock.port){value=-1;put(teb+52,10048);break}
                const bytes=guest.slice(b,b+c)
                if(local)deliver(sock.port,port,bytes,addr)
                else if(outside?online.udp(sock.port,port,bytes,addr)===false:lan.send(sock.port,port,bytes,addr)===false){put(teb+52,10035);value=-1;break}
                value=c
            }else{
                if(address&&(!span(address,16)||!span(size,4)||(get(size)|0)<16)){
                    value=-1;put(teb+52,10014);break
                }
                if(!sock.queue.length)lan?.poll?.()
                if(!sock.queue.length){put(teb+52,10035);value=-1;break}
                const packet=d&2?sock.queue[0]:sock.queue.shift()
                if(address){
                    guest.fill(0,address,address+16);put(address,2);view.setUint16(address+2,packet.port)
                    put(address+4,packet.addr);put(size,16)
                }
                guest.set(packet.bytes.subarray(0,c),b)
                value=packet.bytes.length
                if(c<value){put(teb+52,10040);value=-1}
            }
            break
        }
        case 'socket':
            n=3
            if(!handles.get('ws.startups')){put(teb+52,10093);value=-1;break}
            if(a===2&&b===1&&(!c||c===6)){value=streams.open();break}
            if(a!==2||b!==2||c&&c!==17){put(teb+52,10043);value=-1;break}
            value=next();handles.set(value,{udp:true,queue:[],port:0});break
        case 'closesocket':
            n=1
            if(handles.get(a)?.udp)close(a,handles.get(a))
            else{put(teb+52,10038);value=-1}
            break
        case 'bind':{
            n=3
            const sock=handles.get(a)
            if(!sock?.udp){value=-1;put(teb+52,10038);break}
            if(sock.port){value=-1;put(teb+52,10022);break}
            if((c|0)<16||!span(b,16)){value=-1;put(teb+52,10014);break}
            if(view.getUint16(b,true)!==2){value=-1;put(teb+52,10047);break}
            const addr=get(b+4),port=view.getUint16(b+2)||freePort(a)
            if(addr&&addr!==loop&&addr!==lan?.addr){value=-1;put(teb+52,10049);break}
            if(!port||[...handles.values()].some(h=>h?.udp&&h.port===port)){value=-1;put(teb+52,10048);break}
            sock.port=port;sock.addr=addr
            if(addr!==loop)lan?.bound?.(port)
            break
        }
        case 'ioctlsocket':
            n=3
            if(!handles.get(a)?.udp){value=-1;put(teb+52,10038)}
            else if(!span(c,4)){value=-1;put(teb+52,10014)}
            else if(b===0x8004667e)handles.get(a).nonblocking=!!get(c)
            else if(b===0x4004667f)put(c,handles.get(a).queue[0]?.bytes.length||0)
            else{value=-1;put(teb+52,10022)}
            break
        case 'getprotobyname':case 'getservbyname':case 'getservbyport':
            n=s==='getprotobyname'?1:2
            value=coreSocketDatabase(s,a,b,{guest,view,put,error:code=>put(teb+52,code),
                buffer:(type,size)=>{
                    const key='ws.'+type+'.'+thread()
                    if(!handles.has(key))handles.set(key,alloc(size))
                    return handles.get(key)
                }})
            break
        case 'gethostbyaddr':case 'gethostbyname':{
            const reverse=s==='gethostbyaddr'
            n=reverse?3:1
            if(reverse){
                if(c!==2){put(teb+52,10047);break}
                if(b!==4||!span(a,4)){put(teb+52,10014);break}
                if(get(a)!==loop){put(teb+52,11001);break}
            }else if(a&&(!span(a,1)||!guest.subarray(a,a+65536).includes(0))){put(teb+52,10014);break}
            const name=reverse?'localhost':a?str(a).toLowerCase():''
            const address=ipv4(name)
            // Winsock parses dotted addresses without DNS. Joining a listed server relies on it.
            const service=reverse||!online?undefined:online.lookup(name)??address??undefined
            if(service===undefined&&!['','localhost','offline','127.0.0.1'].includes(name)&&!(lan&&(address===lan.addr||reachable(address)))){put(teb+52,11001);break}
            const k='ws.hostent.'+thread()
            const size=online?288:48
            if(!handles.has(k))handles.set(k,alloc(size))
            value=handles.get(k)
            guest.fill(0,value,value+size)
            put(value,value+32);put(value+4,value+16);put(value+8,0x40002)
            put(value+12,value+20);put(value+20,value+28);put(value+28,service??address??(lan&&name==='offline'?lan.addr:loop))
            guest.set(new TextEncoder().encode(name||'offline'),value+32)
            break
        }
        case 'htons':case 'ntohs':n=1;value=((a&255)<<8)|((a>>>8)&255);break
        case 'htonl':case 'ntohl':
            n=1;value=(a<<24)|((a&65280)<<8)|((a>>>8)&65280)|(a>>>24);break
        case 'inet_addr':{
            n=1
            if(!span(a,1)||!guest.subarray(a,a+65536).includes(0)){put(teb+52,10014);value=-1;break}
            value=ipv4(str(a))??-1
            break
        }
        case 'inet_ntoa':{
            const k='ws.inet_ntoa.'+thread()
            if(!handles.has(k))handles.set(k,alloc(16))
            value=handles.get(k);n=1
            guest.set(new TextEncoder().encode([0,8,16,24].map(i=>(a>>>i)&255).join('.')+'\0'),value)
            break
        }
        case 'WSAStartup':
            n=2
            value=coreSocketStartup(guest,put,a,b)
            if(!value)handles.set('ws.startups',(handles.get('ws.startups')??0)+1)
            break
        case 'WSACleanup':{
            const refs=handles.get('ws.startups')
            if(!refs){value=-1;put(teb+52,10093);break}
            if(refs>1)handles.set('ws.startups',refs-1)
            else{
                handles.delete('ws.startups')
                for(const [id,h] of handles){
                    if(h?.udp)close(id,h)
                    else if(h?.remote)net.dispatch('closesocket',id)
                    else if(h?.tcp)streams.dispatch('closesocket',id)
                }
            }
            break
        }
        case 'WSAGetLastError':value=get(teb+52);break
        case 'WSASetLastError':put(teb+52,a);n=1;break
        case 'gethostname':
            n=2
            if((b|0)<8||!span(a,8)){put(teb+52,10014);value=-1}
            else guest.set(new TextEncoder().encode('offline\0'),a)
            break
        default:throw Error('unimplemented WS2_32.dll!'+s)
        }
        return {n,value,delay}
    }
}
