import {createSocket} from 'node:dgram'
import ws from './vendor/ws/index.js'
import {decode,encode} from '../web/transport.mjs'

// One launch, one origin. No caller-supplied bind address or forwarding URL.
export function installBridge(server,prefix,open){
    const wss=new ws.WebSocketServer({noServer:true,maxPayload:65515,perMessageDeflate:false})
    server.on('upgrade',(req,socket,head)=>{
        const host='127.0.0.1:'+server.address().port
        if(req.url!==prefix+'bridge'||req.headers.host!==host||req.headers.origin!=='http://'+host||
            socket.remoteAddress!=='127.0.0.1'||wss.clients.size>=8)return socket.destroy()
        wss.handleUpgrade(req,socket,head,client=>{
            let session,started=false
            const timer=setTimeout(()=>client.terminate(),15000)
            const send=value=>{
                if(client.readyState===1&&client.bufferedAmount<524288)client.send(value)
            }
            const controller=new AbortController()
            const events={
                signal:controller.signal,
                notify:row=>send(JSON.stringify(row)),
                raw(bytes,sent,lossy){
                    if(client.readyState===1&&!(lossy&&client.bufferedAmount>=524288))client.send(bytes,()=>sent?.())
                },
                receive:(src,dst,data,ip)=>send(encode(ip,src,dst,data)),
                fail:message=>client.close(1011,String(message).slice(0,60))
            }
            client.on('error',()=>client.terminate())
            client.once('close',()=>{clearTimeout(timer);controller.abort();session?.close()})
            client.on('message',async (data,binary)=>{
                try{
                    if(binary){
                        if(session?.raw)return session.raw(new Uint8Array(data))
                        const packet=decode(data)
                        if(!session||!packet)throw Error('Invalid packet')
                        session.send(packet)
                        return
                    }
                    if(data.length>2048)throw Error('Invalid command')
                    const msg=JSON.parse(data.toString())
                    if(!started){
                        started=true
                        session=await open(msg,events)
                        clearTimeout(timer)
                        if(client.readyState!==1)return session.close()
                        events.notify({ready:true,...session.info})
                    }else if(session)session.control?.(msg)
                }catch(error){
                    events.notify({error:error.message})
                    client.close(1008)
                }
            })
        })
    })
    return ()=>{for(const client of wss.clients)client.terminate();wss.close()}
}

// Only the server-side adapter supplies this fixed pair of endpoints.
// Connected UDP sockets filter foreign sources and retain a stable source port.
export function udpPeer({ip,ports,peer},events,observe){
    const sockets=new Map()
    function release(src){
        for(const [key,row] of sockets)if(row.src===src){
            sockets.delete(key)
            observe?.('release',row.port)
            row.socket.close()
        }
    }
    return {
        info:{peer},
        send({ip:dest,src,dst,data}){
            const port=ports.get(dst)
            if(dest!==peer||!port){observe?.('filtered',dst);return}
            const key=src+':'+port
            let row=sockets.get(key)
            if(!row){
                if(sockets.size>=16){observe?.('capacity',port);return}
                const socket=createSocket('udp4')
                row={socket,src,port,queue:[]}
                sockets.set(key,row)
                socket.on('error',err=>{
                    observe?.('socket-error',port,err.code)
                    events.fail('UDP endpoint unavailable')
                })
                row.sent=(err,n)=>{
                    observe?.(err?'send-error':'sent',port,err?.code??n)
                    if(err)events.fail("UDP send failed: "+err.code)
                }
                socket.on('message',bytes=>{
                    observe?.('received',port,bytes.length)
                    events.receive(dst,src,bytes,peer)
                })
                socket.connect(port,ip,()=>{
                    if(sockets.get(key)!==row)return
                    for(const bytes of row.queue)socket.send(bytes,row.sent)
                    row.queue=null
                })
            }
            if(row.queue){if(row.queue.length<16)row.queue.push(data);else observe?.("queue-full",port)}
            else if(row.socket.getSendQueueSize()<524288)row.socket.send(data,row.sent)
            else observe?.("queue-full",port)
        },
        control({release:port}){if(Number.isInteger(port))release(port)},
        close(){for(const {src} of sockets.values())release(src)}
    }
}
