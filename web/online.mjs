// Opt-in account service link. Node resolves and verifies the provider. The guest
// keeps its original gamespy.com names, and this side only sees fixed IPv4 results.
export const names=[
    'gpcm.gamespy.com','gpsp.gamespy.com','gamestats.gamespy.com','bf2web.gamespy.com',
    'battlefield2.available.gamespy.com','battlefield2.master.gamespy.com','master.gamespy.com'
]
// Tags for binary bridge messages.
export const tags={udp:0,data:1,end:2}
const limit=524288

export function udpMessage(ip,src,dst,data){
    const buf=new Uint8Array(9+data.length),v=new DataView(buf.buffer)
    v.setUint8(0,tags.udp);v.setUint32(1,ip,true);v.setUint16(5,src);v.setUint16(7,dst)
    buf.set(data,9)
    return buf
}
export function streamMessage(tag,id,data=new Uint8Array()){
    const buf=new Uint8Array(5+data.length)
    buf[0]=tag;new DataView(buf.buffer).setUint32(1,id);buf.set(data,5)
    return buf
}
export function parse(buf){
    if(!(buf instanceof Uint8Array)||buf.length<5)return
    const v=new DataView(buf.buffer,buf.byteOffset,buf.byteLength),tag=buf[0]
    if(tag===tags.udp){
        if(buf.length<9)return
        const src=v.getUint16(5),dst=v.getUint16(7)
        return src&&dst?{tag,ip:v.getUint32(1,true),src,dst,data:buf.subarray(9)}:undefined
    }
    if(tag===tags.data||tag===tags.end)return {tag,id:v.getUint32(1),data:buf.subarray(5)}
}

export function connectOnline(onEvent=()=>{},Socket=WebSocket,url=new URL('bridge',import.meta.url)){
    return new Promise((resolve,reject)=>{
        const socket=new Socket(url),streams=new Map(),hosts=new Map()
        socket.binaryType='arraybuffer'
        let ready=false,closed=false,serial=0
        const timer=setTimeout(()=>fail('BF2Hub connection timed out'),14000)
        function fail(message){
            if(closed)return
            online.close()
            for(const s of streams.values())s.end(true)
            streams.clear()
            if(ready)onEvent({error:message})
            else reject(Error(message))
        }
        const write=bytes=>{
            if(socket.readyState!==1||socket.bufferedAmount>limit)return false
            socket.send(bytes)
            return true
        }
        const control=row=>{if(socket.readyState===1)socket.send(JSON.stringify(row))}
        const online={
            // Server-list hosts are numbered by a hash of the game name.
            lookup:name=>hosts.get(name)??(/^battlefield2\.ms\d{1,2}\.gamespy\.com$/.test(name)?hosts.get('master.gamespy.com'):undefined),
            service:ip=>[...hosts.values()].includes(ip),
            udp:(src,dst,data,ip)=>data.length<=65000&&write(udpMessage(ip,src,dst,data)),
            release:port=>control({release:port}),
            open(ip,port,events){
                const id=++serial
                streams.set(id,events)
                control({open:id,ip,port})
                return id
            },
            write:(id,data)=>write(streamMessage(tags.data,id,data)),
            finish(id){if(socket.readyState===1)socket.send(streamMessage(tags.end,id))},
            drop(id){if(streams.delete(id))control({drop:id})},
            close(){closed=true;clearTimeout(timer);socket.close()}
        }
        socket.onopen=()=>control({mode:'online'})
        socket.onerror=()=>fail('Local bridge unavailable')
        socket.onclose=e=>fail(e.reason||'BF2Hub connection closed')
        socket.onmessage=({data})=>{
            if(typeof data==='string'){
                const msg=JSON.parse(data)
                if(msg.error)return fail(msg.error)
                if(msg.opened)return streams.get(msg.opened)?.opened()
                if(msg.failed){
                    const s=streams.get(msg.failed)
                    streams.delete(msg.failed)
                    return s?.end(true)
                }
                if(!msg.ready)return
                clearTimeout(timer)
                for(const [name,ip] of Object.entries(msg.hosts))hosts.set(name,ip)
                ready=true
                return resolve(online)
            }
            const row=parse(new Uint8Array(data))
            if(!row)return
            if(row.tag===tags.udp)online.receive?.(row.ip,row.src,row.dst,row.data)
            else if(row.tag===tags.data)streams.get(row.id)?.data(row.data)
            else streams.get(row.id)?.end(false)
        }
    })
}

