import {promises as dns} from 'node:dns'
import {createSocket} from 'node:dgram'
import {connect as tcp} from 'node:net'
import {connect as tls} from 'node:tls'
import {names,parse,streamMessage,tags,udpMessage} from '../web/online.mjs'
import {publicIPv4} from '../web/directory.mjs'

// bf2.org publishes the current login address, but is not run by BF2Hub. Accept
// an address only if it proves ownership with a bf2hub.com certificate.
const login='gpcm.bf2hub.p.bf2.org',web='bf2web.bf2hub.com'
const loginPorts=new Set([80,28910,29900,29901,29920])
const word=ip=>ip.split('.').reduce((n,b,i)=>n+(Number(b)<<(8*i)),0)>>>0
const dotted=n=>[0,8,16,24].map(i=>(n>>>i)&255).join('.')

export function certified(ip,port=443){
    return new Promise((resolve,reject)=>{
        const socket=tls({host:ip,port,servername:'www.bf2hub.com',timeout:6000})
        const fail=()=>{socket.destroy();reject(Error('BF2Hub server identity could not be verified'))}
        socket.once('error',fail)
        socket.once('timeout',fail)
        socket.once('secureConnect',()=>{socket.destroy();resolve(ip)})
    })
}

export async function provider({resolve=dns.resolve4,verify=certified}={}){
    async function find(host){
        let ips
        try{ips=await resolve(host)}catch{throw Error('BF2Hub address lookup failed')}
        const ip=ips.find(publicIPv4)
        if(!ip)throw Error('BF2Hub address lookup failed')
        return verify(ip)
    }
    const [main,stats]=await Promise.all([find(login),find(web)])
    return {
        hosts:Object.fromEntries(names.map(name=>[name,name==='bf2web.gamespy.com'?stats:main])),
        streams:(ip,port)=>ip===main&&loginPorts.has(port)||ip===stats&&port===80,
        datagrams:(ip,port)=>port>=1024&&(ip===main||publicIPv4(ip))
    }
}

export async function onlineSession(events,open=provider){
    const {hosts,streams:allowed,datagrams}=await open()
    const streams=new Map(),sockets=new Map()
    let closed=false
    function stream({open:id,ip:address,port}){
        const ip=dotted(address)
        if(!Number.isInteger(id)||streams.has(id))throw Error('Invalid stream')
        if(!allowed(ip,port)||streams.size>=16)return events.notify({failed:id})
        const socket=tcp({host:ip,port,allowHalfOpen:true})
        socket.setNoDelay(true)
        streams.set(id,socket)
        const timer=setTimeout(()=>socket.destroy(Error('timeout')),10000)
        socket.once('connect',()=>{clearTimeout(timer);events.notify({opened:id})})
        socket.on('data',bytes=>{
            socket.pause()
            events.raw(streamMessage(tags.data,id,bytes),()=>socket.resume())
        })
        socket.once('end',()=>events.raw(streamMessage(tags.end,id)))
        socket.once('error',()=>{if(streams.has(id))events.notify({failed:id})})
        socket.once('close',()=>{clearTimeout(timer);streams.delete(id)})
    }
    function datagram({ip:address,src,dst,data}){
        const ip=dotted(address)
        if(!datagrams(ip,dst))return
        let row=sockets.get(src)
        if(!row){
            if(sockets.size>=16)return
            const socket=createSocket('udp4')
            row={socket,seen:new Set()}
            sockets.set(src,row)
            // One unreachable server must not end the account session.
            socket.on('error',()=>{})
            socket.on('message',(bytes,from)=>{
                if(!closed&&row.seen.has(from.address+':'+from.port))
                    events.raw(udpMessage(word(from.address),from.port,src,bytes),undefined,true)
            })
        }
        // Accept replies only from endpoints this guest port has contacted.
        if(row.seen.size>=8192)row.seen.delete(row.seen.values().next().value)
        row.seen.add(ip+':'+dst)
        row.socket.send(data,dst,ip,()=>{})
    }
    return {
        info:{hosts:Object.fromEntries(Object.entries(hosts).map(([name,ip])=>[name,word(ip)]))},
        raw(bytes){
            const row=parse(bytes)
            if(!row)throw Error('Invalid packet')
            if(row.tag===tags.udp)return datagram(row)
            const socket=streams.get(row.id)
            if(!socket||socket.destroyed)return
            if(row.tag===tags.end)socket.end()
            else socket.write(row.data)
        },
        control(msg){
            if(msg.open)stream(msg)
            else if(msg.drop){
                const socket=streams.get(msg.drop)
                streams.delete(msg.drop)
                socket?.end()
                // Flush the final logout message, then release a silent peer.
                if(socket)setTimeout(()=>socket.destroy(),2000).unref()
            }else if(msg.release){
                sockets.get(msg.release)?.socket.close()
                sockets.delete(msg.release)
            }
        },
        close(){
            closed=true
            for(const s of streams.values())s.destroy()
            for(const {socket} of sockets.values())socket.close()
            streams.clear();sockets.clear()
        }
    }
}