// Winsock calls on a TCP handle after it connected through the bridge.
// Its fields follow the loopback streams, so select needs no special case.
export function onlineStreams({online,guest,view,get,put,handles,error,block}){
    const span=(p,n)=>p>0&&n>=0&&p<=guest.length-n
    const fail=code=>{error(code);return -1}
    // Run now, or park only this guest thread until the socket makes progress.
    function wait(sock,attempt){
        const now=attempt()
        if(now!==undefined)return typeof now==='object'?fail(now.lastError):now
        if(sock.nonblocking||!block)return fail(10035)
        block(attempt,30000,{value:-1,lastError:10060},true)
        return 0
    }
    function connect(sock,ip,port){
        if(sock.remote)return fail(sock.remote.open?10056:10037)
        const remote=sock.remote={open:false,chunks:[]}
        // An unopened peer keeps select from reporting the socket writable.
        sock.peer={addr:ip,port,bytes:0,readClosed:true}
        sock.port||=49152+Math.floor(Math.random()*16384)
        remote.id=online.open(ip,port,{
            opened(){remote.open=true;sock.peer.readClosed=false},
            data(bytes){
                if(sock.readClosed)return
                remote.chunks.push(bytes);sock.bytes+=bytes.length
            },
            end(failed){
                if(failed){remote.error=remote.open?10054:10061;sock.peer.readClosed=true}
                sock.eof=true
            }
        })
        return wait(sock,()=>remote.open?0:remote.error?{value:-1,lastError:remote.error}:undefined)
    }
    function receive(sock,b,c,peek){
        const {chunks}=sock.remote
        let n=0
        for(let i=0;n<c&&i<chunks.length;i++){
            const part=chunks[i].subarray(0,c-n)
            guest.set(part,b+n);n+=part.length
        }
        if(peek)return n
        sock.bytes-=n
        for(let left=n;left;){
            if(chunks[0].length<=left)left-=chunks.shift().length
            else{chunks[0]=chunks[0].subarray(left);left=0}
        }
        return n
    }
    function dispatch(api,id,b,c,d,e){
        const sock=handles.get(id),{remote}=sock
        switch(api){
        case 'connect':return fail(remote.open?10056:remote.error||10037)
        case 'send':case 'sendto':
            if(sock.writeClosed)return fail(10058)
            if(!remote.open||remote.error)return fail(remote.error||10057)
            if((c|0)<0||c&&!span(b,c))return fail(10014)
            if(d)return fail(10045)
            for(let at=0;at<c;){
                const part=guest.slice(b+at,b+Math.min(c,at+16384))
                if(!online.write(remote.id,part))return at||fail(10035)
                at+=part.length
            }
            return c
        case 'recv':case 'recvfrom':
            if(sock.readClosed)return fail(10058)
            if((c|0)<0||c&&!span(b,c))return fail(10014)
            if(d&&d!==2)return fail(10045)
            if(!c)return 0
            return wait(sock,()=>{
                if(sock.bytes)return receive(sock,b,c,d===2)
                if(remote.error)return {value:-1,lastError:remote.error}
                if(sock.eof)return 0
            })
        case 'shutdown':
            if(!remote.open)return fail(10057)
            if(b>2)return fail(10022)
            if(b!==1){sock.readClosed=true;remote.chunks.length=0;sock.bytes=0}
            if(b!==0&&!sock.writeClosed){sock.writeClosed=true;online.finish(remote.id)}
            return 0
        case 'closesocket':
            online.drop(remote.id)
            handles.delete(id)
            return 0
        }
    }
    return {
        connect,dispatch,
        // GameSpy tunes buffers before connecting and reads SO_ERROR after it.
        option(read,sock,name,data,size){
            if(!span(data,4)||read&&!span(size,4)||((read?get(size):size)|0)<4)return fail(10014)
            sock.opts??={4097:65536,4098:65536}
            if(read){put(data,name===0x1007?sock.remote?.error||0:sock.opts[name]||0);put(size,4)}
            else sock.opts[name]=get(data)
            return 0
        }
    }
}
