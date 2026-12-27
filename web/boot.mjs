// RecompCore: locale
// Mirrored from runtime/nls_locale.hpp. The Core tests compare every field.
const coreLocaleFields=[
    [0x0001,16,"0409","0809"],
    [0x0002,0,"English (United States)","English (United Kingdom)"],
    [0x0003,0,"ENU","ENG"],
    [0x0005,10,"1","44"],
    [0x0006,0,"United States","United Kingdom"],
    [0x0007,0,"USA","GBR"],
    [0x000b,10,"437","850"],
    [0x000c,0,",",","],
    [0x000d,10,"1","0"],
    [0x000e,0,".","."],
    [0x000f,0,",",","],
    [0x0010,0,"3;0","3;0"],
    [0x0011,10,"2","2"],
    [0x0012,10,"1","1"],
    [0x0013,0,"0123456789","0123456789"],
    [0x0014,0,"$","\xa3"],
    [0x0015,0,"USD","GBP"],
    [0x0016,0,".","."],
    [0x0017,0,",",","],
    [0x0018,0,"3;0","3;0"],
    [0x0019,10,"2","2"],
    [0x001b,10,"0","0"],
    [0x001d,0,"/","/"],
    [0x001e,0,":",":"],
    [0x001f,0,"M/d/yyyy","dd/MM/yyyy"],
    [0x0020,0,"dddd, MMMM d, yyyy","dd MMMM yyyy"],
    [0x0021,10,"0","1"],
    [0x0023,10,"0","1"],
    [0x0025,10,"0","1"],
    [0x0028,0,"AM","AM"],
    [0x0029,0,"PM","PM"],
    [0x0050,0,"",""],
    [0x0051,0,"-","-"],
    [0x0059,0,"en","en"],
    [0x005a,0,"US","GB"],
    [0x1001,0,"English","English"],
    [0x1002,0,"United States","United Kingdom"],
    [0x1003,0,"h:mm:ss tt","HH:mm:ss"],
    [0x1004,10,"1252","1252"],
    [0x100c,10,"6","0"],
    [0x1010,10,"1","1"],
]

function coreEnglish(locale){
    if(!locale||locale===0x400||locale===0x800)return 0x409
    return locale===0x409||locale===0x809?locale:0
}

function coreLocaleInfo(view,locale,type,out,count,error){
    const fail=code=>{error(code);return 0}
    const id=coreEnglish(locale)
    if(!id||(count|0)<0||count&&!out)return fail(87)
    const row=coreLocaleFields.find(r=>r[0]===(type&65535))
    const number=type&0x20000000
    if(!row||type&0x1fff0000||number&&!row[1])return fail(1004)
    const text=row[id===0x409?2:3],need=number?4:text.length+1
    if(!count)return need
    if(count<need)return fail(122)
    if(out>view.byteLength-need)return fail(87)
    if(number)view.setUint32(out,parseInt(text,row[1]),true)
    else{
        for(let i=0;i<text.length;i++)view.setUint8(out+i,text.charCodeAt(i))
        view.setUint8(out+text.length,0)
    }
    return need
}

// English CP1252, no host locale lookup. Fold case before testing length,
// then use the first case difference only when primary weights tie.
function coreCompareEnglish(guest,page,locale,flags,a,na,b,nb,error){
    const fail=code=>{error(code);return 0}
    if(!coreEnglish(locale))return fail(87)
    if(flags&~0x1001)return fail(1004)
    function length(p,n){
        if(!p||p>=guest.length)return -1
        if((n|0)<0)return guest.indexOf(0,p)-p
        return n<=guest.length-p?n:-1
    }
    na=length(a,na);nb=length(b,nb)
    if(na<0||nb<0)return fail(87)
    const decode=x=>x<128?x:page.charCodeAt(x-128)
    return coreCompareUnits(i=>decode(guest[a+i]),na,j=>decode(guest[b+j]),nb,flags)
}

function coreCompareUnits(left,na,right,nb,flags){
    const fold=x=>String.fromCharCode(x).toLowerCase().charCodeAt(0)
    let i=0,j=0,secondary=2
    for(;;){
        let x=0,y=0
        while(i<na&&!x)x=left(i++)
        while(j<nb&&!y)y=right(j++)
        if(!x||!y)return x?3:y?1:secondary
        const u=fold(x),v=fold(y)
        if(u!==v)return u<v?1:3
        if(!(flags&1)&&x!==y&&secondary===2)secondary=x===u?1:y===v?3:x<y?1:3
    }
}

// VC71 wrappers truncate positive counts at the first NUL. A terminated
// mapping includes its NUL in both the required and written character count.
function coreCrtLocale(view,page,ctype){
    const valid=(p,n,width)=>p>0&&n>=0&&n<=Math.floor((view.byteLength-p)/width)
    function length(p,n,width,include){
        n|=0
        if(n < -1 || !valid(p,0,width))return -1
        const limit=Math.floor((view.byteLength-p)/width)
        for(let i=0;i<(n<0?limit:Math.min(n,limit));i++){
            if(!(width===1?view.getUint8(p+i):view.getUint16(p+2*i,true)))return i+Number(include)
        }
        return n>=0&&n<=limit?n:-1
    }
    function read(p,i,width){
        if(width===2)return view.getUint16(p+2*i,true)
        const x=view.getUint8(p+i)
        return x<128?x:page.charCodeAt(x-128)
    }
    function compare(width,locale,flags,a,na,b,nb,cp){
        if(!coreEnglish(locale)||flags&~0x1001||cp&&cp!==1252)return 0
        na=length(a,na,width,false)
        nb=length(b,nb,width,false)
        if(na<0||nb<0)return 0
        return coreCompareUnits(i=>read(a,i,width),na,i=>read(b,i,width),nb,flags)
    }
    function map(width,locale,flags,src,count,dst,cap,cp){
        if(!coreEnglish(locale)||cp&&cp!==1252||![0x100,0x200].includes(flags)||(cap|0)<0)return 0
        const n=length(src,count,width,true)
        if(n<=0)return 0
        if(!cap)return n
        if(cap<n||!valid(dst,n,width))return 0
        if(src!==dst&&Math.abs(src-dst)<n*width)return 0
        for(let i=0;i<n;i++){
            const old=read(src,i,width),s=String.fromCharCode(old)
            const t=flags===0x100?s.toLowerCase():s.toUpperCase()
            const code=t.length===1?t.charCodeAt(0):old
            if(width===2)view.setUint16(dst+2*i,code,true)
            else{
                const idx=page.indexOf(String.fromCharCode(code))
                view.setUint8(dst+i,code<128?code:idx<0?view.getUint8(src+i):128+idx)
            }
        }
        return n
    }
    function type(kind,src,count,dst){
        if(kind!==1)return 0
        const n=(count|0)===-1?length(src,count,2,true):count|0
        if(n<=0||!valid(src,n,2)||!valid(dst,n,2)||Math.abs(src-dst)<n*2)return 0
        for(let i=0;i<n;i++)view.setUint16(dst+2*i,ctype(view.getUint16(src+2*i,true)),true)
        return 1
    }
    return {compare,map,type}
}
// End RecompCore
// RecompCore: pe_resources
// PE32 resource offsets are relative to the resource root, except for the
// leaf payload RVA. Keep both HRSRC and HGLOBAL in guest address space.
function corePeResources(view,images,ansi,error){
    const u16=p=>view.getUint16(p,true),u32=p=>view.getUint32(p,true)
    const fail=code=>{error(code);return 0}
    const lower=s=>s.replace(/[A-Z]/g,ch=>ch.toLowerCase())
    function key(p,wide){
        if(p<=65535)return p
        let s=''
        const unit=wide?2:1
        for(let i=0;i<=65535&&p<=view.byteLength-unit;i++,p+=unit){
            const c=wide?u16(p):view.getUint8(p)
            if(!c){
                if(/^#[0-9]+$/.test(s)){
                    const id=Number(s.slice(1))
                    return id<=65535?id:null
                }
                return lower(s)
            }
            s+=!wide&&c>=128?ansi[c-128]:String.fromCharCode(c)
        }
        return null
    }
    function visit(image,fn){
        const {base,size,rva,bytes}=image
        if(!rva||bytes<16||rva+bytes>size||base+size>view.byteLength)return false
        const root=base+rva
        let budget=bytes
        function walk(off,level,type,name){
            if(off+16>bytes)return false
            const count=u16(root+off+12)+u16(root+off+14)
            if(off+16+8*count>bytes||(budget-=1+count)<0)return false
            for(let i=0;i<count;i++){
                const p=root+off+16+8*i,raw=u32(p),v=u32(p+4),target=v&0x7fffffff
                let id=raw
                if(raw>>>31){
                    const start=raw&0x7fffffff
                    if(level===2||start+2>bytes)return false
                    const n=u16(root+start)
                    if(start+2+2*n>bytes||(budget-=n)<0)return false
                    let text=''
                    for(let j=0;j<n;j++)text+=String.fromCharCode(u16(root+start+2+j*2))
                    id=lower(text)
                }else if(raw>65535)return false
                if(level<2){
                    if(!(v>>>31)||!walk(target,level+1,level?type:id,level?id:null))return false
                }else{
                    if(v>>>31||target+16>bytes)return false
                    const entry=root+target,offset=u32(entry),length=u32(entry+4)
                    if(!offset||offset+length>size)return false
                    fn({type,name,lang:id,entry,data:base+offset,length})
                }
            }
            return true
        }
        return walk(0,0,null,null)
    }
    function lookup(api,h,id,type,lang=0){
        const lock=api==='LockResource'
        if(api==='FreeResource')return 0
        const image=images(lock?h:0,lock?0:h)
        if(!image)return fail(lock?1812:126)
        const find=api.startsWith('FindResource')
        let name,found,rank=4,missing=find?1813:1812
        if(find){
            const wide=api.endsWith('W')
            name=key(id,wide);type=key(type,wide)
            if(name===null||type===null)return fail(87)
        }
        if(!visit(image,item=>{
            if(!find){
                if(lock?item.data===h:item.entry===id)found=item
                return
            }
            if(item.type!==type)return
            missing=Math.max(missing,1814)
            if(item.name!==name)return
            missing=1815
            if(lang&&item.lang!==lang)return
            const priority=item.lang===lang?0:item.lang===1033?1:2
            if(priority<rank){found=item;rank=priority}
        }))return fail(1812)
        if(!found)return fail(missing)
        return find?found.entry:api==='SizeofResource'?found.length:found.data
    }
    return lookup
}
// End RecompCore
// RecompCore: console
// One guest process, one byte-oriented screen. Keep the entire console graph
// in the handle table so diagnostic checkpoints preserve shared output state.
function coreConsole(guest,handles,next,error,block){
    const view=new DataView(guest.buffer,guest.byteOffset,guest.byteLength)
    const put=(p,n)=>view.setUint32(p,n,true)
    const span=(p,n)=>p>0&&n>=0&&p<=guest.length-n
    const fail=code=>{error(code);return 0}
    const attached=()=>handles.get('console')
    function attach(){
        if(attached())return fail(5)
        const state={width:80,height:25,rect:[0,0,79,24],x:0,y:0,title:'',
            cells:new Uint8Array(2000).fill(32),queue:[],mode:[7,3],std:[next(),next(),next()]}
        handles.set('console',state)
        state.std.forEach((id,i)=>handles.set(id,{kind:'console',state,output:+!!i}))
        return 1
    }
    function detach(){
        const state=attached()
        if(!state)return 1
        for(const id of state.std)handles.delete(id)
        handles.delete('console')
        return 1
    }
    function control(callback,add){
        const state=attached()
        if(!state)return fail(6)
        const handlers=state.handlers??=[]
        if(!callback)state.ignoreCtrlC=!!add
        else if(add)handlers.push(callback)
        else{
            const index=handlers.lastIndexOf(callback)
            if(index<0)return fail(87)
            handlers.splice(index,1)
        }
        return 1
    }
    function standard(which){
        const index=-10-(which|0)
        if(index<0||index>2){error(6);return 0xffffffff}
        return attached()?.std[index]??0
    }
    function title(p){
        const state=attached()
        if(!state)return fail(6)
        if(!span(p,1))return fail(998)
        const bytes=guest.subarray(p,p+65536),end=bytes.indexOf(0)
        if(end<0)return fail(87)
        state.title=new TextDecoder('windows-1252').decode(bytes.subarray(0,end))
        return 1
    }
    function mode(id,value,query){
        const h=handles.get(id)
        if(h?.kind!=='console')return fail(6)
        if(query){
            if(!span(value,4))return fail(998)
            put(value,h.state.mode[h.output])
        }else{
            if(value&~(h.output?3:0xff)||!h.output&&(value&4)&&!(value&2))return fail(87)
            h.state.mode[h.output]=value
        }
        return 1
    }
    function screen(api,id,b,c,d,out){
        const h=handles.get(id)
        if(h?.kind!=='console'||!h.output)return fail(6)
        const s=h.state,[l,t,r,bottom]=s.rect
        if(api==='SetConsoleWindowInfo'){
            if(!span(c,8))return fail(998)
            const rect=s.rect.map((v,i)=>view.getInt16(c+i*2,true)+(b?0:v))
            const [x,y,right,last]=rect
            if(x<0||y<0||right<x||last<y||right>=s.width||last>=s.height)return fail(87)
            s.rect=rect
            return 1
        }
        const pos=api==='WriteConsoleOutputCharacterA'?d:b
        const x=pos<<16>>16,y=pos>>16
        if(api==='SetConsoleScreenBufferSize'){
            if(x<=r-l||y<=bottom-t)return fail(87)
            if(x*y>4194304)return fail(8)
            const cells=new Uint8Array(x*y).fill(32)
            for(let i=0;i<Math.min(s.height,y);i++)
                cells.set(s.cells.subarray(i*s.width,i*s.width+Math.min(s.width,x)),i*x)
            s.width=x;s.height=y;s.cells=cells
            s.x=Math.min(x-1,s.x);s.y=Math.min(y-1,s.y)
            const dx=Math.min(0,x-1-r),dy=Math.min(0,y-1-bottom)
            s.rect=[l+dx,t+dy,r+dx,bottom+dy]
            return 1
        }
        if(x<0||x>=s.width||y<0||y>=s.height)return fail(87)
        if(api==='SetConsoleCursorPosition'){
            s.x=x;s.y=y
            const dx=x<l?x-l:Math.max(0,x-r),dy=y<t?y-t:Math.max(0,y-bottom)
            s.rect=[l+dx,t+dy,r+dx,bottom+dy]
            return 1
        }
        const start=y*s.width+x,n=Math.min(c,s.cells.length-start)
        if(!span(out,4)||n&&!span(b,n))return fail(998)
        s.cells.set(guest.subarray(b,b+n),start)
        put(out,n)
        return 1
    }
    function write(id,p,n,out,overlapped){
        const h=handles.get(id)
        if(!span(out,4))return fail(998)
        put(out,0)
        if(h?.kind!=='console'||!h.output)return fail(6)
        if(overlapped)return fail(50)
        if(n&&!span(p,n))return fail(998)
        const s=h.state,processed=s.mode[1]&1,wrap=s.mode[1]&2
        function line(){
            s.x=0
            if(++s.y===s.height){
                s.y--
                s.cells.copyWithin(0,s.width)
                s.cells.fill(32,s.width*s.y)
            }
        }
        function emit(ch){
            s.cells[s.y*s.width+s.x]=ch
            if(s.x+1<s.width)s.x++
            else if(wrap)line()
        }
        for(const ch of guest.subarray(p,p+n)){
            if(processed&&ch===13)s.x=0
            else if(processed&&ch===10)line()
            else if(processed&&ch===8)s.x=Math.max(0,s.x-1)
            else if(processed&&ch===9){
                for(let i=8-s.x%8;i>0;i--)emit(32)
            }else if(!processed||ch!==7)emit(ch)
        }
        screen('SetConsoleCursorPosition',id,s.x|(s.y<<16))
        put(out,n)
        return 1
    }
    function key(event,scan){
        const s=attached()
        if(!s||!scan||!event.keyCode||s.queue.length>=4096)return
        const down=event.type==='keydown'
        if(!down&&event.type!=='keyup')return
        const vk=event.keyCode,ch=event.key?.length===1?event.key.charCodeAt(0):[8,9,13,27].includes(vk)?vk:0
        const flags=(event.altKey?2:0)|(event.ctrlKey?8:0)|(event.shiftKey?16:0)|(scan&128?256:0)
        s.queue.push({down,vk,scan:scan&127,ch:ch<128?ch:63,flags})
    }
    function read(id,p,count,out){
        const h=handles.get(id)
        if(h?.kind!=='console'||h.output)return fail(6)
        if(!count)return fail(87)
        if(!span(p,count*20)||!span(out,4))return fail(998)
        function poll(){
            if(handles.get(id)!==h)return {value:0,lastError:6}
            const q=h.state.queue
            if(!q.length)return
            const batch=q.splice(0,count)
            let at=p
            for(const e of batch){
                put(at,1);put(at+4,+e.down);put(at+8,1|(e.vk<<16))
                put(at+12,e.scan|(e.ch<<16));put(at+16,e.flags)
                at+=20
            }
            put(out,batch.length)
            return 1
        }
        if(poll())return 1
        block(poll,0xffffffff,0,true)
        return 0
    }
    return {attach,detach,control,standard,title,mode,screen,write,key,read,codePage:()=>attached()?1252:fail(6)}
}
// End RecompCore
// RecompCore: haptic
// NovintHFX i386 value objects. No device, driver or physical output.
// [name, type, offset, default text, element count]. The same description
// drives the constructor, static information and typed field accessors.
const inherited=[['forceScale','d',8,'1.0f'],['manualStart','b',16,'false']]
const defaults={
    Constant:[['smoothTime','i',24,'10']],
    Envelope:[['msRamp','i',24,'0'],['msSustain','i',28,'0'],['msDecay','i',32,'0'],
        ['force','d',40,'0.0f, 0.0f, 1.0f',3]],
    ControlBox:[
        ['pos_min','d',24,'-0.025, -0.025, -0.035, 0.025, 0.025, 0.005',6],
        ['pos_max','d',72,'-0.050, -0.050, -0.060, 0.050, 0.050, 0.030',6],
        ['stiffness','d',120,'1.0f, 1.0f, 1.0f, 1.0f, 1.0f, 1.0f',6],
        ['output','d',168,'-1.0f, -1.0f, -1.0f, 1.0f, 1.0f, 1.0f',6],
        ['break_force','d',216,'1.0f, 1.0f, 1.0f, 1.0f, 1.0f, 1.0f',6],
        ['useWall','b',264,'true, true, true, true, true, true',6],
        ['clampInput','b',270,'true'],['clampForce','b',271,'false'],
        ['useBreakForce','b',272,'false'],['noMouseInput','b',273,'true'],
        ['msFadeTimeIn','i',276,'10'],['msFadeTimeOut','i',280,'10']
    ]
}
const fieldMap=list=>Object.fromEntries(list.map(([name,type,offset,,count])=>[name.toLowerCase(),[type,offset,count]]))
const hapticFields=Object.fromEntries(Object.entries(defaults).map(([cls,list])=>[cls,fieldMap(list)]))
const commonFields=fieldMap(inherited)
const vectorOps=new Map([
    ['??4Vect3@NovintHFX@@QAEAAU01@ABU01@@Z','assign'],
    ['??AVect3@NovintHFX@@QAEAANH@Z','index'],
    ['??DVect3@NovintHFX@@QBE?AU01@ABN@Z','multiply'],
    ['?Normalize@Vect3@NovintHFX@@QBE?AU12@XZ','normalize']
])

function coreHaptic(view,api,self,sp){
    function range(p,size){
        if(!p||p>view.byteLength-size)throw Error('invalid haptic range')
        return p
    }
    const word=i=>view.getUint32(sp+4+i*4,true)
    const read=p=>view.getFloat64(p,true)
    const op=vectorOps.get(api)
    if(op){
        const a=word(0)
        range(self,24)
        if(op==='index')return {n:1,value:(self+8*(a|0))>>>0}
        range(a,24)
        const src=op==='assign'?a:self,dst=op==='assign'?self:a
        const scalar=op==='multiply'?range(word(1),8):0
        let length
        if(op==='normalize'){
            const x=read(src),y=read(src+8),z=read(src+16)
            length=Math.sqrt(x*x+y*y+z*z)
        }
        // Match the three sequential x87 loads and stores, including aliases.
        for(let i=0;i<24;i+=8){
            const v=read(src+i)
            view.setFloat64(dst+i,scalar?v*read(scalar):length===undefined?v:v/length,true)
        }
        return {n:scalar?2:1,value:dst}
    }
    const match=/^[?](GetVarType|GetVar|SetVar)@(Constant|ControlBox|Envelope)EffectParams@NovintHFX@@(.*)$/.exec(api)
    if(!match)return
    const [,method,cls,suffix]=match
    const query=method==='GetVarType',get=method==='GetVar'
    if(query?suffix!=='UBEDPBDPAH@Z':!suffix.startsWith('UAE_NPBD'))return
    const sig=suffix.slice(8,-2)
    const indexed=!query&&sig.startsWith('H')&&sig.length>1
    const type=indexed?sig.slice(1):sig
    const n=2+Number(indexed)+Number(!get&&type==='N')
    const result=value=>({n,value})
    if(!query){
        if(!suffix.endsWith('@Z')||!(get?['AAH','AAM','AAN','AA_N','PAX']:['H','M','N','_N','PAX']).includes(type))return
        const supported=get?(indexed?type==='AAN':['AAH','AA_N','AAN'].includes(type)):
            (indexed?type==='N'||type==='_N'&&cls==='ControlBox':['H','_N','N'].includes(type))
        if(!supported||indexed&&cls==='Constant')return result(0)
    }
    const ptr=range(word(0),1)
    let name=''
    for(let i=0;;i++){
        const ch=view.getUint8(range(ptr+i,1))
        if(!ch)break
        if(i>=32)return result(0)
        name+=String.fromCharCode(ch>=65&&ch<=90?ch+32:ch)
    }
    const fields=hapticFields[cls]
    const field=Object.hasOwn(fields,name)?fields[name]:Object.hasOwn(commonFields,name)?commonFields[name]:null
    if(!field)return result(0)
    const [kind,offset,count=0]=field
    if(query){
        if(word(1))view.setUint32(range(word(1),4),count,true)
        return result(kind.charCodeAt(0))
    }
    const index=indexed?word(1):0
    if(indexed!==!!count||indexed&&index>=count)return result(0)
    const expected={i:'H',d:'N',b:'_N'}[kind]
    if(type!==(get?'AA'+expected:expected))return result(0)
    // The pinned scalar GetVar overloads for class-specific fields only
    // compare names. The two inherited overloads consume the reference.
    if(get&&!indexed&&Object.hasOwn(fields,name))return result(1)
    const size=kind==='d'?8:kind==='i'?4:1
    range(self,offset+(index+1)*size)
    const addr=self+offset+index*size,arg=word(1+Number(indexed))
    if(get&&indexed)view.setFloat64(range(arg,8),read(addr),true)
    else if(kind==='i')view.setUint32(addr,arg,true)
    else if(kind==='d')view.setFloat64(addr,read(get?range(arg,8):sp+(indexed?12:8)),true)
    else if(offset===16){
        const bit=get?view.getUint8(range(arg,1)):arg
        view.setUint8(addr,(view.getUint8(addr)&254)|(bit&1))
    }else view.setUint8(addr,arg)
    return result(1)
}

// The three class tables and descriptors live outside the thread-swapped TEB.
// Populate lazily so clients that never construct parameters need no storage.
function coreHapticObjects(guest,view,base,symbols,release,deletePC){
    const classes=['Constant','ControlBox','Envelope'],sizes=[32,288,64]
    const table=i=>base+i*1024
    const get=p=>view.getUint32(p,true),put=(p,x)=>view.setUint32(p,x,true)
    const standard='UBEPBDXZ',info='UAEPAUParamsStaticClass@2@XZ'
    const baseApi='@BaseEffectParams@NovintHFX@@'
    const assign='?SetVar'+baseApi+'UAE_NPBD0@Z',command='?RunSetCommand'+baseApi+'UAE_NPAD@Z'
    const dtor='??1BaseEffectParams@NovintHFX@@UAE@XZ'
    const slots=['HPAX','HH','HM','H_N','HN','PAX','H','M','_N','N',
        'HPAX','HAAH','HAA_N','HAAN','HAAM','PAX','AAH','AA_N','AAN','AAM']
    const wrappers=[4,9,6,11,3,8,5,10,16,21,15,20,13,18,14,19]
    function check(p,n){
        if(!p||p>guest.length-n)throw Error('invalid haptic object range')
        return p
    }
    function initialize(i){
        const vt=table(i),cls=classes[i],suffix='@'+cls+'EffectParams@NovintHFX@@'
        if(get(vt))return vt
        const pc=name=>{
            const address=symbols.get('novinthfx.dll!'+name)
            if(!address)throw Error('missing haptic import '+name)
            return address
        }
        const methods=[pc(command),pc('?StandardEffectName'+suffix+standard)]
        slots.forEach((sig,j)=>methods.push(pc((j<10?'?SetVar':'?GetVar')+suffix+'UAE_NPBD'+sig+'@Z')))
        for(const target of wrappers)methods.push(methods[target])
        methods.push(deletePC+i*16,pc(assign),pc('?GetVarType'+suffix+'UBEDPBDPAH@Z'),pc('?GetStaticInfoClass'+suffix+info))
        for(const owner of ['Stack','Device'])
            methods.push(pc('?CreateStandardEffect'+baseApi+'UAE_NPAV'+owner+'@2@PBDPAPAVIHapticEffect@@@Z'))
        const fields=[...inherited,...defaults[cls]],desc=vt+176,vec=desc+12,first=vec+28
        const end=first+16*fields.length
        let cursor=end
        const strings=new Map()
        function text(s){
            if(strings.has(s))return strings.get(s)
            const start=cursor
            if(start+s.length+1>vt+1024)throw Error('haptic descriptor overflow')
            for(const ch of s)guest[cursor++]=ch.charCodeAt(0)
            guest[cursor++]=0
            strings.set(s,start)
            return start
        }
        guest.fill(0,vt,vt+1024)
        put(desc+4,vec);put(desc+8,text('BaseEffectParams'))
        put(vec,vec+24);put(vec+24,vec)
        put(vec+12,first);put(vec+16,end);put(vec+20,end)
        fields.forEach(([name,type,,initial,count],j)=>{
            const p=first+16*j
            put(p,text(name));put(p+4,text(initial));put(p+8,type.charCodeAt(0));put(p+12,count||0)
        })
        methods.forEach((address,j)=>put(vt+4*j,address))
        return vt
    }
    function store(self,[kind,offset],index,x){
        if(kind==='d')view.setFloat64(self+offset+8*index,x,true)
        else if(kind==='i')put(self+offset,x)
        else if(offset===16)guest[self+16]=(guest[self+16]&254)|Number(x)
        else guest[self+offset+index]=Number(x)
    }
    function construct(i,self){
        check(self,sizes[i])
        put(self,initialize(i));put(self+20,0)
        for(const [,type,offset,initial] of [...inherited,...defaults[classes[i]]]){
            initial.split(', ').forEach((v,j)=>store(self,[type,offset],j,type==='b'?v==='true':parseFloat(v)))
        }
    }
    function destroy(self){
        check(self,24)
        initBase()
        put(self,table(3))
        const name=get(self+20)
        if(name)release(name)
    }
    function deleting(i,self,flags){
        const array=flags&2,p=array?check(self-4,4):self,count=array?get(p):1
        check(self,count*sizes[i])
        for(let j=count;j>0;j--)destroy(self+(j-1)*sizes[i])
        if(flags&1)release(p)
        return p
    }
    function str(p){
        check(p,1)
        const end=guest.subarray(p,p+32768).indexOf(0)
        if(end<0)throw Error('unterminated haptic string')
        return String.fromCharCode(...guest.subarray(p,p+end))
    }
    function parse(self,name,value,token,index=0){
        const cls=classes.find((_,i)=>get(self)===table(i))
        if(!cls)throw Error('unsupported haptic parameter class')
        const field=hapticFields[cls][name]??commonFields[name]
        if(!Array.isArray(field))return 0
        const [type,,count=0]=field
        if(token&&token!==(count?'n':'')+type||index<0||index>=(count||1))return 0
        check(self,sizes[classes.indexOf(cls)])
        // The locked parser replaces the first comma in its temporary copy
        // with NUL, then rechecks the same cursor before the next iteration.
        if(!token&&count){
            if(!value.includes(','))return 0
            if(type==='b'&&/^[tf]/.test(value))return 0
        }
        let x
        if(type==='d'){x=parseFloat(value);if(Number.isNaN(x))x=0}
        if(type==='i')x=parseInt(value,10)||0
        if(type==='b'){
            if(token)x=parseInt(value,10)===1
            else if(value[0]==='t'||value[0]==='f')x=value[0]==='t'
            else if(/^[0-9.]/.test(value))x=!!parseInt(value,10)
            else return 0
        }
        store(self,field,index,x)
        return 1
    }
    function run(self,p){
        const input=str(p)
        let at=0
        function part(){
            const start=at
            while(at<input.length&&!/[\r\n ]/.test(input[at]))at++
            if(input[at]!==' ')return
            guest[p+at++]=0
            return input.slice(start,at-1)
        }
        const token=part(),name=token&&part()
        if(!name)return 0
        const item=token.startsWith('n')?part():'0'
        if(item===undefined)return 0
        return parse(self,name.toLowerCase(),input.slice(at),token,parseInt(item,10)||0)
    }
    function standardName(self){
        check(self,24)
        initBase()
        return get(self+20)||table(3)+176
    }
    function invoke(api,self,a,b){
        if(api===dtor){destroy(self);return {n:0,value:0}}
        if(api===assign||api===command){
            check(self,24)
            return api===assign?{n:2,value:parse(self,str(a).toLowerCase(),str(b))}:{n:1,value:run(self,a)}
        }
        for(const [i,cls] of classes.entries()){
            const suffix=cls+'EffectParams@NovintHFX@@'
            if(api==='??0'+suffix+'QAE@XZ'){construct(i,self);return {n:0,value:self}}
            if(api==='?StandardEffectName@'+suffix+standard){
                return {n:0,value:standardName(self)}
            }
            if(api==='?GetStaticInfoClass@'+suffix+info)return {n:0,value:initialize(i)+176}
        }
    }
    function initBase(){
        if(guest[table(3)+176]===65)return
        guest.fill(0,table(3),table(3)+176)
        guest.set([65,110,99,104,111,114,0],table(3)+176)
    }
    return {invoke,deleting,standardName}
}

// A host may supply sampled devices. No driver is loaded and no force is
// generated by default. Guest pointers, button history and selection survive
// cooperative thread swaps in the process-wide data reservation.
function coreHapticSystem(guest,view,system,alloc,release,standardName,devices=[]){
    const app=system+64,count=system+96,mouse=system+100,active=system+104
    const first=system+128,limit=16
    const get=p=>view.getUint32(p,true),put=(p,x)=>view.setUint32(p,x,true)
    const sys='@HapticsSystem@NovintHFX@@',dev='@Device@NovintHFX@@'
    const standard='?CreateStandardEffect@BaseEffectParams@NovintHFX@@UAE_NPAV'
    const tail='@2@PBDPAPAVIHapticEffect@@@Z'
    const result=(n,value=0)=>({n,value})
    function check(p,n){
        if(!Number.isInteger(p)||p<=0||p>guest.length-n)throw Error('invalid haptic device range')
        return p
    }
    function string(p){
        check(p,1)
        const n=guest.subarray(p,p+4096).indexOf(0)
        if(n<0)throw Error('unterminated effect name')
        return String.fromCharCode(...guest.subarray(p,p+n)).toLowerCase()
    }
    const slot=i=>first+4*i
    function initialize(){
        guest.fill(0,system,first+limit*4)
        // The active device vector begins at Haptics+4.
        put(system+4,system+32);put(system+32,system+4)
        put(system+16,first);put(system+20,first);put(system+24,slot(limit))
    }
    function recount(){put(count,Math.min(devices.length,limit))}
    function locate(ptr,stack=false){
        if(!ptr)return -1
        for(let i=0;i<get(active);i++){
            const p=get(slot(i))
            if((stack?get(p+16):p)===ptr)return i
        }
        return -1
    }
    function start(out,index){
        if(!get(count))recount()
        const n=get(active)
        if(index>=get(count)||!devices[index]||n>=limit)return 0
        check(out,4)
        for(let i=0;i<n;i++)if(get(get(slot(i))+32)===index)return 0
        const owned=[]
        function reserve(size){
            const p=alloc(size)
            if(!p)throw Error('haptic allocation failed')
            owned.push(p);guest.fill(0,p,p+size)
            return p
        }
        try{
            const p=reserve(120),xyz=reserve(24),stack=reserve(24),vec=reserve(28)
            put(p,xyz);put(p+4,index);put(p+8,0xffffffff);put(p+16,stack)
            put(p+28,n);put(p+32,index)
            put(stack+8,0xffffffff);put(stack+16,vec);put(vec,vec+24);put(vec+24,vec)
            put(slot(n),p);put(active,n+1);put(system+20,slot(n+1))
            if(!get(mouse))put(mouse,p)
            put(out,p)
            return 1
        }catch(e){
            for(const ptr of owned.reverse())release(ptr)
            throw e
        }
    }
    function stop(out){
        const p=get(check(out,4)),i=locate(p)
        if(i<0)return 0
        const n=get(active)-1,stack=get(p+16)
        if(get(mouse)===p)put(mouse,0)
        for(let j=i;j<n;j++)put(slot(j),get(slot(j+1)))
        put(slot(n),0);put(active,n);put(system+20,slot(n))
        release(get(stack+16));release(stack);release(get(p));release(p)
        put(out,0)
        return 1
    }
    function update(p){
        if(locate(p)<0)throw Error('unknown haptic device')
        const source=devices[get(p+32)]
        const xyz=source?.position??[0,0,0],buttons=source?.buttons??0
        if(xyz.length!==3||![...xyz].every(Number.isFinite)||!Number.isInteger(buttons))
            throw Error('invalid haptic sample')
        const dest=check(get(p),24),prev=get(p+12)
        for(let i=0;i<3;i++)view.setFloat64(dest+8*i,xyz[i],true)
        put(p+12,buttons);put(p+20,buttons&~prev);put(p+24,prev&~buttons)
    }
    function effect(stack,type,params,instance,out){
        const i=locate(stack,true)
        if(i<0)return 0
        const device=get(slot(i)),source=devices[get(device+32)]
        const kind=string(type),name=instance?string(instance):''
        const entry=source?.effects?.find(e=>e.type.toLowerCase()===kind&&e.name.toLowerCase()===name)
        if(!entry)return 0
        if(out)check(out,4)
        const manual=!!(params&&guest[check(params,17)+16]&1)
        // Providers own their guest effect object. Null means no returned interface.
        const ptr=entry.create({device,stack,params,manual})
        if(ptr!==0)check(ptr,4)
        if(out)put(out,ptr)
        return 1
    }
    function invoke(api,self,a,b,c,d){
        switch(api){
        case '?AttachApplication@HapticsSystem@NovintHFX@@QAE_NAAUApplicationData@2@@Z':
            guest.copyWithin(app,check(a,32),a+32)
            return result(1,+(devices.length>0&&get(app)!==0))
        case '?RecountConnectedDevices'+sys+'QAEXXZ':recount();return result(0)
        case '?ConnectedDeviceCount'+sys+'QBEHXZ':return result(0,get(count))
        case '?RunDevice'+sys+'QAE_NPAPAVDevice@2@H@Z':return result(2,start(a,b))
        case '?StopRunningDevice'+sys+'QAE_NPAPAVDevice@2@@Z':return result(1,stop(a))
        case '?StartMouse'+sys+'QAEXPAVDevice@2@@Z':
            put(mouse,a);guest[mouse+8]=1;return result(1)
        case '?InputUpdate'+sys+'QAEHXZ':{
            const n=get(active)
            for(let i=0;i<n;i++)update(get(slot(i)))
            return result(0,n)
        }
        case '?InputUpdate'+dev+'QAEXXZ':update(self);return result(0)
        case '?GetButtonData'+dev+'QBEXPAH00@Z':
            check(self,28)
            for(const [ptr,offset] of [[a,12],[b,20],[c,24]])if(ptr)put(check(ptr,4),get(self+offset))
            return result(3)
        case '?GetToolPosition'+dev+'QBEXQAN@Z':{
            const p=check(get(check(self,4)),24)
            check(a,24)
            for(let i=0;i<24;i+=8)view.setFloat64(a+i,view.getFloat64(p+i,true),true)
            return result(1)
        }
        case '?GetEffectStack'+dev+'QAEPAVStack@2@XZ':return result(0,get(check(self,20)+16))
        case '?CreateNewEffect@Stack@NovintHFX@@QAE_NPBDPAUIHapticEffectParam@@0PAPAVIHapticEffect@@@Z':
            return result(4,effect(self,a,b,c,d))
        case standard+'Device'+tail:
        case standard+'Stack'+tail:{
            const stack=api===standard+'Device'+tail?get(check(a,20)+16):a
            const type=standardName(self)
            return result(3,effect(stack,type,self,b,c))
        }
        }
    }
    return {initialize,invoke}
}
// End RecompCore

// RecompCore: seh
// Cooperative i386 SEH. All callback frames and exception records reside in
// guest memory. Only one guest can run while a host continuation is active.
function coreSeh({guest,r,get,put,teb,callback,continuations,terminate,isCppHandler,onCppCleanup}){
    const cpp=0xe06d7363,end=0xffffffff
    let active,filtering=false
    function check(p,size){
        if(!Number.isInteger(p)||p<=0||p>guest.length-size)throw Error('invalid exception address')
        return p
    }
    function stack(p,size){
        if(p<get(teb+8)||p+size>get(teb+4)||p%4)throw Error('invalid exception stack')
        return check(p,size)
    }
    function invoke(pc,args,done,ebp,stdcall=false){
        stack(r[4]-4*(1+args.length),4*(1+args.length))
        callback(check(pc,1),args,done,!stdcall)
        if(ebp!==undefined)r[5]=ebp
    }
    // Process-wide, immediately after the CRT object slots, not in the
    // scheduler's per-thread TEB image.
    const filterSlot=teb+0x4844
    function exchange(pc){
        const previous=get(filterSlot)
        put(filterSlot,pc)
        return previous
    }
    function unhandled(ptr,done){
        const pc=get(filterSlot)
        if(!pc||filtering)return done(1)
        filtering=true
        invoke(pc,[ptr],result=>{
            filtering=false
            done(result===end||result===1?result:1)
        },undefined,true)
    }
    // Validate the entire path before calling the first finally funclet.
    function scopes(frame,stop){
        const table=get(frame+8),path=[]
        let level=get(frame+12)
        while(level!==stop && level!==end){
            if(level>=4096)throw Error('invalid SEH scope')
            const p=check(table,12)+12*level
            check(p,12)
            const parent=get(p)
            if(parent!==end&&parent>=level)throw Error('cyclic SEH scope')
            path.push({level,parent,filter:get(p+4),action:check(get(p+8),1)})
            level=parent
        }
        if(level!==stop)throw Error('unreachable SEH scope')
        return path
    }
    function local(frame,stop,ebp,done){
        stack(frame,16)
        const path=scopes(frame,stop)
        let i=0
        function step(){
            while(i<path.length){
                const entry=path[i++]
                put(frame+12,entry.parent)
                if(!entry.filter)return invoke(entry.action,[],step,ebp)
            }
            done(1)
        }
        step()
    }
    function typeName(type){
        check(type,9)
        let name=''
        for(let p=type+8;p<type+520;p++){
            const byte=guest[check(p,1)]
            if(!byte)return name
            name+=String.fromCharCode(byte)
        }
        throw Error('unterminated C++ type name')
    }
    function matchType(ti,h){
        const type=get(h+4),name=type&&typeName(type)
        if(!name)return end
        const flags=get(h),array=check(get(ti+12),4),n=get(array)
        if(!n||n>4096)throw Error('invalid C++ type count')
        check(array,4+n*4)
        for(let i=1;i<=n;i++){
            const ct=check(get(array+4*i),28)
            if((get(ct)&2)&&!(flags&8))continue
            if((flags&8)&&(get(ti)&3&~flags))continue
            if(typeName(get(ct+4))===name)return ct
        }
        return 0
    }
    function findCatch(info,state,count,ti){
        const n=get(info+12),table=get(info+16)
        if(n>4096||!table)throw Error('invalid C++ catch map')
        check(table,n*20)
        let best
        for(let i=0;i<n;i++){
            const entry=table+20*i,low=get(entry),high=get(entry+4)
            if(low>high||high>=count)throw Error('invalid C++ try range')
            if(state<low||state>high||(best&&best.span<=high-low))continue
            const size=get(entry+12),handlers=get(entry+16)
            if(!size||size>4096)throw Error('invalid C++ handler count')
            check(handlers,size*16)
            for(let j=0;j<size;j++){
                const h=handlers+16*j,ct=matchType(ti,h)
                if(!ct)continue
                best={low,span:high-low,h,ct,pc:check(get(h+12),1)}
                break
            }
        }
        return best
    }
    function adjust(object,ct){
        const vb=get(ct+12)|0
        if(vb>=0){
            const base=check(object+vb,4),table=check(get(base),4)
            object=base+(get(check(table+(get(ct+16)|0),4))|0)
        }
        return check(object+(get(ct+8)|0),1)
    }
    function buildCatch({h,ct},object,frame,target,done){
        const offset=get(h+8)|0
        if(ct===end||!offset)return done()
        const props=get(ct),size=get(ct+20),ref=get(h)&8
        if(!size||size>0x1000000)throw Error('invalid C++ object size')
        const dest=frame+12+offset,bytes=ref?4:size
        if(dest<target||dest+bytes>frame-4)throw Error('invalid C++ catch slot')
        const source=check(props&1?object:adjust(object,ct),size)
        if(ref)put(dest,source)
        else if(props&1){
            if(size===4&&(get(ct+8)||(get(ct+12)|0)>=0)&&get(source))put(dest,adjust(get(source),ct))
            else guest.copyWithin(dest,source,source+size)
        }else if(get(ct+24)){
            invoke(get(ct+24),props&4?[source,1]:[source],done,frame+12,true)
            r[1]=dest
            return
        }else guest.copyWithin(dest,source,source+size)
        done()
    }
    function cppFrame(record,frame,info,done){
        check(record,80);stack(frame,12);check(info,20)
        const magic=get(info)&0x1fffffff,count=get(info+4),map=get(info+8)
        let state=get(frame+8)|0
        if(magic<0x19930520||magic>0x19930522||count>4096||state< -1||state>=count)
            throw Error('invalid FuncInfo')
        const unwinding=get(record+4)&6
        let hit,object,target,dtor
        if(!unwinding){
            if(get(record)!==cpp||!get(info+12)||state<0)return done(1)
            const ti=check(get(record+28),16)
            hit=findCatch(info,state,count,ti)
            if(!hit)return done(1)
            if(active?.record!==record)throw Error('unsupported foreign C++ transfer')
            object=check(get(record+24),1)
            dtor=get(ti+4)
            if(dtor)check(dtor,1)
            target=stack(get(stack(frame-4,4)),4)
            if(target>frame-4||target<record+804)throw Error('invalid C++ landing stack')
        }
        const stop=hit?.low??-1,path=[]
        if(count)check(map,count*8)
        while(state>stop){
            const entry=map+8*state,next=get(entry)|0,action=get(entry+4)
            if(next<stop||next>=state)throw Error('invalid C++ unwind map')
            if(action)check(action,1)
            path.push({next,action})
            state=next
        }
        let i=0
        function step(){
            while(i<path.length){
                const {next,action}=path[i++]
                put(frame+8,next)
                if(action){
                    invoke(action,[],()=>{
                        onCppCleanup?.(false)
                        step()
                    },frame+12)
                    onCppCleanup?.(true)
                    return
                }
            }
            if(!hit)return done(1)
            invoke(hit.pc,[],pc=>{
                check(pc,1)
                function land(){
                    continuations.length=active.depth
                    active=undefined
                    r[4]=target;r[5]=frame+12;r[8]=r[0]=pc
                }
                if(!dtor)return land()
                invoke(dtor,[],land)
                r[1]=object
            },frame+12)
        }
        if(unwinding)return step()
        buildCatch(hit,object,frame,target,()=>outer(record,frame,record+80,step))
    }
    // Some registered VC71 handlers are not standalone translated blocks.
    // Recognize only mov eax,FuncInfo / jmp rel32 / jmp [bound CRT IAT].
    function registration(pc,args,done){
        if(isCppHandler&&pc>0&&pc<=guest.length-10&&guest[pc]===0xb8&&guest[pc+5]===0xe9){
            const thunk=pc+10+(get(pc+6)|0)
            if(thunk>0&&thunk<=guest.length-6&&guest[thunk]===0xff&&guest[thunk+1]===0x25){
                const slot=get(thunk+2)
                if(slot&&slot<=guest.length-4){
                    const handler=get(slot)
                    if(isCppHandler(handler,slot)){
                        const info=check(get(pc+1),20)
                        invoke(handler,args,done)
                        r[0]=info
                        return
                    }
                }
            }
        }
        invoke(pc,args,done)
    }
    function outer(record,frame,context,done){
        const flags=get(record+4)
        put(record+4,flags|2)
        function step(){
            const head=get(teb)
            if(head===frame){
                put(record+4,flags)
                return done()
            }
            stack(head,8)
            const next=get(head)
            if(next<=head||next>frame)throw Error('invalid SEH unwind chain')
            registration(get(head+4),[record,head,context,0],disposition=>{
                if(disposition!==1)throw Error('unsupported SEH unwind disposition')
                put(teb,next)
                step()
            })
        }
        step()
    }
    function handler(record,frame,context,done){
        check(record,80);stack(frame-8,24)
        if(get(record+4)&6)return local(frame,end,frame+16,done)
        const path=scopes(frame,end),sp=r[4],ptr=stack(sp-8,8)
        put(ptr,record);put(ptr+4,context);put(frame-4,ptr)
        r[4]=ptr
        let i=0
        function finish(value){r[4]=sp;done(value)}
        function search(){
            while(i<path.length){
                const entry=path[i++]
                if(!entry.filter)continue
                return invoke(entry.filter,[],result=>{
                    if(!result)return search()
                    if((result|0)<0)return finish(0)
                    const target=stack(get(frame-8),4)
                    if(target>frame||target<sp)throw Error('invalid SEH landing stack')
                    if(active&&active.record!==record)throw Error('nested SEH transfer')
                    outer(record,frame,context,()=>local(frame,entry.level,frame+16,()=>{
                        put(frame+12,entry.parent)
                        if(active){
                            continuations.length=active.depth
                            active=undefined
                        }
                        r[4]=target;r[5]=frame+16;r[8]=entry.action
                    }))
                },frame+16)
            }
            finish(1)
        }
        search()
    }
    function raise(object,info){
        if(active||filtering||continuations.length)throw Error('unsupported nested C++ throw')
        check(object,1);check(info,16)
        const sp=r[4],record=stack(sp-804,804),context=record+80,ptr=context+716
        guest.fill(0,record,sp)
        ;[cpp,1,0,get(sp),3,0x19930520,object,info].forEach((v,i)=>put(record+4*i,v))
        put(ptr,record);put(ptr+4,context)
        put(context,0x10003)
        ;[r[7],r[6],r[3],r[2],r[1],r[0],r[5],get(sp)].forEach((v,i)=>put(context+156+4*i,v))
        put(context+196,sp+12)
        active={record,depth:continuations.length}
        r[4]=record
        function search(frame){
            if(frame===end)return unhandled(ptr,()=>{active=undefined;terminate(cpp)})
            stack(frame,8)
            if(frame<sp)throw Error('invalid exception registration')
            const next=get(frame)
            if(next<=frame)throw Error('cyclic exception registration')
            registration(get(frame+4),[record,frame,context,0],result=>{
                if(result!==1)throw Error('cannot resume noncontinuable C++ exception')
                search(next)
            })
        }
        search(get(teb))
    }
    // Older checkpoints kept the filter in the current TEB.
    return {exchange,unhandled,handler,local,cppFrame,raise,
        snapshot:()=>get(filterSlot),
        restore:pc=>exchange(pc??get(teb+0x204))}
}
// End RecompCore
// RecompCore: crt
// Scale by exact powers of two. Leave subnormal rounding to the last
// multiplication, even when the exponent itself cannot be encoded as a double.
function coreLdexp(x,n){
    if(!x||!Number.isFinite(x))return x
    if(n>2098)return x*Infinity
    if(n< -2098)return x<0?-0:0
    while(n>1023){x*=2**1023;n-=1023}
    while(n< -1022){x*=2**-969;n+=969}
    return x*2**n
}

function coreFrexp(x){
    if(!x||!Number.isFinite(x))return [x,0]
    let e=0
    while(Math.abs(x)>=1){x*=0.5;e++}
    while(Math.abs(x)<0.5){x*=2;e--}
    return [x,e]
}

function coreModf(x){
    const whole=Math.trunc(x)
    if(x===whole)return [whole,x<0||Object.is(x,-0)?-0:0]
    return [whole,x-whole]
}

// The overlay writes synchronously. Map its explicit OS errors to CRT errno
// and retain the stream error indicator until clearerr or rewind.
function writeRaw(fs,stream,bytes,error){
    if(!stream?.stream||!stream.f){error(9);return false}
    const before=stream.pos
    if(stream.append)stream.pos=stream.f.size
    try{fs.write(stream,bytes);return true}
    catch(e){
        if(!Number.isInteger(e?.win32Error)||e.win32Error<=0)throw e
        if(stream.append)stream.pos=before
        stream.error=true
        error(({5:13,6:9,8:12,112:28})[e.win32Error]??5)
        return false
    }
}

function coreDrain(fs,h,guest,error){
    if(!h?.pending)return true
    const buf=h.bufPtr?guest.subarray(h.bufPtr,h.bufPtr+h.pending):h.buf.subarray(0,h.pending)
    h.pending=0
    return writeRaw(fs,h,buf,error)
}

function coreSetBuffer(fs,h,guest,ptr,mode,size,error){
    if(!h?.stream){error(9);return -1}
    if(mode!==4){
        if((mode!==0&&mode!==64)||size<2||size>0x7fffffff)return -1
        size&=~1
        if(ptr&&ptr>guest.length-size){error(22);return -1}
        if(!ptr&&size>0x1000000){error(12);return -1}
    }
    if(!coreDrain(fs,h,guest,error))return -1
    h.capacity=mode===4?0:size
    h.bufPtr=h.capacity?ptr:0
    h.buf=h.capacity&&!ptr?new Uint8Array(size):null
    h.pending=0
    h.eof=false
    return 0
}

function coreStreamWrite(fs,h,bytes,error,guest,translate=h?.text){
    if(!h?.stream||!h.f){error(9);return false}
    if(h.writeDenied||h.readOnly){h.error=true;error(h.readOnly?13:9);return false}
    if(translate&&bytes.includes(10)){
        let n=bytes.length
        for(const b of bytes)if(b===10)n++
        const out=new Uint8Array(n)
        let j=0
        for(const b of bytes){if(b===10)out[j++]=13;out[j++]=b}
        bytes=out
    }
    if(!h.capacity)return writeRaw(fs,h,bytes,error)
    const buf=h.bufPtr?guest.subarray(h.bufPtr,h.bufPtr+h.capacity):h.buf
    for(let i=0;i<bytes.length;){
        const n=Math.min(bytes.length-i,h.capacity-h.pending)
        buf.set(bytes.subarray(i,i+n),h.pending)
        h.pending+=n;i+=n
        if(h.pending===h.capacity&&!coreDrain(fs,h,guest,error))return false
    }
    return true
}

// Only explicit guest values enter the CRT environment. Keep envp and
// getenv pointers in the same storage, including the trailing null pointer.
function coreEnvironment(values,alloc,text,put){
    const entries=Object.entries(values??{}),names=new Set()
    for(const [name,value] of entries){
        if(!/^[\x20-\x3c\x3e-\x7e]+$/.test(name)||names.has(name.toUpperCase())||
           typeof value!=='string'||/[^\x01-\x7f]/.test(value)||name.length+value.length>=65535)
            throw Error('invalid guest environment')
        names.add(name.toUpperCase())
    }
    const envp=alloc((entries.length+1)*4),addresses=new Map()
    entries.forEach(([name,value],i)=>{
        const p=text(name+'='+value)
        put(envp+i*4,p)
        addresses.set(name.toUpperCase(),p+name.length+1)
    })
    put(envp+entries.length*4,0)
    return {envp,lookup:name=>addresses.get(name.toUpperCase())??0}
}

// Fixed CRT zones express hours west of UTC. With no fixed zone use the
// browser's local calendar, including its transition on the requested date.
function coreZoneOffset(tz){
    const m=/^[A-Za-z]{3}([+-]?)(\d{1,2})(?::([0-5]\d)(?::([0-5]\d))?)?$/.exec(tz)
    if(!m||Number(m[2])>23)return null
    return (m[1]==='-'?-1:1)*(3600*Number(m[2])+60*Number(m[3]??0)+Number(m[4]??0))
}
function coreLocalCalendar(seconds,west){
    const fixed=west!=null,date=new Date((seconds-(west??0))*1000)
    const field=name=>date['get'+(fixed?'UTC':'')+name]()
    const year=field('FullYear'),month=field('Month'),day=field('Date')
    const yday=(Date.UTC(year,month,day)-Date.UTC(year,0,1))/86400000
    const dst=!fixed&&date.getTimezoneOffset()<Math.max(new Date(year,0,1).getTimezoneOffset(),
        new Date(year,6,1).getTimezoneOffset())
    return [field('Seconds'),field('Minutes'),field('Hours'),day,month,year-1900,field('Day'),yday,+dst]
}

// Append only after the old span and both guest pointer cells have been checked.
// On failure the caller retains the table and may retry with the original cells.
function coreDllOnExit(guest,callback,first,last,{get,put,alloc,retire,live}){
    const cell=p=>Number.isInteger(p)&&p>0&&p<=guest.length-4
    if(!callback||!cell(first)||!cell(last)||Math.abs(first-last)<4)return 0
    const old=get(first),end=get(last),used=end-old
    const capacity=old?live.get(old):0
    if(old&&(!capacity||old+capacity>guest.length))return 0
    if(used<0||used%4||used>capacity||used>guest.length-4)return 0
    const overlaps=p=>p<old+capacity&&p+4>old
    if(overlaps(first)||overlaps(last))return 0
    const next=alloc(used+4)
    if(!next)return 0
    if(used)guest.copyWithin(next,old,end)
    put(next+used,callback)
    put(first,next)
    put(last,next+used+4)
    if(old)retire(old)
    return callback
}

// C locale pointers and lengths count guest bytes, including malformed UTF-8.
function coreStringEnd(bytes,ptr){
    const end=bytes.indexOf(0,ptr)
    if(end<0)throw Error('unterminated guest string')
    return end
}

function coreStringCopy(bytes,dst,src,append=false,limit=Infinity){
    const at=append?coreStringEnd(bytes,dst):dst
    const stop=Math.min(bytes.length,src+limit)
    let end=bytes.subarray(src,stop).indexOf(0)
    if(end<0){
        if(stop-src!==limit)throw Error('unterminated guest string')
        end=limit
    }
    if(at+end>=bytes.length)throw Error('string destination outside guest')
    bytes.copyWithin(at,src,src+end)
    bytes[at+end]=0
    return dst
}

function coreStringSearch(bytes,src,pattern){
    const size=coreStringEnd(bytes,pattern)-pattern
    if(!size)return src
    const last=coreStringEnd(bytes,src)-size
    for(let at=src;at<=last;at++){
        let i=0
        while(i<size&&bytes[at+i]===bytes[pattern+i])i++
        if(i===size)return at
    }
    return 0
}

function coreStringSpan(bytes,src,set,accept){
    const members=bytes.subarray(set,coreStringEnd(bytes,set))
    for(let at=src;at<bytes.length;at++){
        if(!bytes[at]||members.includes(bytes[at])!==accept)return at-src
    }
    throw Error('unterminated guest string')
}

function coreWideLength(view,src){
    let end=src
    while(view.getUint16(end,true))end+=2
    return (end-src)/2
}

// C locale, one byte per character. A null output requests the full length.
function coreLocaleConvert(view,dst,src,count,narrow,errno){
    for(let i=0;!dst||i<count;i++){
        const unit=narrow?view.getUint16(src+2*i,true):view.getUint8(src+i)
        if(unit>255){errno(42);return -1}
        if(dst){
            if(narrow)view.setUint8(dst+i,unit)
            else view.setUint16(dst+2*i,unit,true)
        }
        if(!unit)return i
    }
    return count
}

function coreStringCase(bytes,src,upper){
    const end=coreStringEnd(bytes,src),first=upper?97:65
    for(let i=src;i<end;i++){
        const ch=bytes[i]
        if(ch>=first&&ch<first+26)bytes[i]=ch^32
    }
    return src
}

function coreStringDup(bytes,src,alloc,errno){
    if(!src)return 0
    const end=coreStringEnd(bytes,src)+1
    let result
    try{result=alloc(end-src)}
    catch(e){if(!e?.message?.startsWith('heap exhausted'))throw e}
    if(!result){errno(12);return 0}
    bytes.copyWithin(result,src,end)
    return result
}

function coreDigitValue(ch){
    if(ch>=48&&ch<=57)return ch-48
    if(ch>=65&&ch<=90)return ch-55
    if(ch>=97&&ch<=122)return ch-87
    return 36
}

// x86 long is 32 bits. Return the exact two's-complement bit pattern so
// the dispatcher can split a 64-bit result into EDX:EAX without rounding.
function coreParseInteger(bytes,src,base,signed,bits,errno){
    if(base!==0&&(base<2||base>36)){
        errno(22)
        return {value:0n,end:src}
    }
    let at=src
    while(bytes[at]===32||(bytes[at]>=9&&bytes[at]<=13))at++
    const negative=bytes[at]===45
    if(negative||bytes[at]===43)at++
    if((!base||base===16)&&bytes[at]===48&&(bytes[at+1]|32)===120&&coreDigitValue(bytes[at+2])<16){
        base=16
        at+=2
    }
    if(!base)base=bytes[at]===48?8:10
    const first=at,radix=BigInt(base)
    const top=1n<<BigInt(signed?bits-1:bits)
    const limit=signed&&negative?top:top-1n
    let value=0n
    while(at<bytes.length){
        const digit=coreDigitValue(bytes[at])
        if(digit>=base)break
        if(value<=limit)value=value*radix+BigInt(digit)
        at++
    }
    if(at>=bytes.length)throw Error('unterminated integer')
    if(at===first)return {value:0n,end:src}
    if(value>limit){
        errno(34)
        value=signed&&negative?-limit:limit
    }else if(negative)value=-value
    return {value:BigInt.asUintN(bits,value),end:at}
}

// Match the guest CRT's unary domain and range errors. The caller owns ST(0).
// i386 _exception: type, name, arg1, arg2 and retval. Allocate a record
// per callback so a nested guest math call cannot clobber the outer result.
function coreMathCallback(view,alloc,release,callback,handler,name,x,y,result,code,done){
    const p=alloc(32+name.length+1)
    const singular=(name==='log'||name==='log10'||name==='pow')&&x===0
    view.setInt32(p,code===33?1:singular?2:3,true)
    view.setUint32(p+4,p+32,true)
    for(let i=0;i<=name.length;i++)view.setUint8(p+32+i,name.charCodeAt(i)||0)
    for(const [i,v] of [x,y,result].entries())view.setFloat64(p+8+i*8,v,true)
    callback(handler,[p],handled=>{
        const value=view.getFloat64(p+24,true)
        release(p)
        done(value,handled?0:code)
    },true)
}

function coreUnaryMath(name,x,errno){
    const result=Math[name==='fabs'?'abs':name](x)
    if(Number.isNaN(result)&&!Number.isNaN(x))errno(33)
    else if(!Number.isFinite(result)&&Number.isFinite(x))errno(34)
    return result
}

// Legacy i386 _timeb has a 32-bit time_t and two bytes of trailing padding.
// The timezone field is standard time in minutes west, independent of DST.
function coreCrtClock(view,name,out,ms,west,errno){
    const binary=name==='_ftime'
    if(!binary&&name!=='_strdate'&&name!=='_strtime')throw Error('unexpected clock API')
    if(!out||out>view.byteLength-(binary?12:9)){errno(22);return 0}
    const seconds=Math.floor(ms/1000)
    const [sec,min,hour,day,month,year,,,dst]=coreLocalCalendar(seconds,west)
    if(binary){
        if(seconds<0||seconds>0x7fffffff){errno(34);return 0}
        const minutes=west==null?Math.max(new Date(year+1900,0,1).getTimezoneOffset(),
            new Date(year+1900,6,1).getTimezoneOffset()):Math.trunc(west/60)
        view.setInt32(out,seconds,true)
        view.setUint16(out+4,ms-seconds*1000,true)
        view.setInt16(out+6,minutes,true)
        view.setInt16(out+8,dst,true)
        return 0
    }
    const date=name==='_strdate'
    const text=(date?[month+1,day,year%100]:[hour,min,sec]).map(x=>String(x).padStart(2,'0')).join(date?'/':':')
    for(let i=0;i<8;i++)view.setUint8(out+i,text.charCodeAt(i))
    view.setUint8(out+8,0)
    return out
}

// i386 time_t and struct tm. Normalize the caller's fields only on success.
function coreMakeTime(fields,west){
    const [sec,min,hour,day,month,year]=fields
    if(year<69||year>139)return null
    const ms=west==null?new Date(year+1900,month,day,hour,min,sec).getTime():
        Date.UTC(year+1900,month,day,hour,min,sec)+west*1000
    const seconds=ms/1000
    if(!Number.isInteger(seconds)||seconds<0||seconds>0x7fffffff)return null
    return {seconds,calendar:coreLocalCalendar(seconds,west)}
}

function coreAsciiTime([sec,min,hour,day,month,year,weekday]){
    if(sec<0||sec>60||min<0||min>59||hour<0||hour>23||day<1||day>31||
        month<0||month>11||weekday<0||weekday>6||year<0||year>8099)return null
    const week='Sun Mon Tue Wed Thu Fri Sat'.split(' ')
    const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
    const clock=[hour,min,sec].map(n=>String(n).padStart(2,'0')).join(':')
    return [week[weekday],months[month],String(day).padStart(2,' '),clock,1900+year].join(' ')+'\n'
}

// Reject offsets which the JS file backend cannot represent exactly.
function coreCrtPosition(stream,delta,origin,narrow,errno){
    const fail=code=>{errno(code);return -1}
    if(!stream?.f)return fail(9)
    if(origin!==0&&origin!==1&&origin!==2)return fail(22)
    const base=origin===0?0:origin===1?stream.pos:stream.f.size
    const pos=BigInt(base)+delta
    if(pos<0n||pos>(narrow?0x7fffffffn:BigInt(Number.MAX_SAFE_INTEGER)))return fail(22)
    delete stream.pushback
    stream.pos=Number(pos)
    stream.eof=false
    return stream.pos
}

// The guest C locale classifies ASCII only. Keep the native classification bits.
function coreByteClass(api,c){
    if(c<0||c>127)return 0
    if(api==='iscntrl')return c<32||c===127?32:0
    if(c===32)return api==='isprint'?64:0
    if(c<33||c>126)return 0
    const mask=c>=65&&c<=90?1:c>=97&&c<=122?2:c>=48&&c<=57?4:16
    return api==='ispunct'?mask&16:mask
}

function coreDecimal64(guest,src,wide,errno){
    const step=wide?2:1
    const invalid=()=>{errno(22);return 0n}
    if(!src)return invalid()
    const next=()=>{
        if(src>guest.length-step)return -1
        const value=guest[src]|(wide?guest[src+1]<<8:0)
        src+=step
        return value
    }
    let c=next()
    while(c===32||c>=9&&c<=13)c=next()
    const negative=c===45
    if(negative||c===43)c=next()
    const limit=negative?1n<<63n:(1n<<63n)-1n
    let value=0n
    while(c>=48&&c<=57){
        if(value<=limit)value=value*10n+BigInt(c-48)
        c=next()
    }
    if(c<0)return invalid()
    if(value>limit){errno(34);value=limit}
    return BigInt.asUintN(64,negative?-value:value)
}

// VC7 English C locale. Preserve arbitrary literal bytes in ANSI formats.
const crtWeek='Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ')
const crtMonths='January February March April May June July August September October November December'.split(' ')
// Opaque English C locale snapshot shared by _Gettnames and _Strftime.
// Keep the narrow calendar strings and pointer table in one freeable block.
const timeNames=[...crtWeek.map(s=>s.slice(0,3)),...crtWeek,...crtMonths.map(s=>s.slice(0,3)),
    ...crtMonths,'AM','PM','MM/dd/yy','dddd, MMMM dd, yyyy','HH:mm:ss']
const timeBytes=184+timeNames.reduce((n,s)=>n+s.length+1,0)
function coreTimeNames(view,alloc){
    const base=alloc(timeBytes)
    if(!base)return 0
    let p=base+184
    for(const [i,s] of timeNames.entries()){
        view.setUint32(base+i*4,p,true)
        for(let j=0;j<s.length;j++)view.setUint8(p++,s.charCodeAt(j))
        view.setUint8(p++,0)
    }
    view.setUint32(base+172,0x409,true)
    view.setUint32(base+176,1,true)
    view.setUint32(base+180,0,true)
    return base
}
function coreIsTimeNames(view,base,size){
    if(!(size>=timeBytes)||base<=0||base>view.byteLength-timeBytes)return false
    let p=base+184
    for(const [i,s] of timeNames.entries()){
        if(view.getUint32(base+i*4,true)!==p)return false
        for(let j=0;j<s.length;j++)if(view.getUint8(p++)!==s.charCodeAt(j))return false
        if(view.getUint8(p++))return false
    }
    return view.getUint32(base+172,true)===0x409&&view.getUint32(base+176,true)===1
}
function coreCalendarNames(months){
    return (months?crtMonths:crtWeek).map(s=>':'+s.slice(0,3)+':'+s).join('')
}
function coreStrftime(guest,out,capacity,format,fields,errno){
    const invalid=()=>{errno(22);return 0}
    if(!out||!capacity||out>guest.length-capacity||!format||format>=guest.length)return invalid()
    const [sec,min,hour,day,month,year,weekday,yday]=fields
    if(!coreAsciiTime(fields)||yday<0||yday>365)return invalid()
    const full=year+1900
    let used=0
    for(let i=format;i<guest.length;i++){
        let part=String.fromCharCode(guest[i])
        if(!guest[i]){guest[out+used]=0;return used}
        if(part==='%'){
            const short=guest[++i]===35
            if(short)i++
            const num=(n,width=2)=>String(n).padStart(short?1:width,'0')
            const date=()=>short?crtWeek[weekday]+', '+crtMonths[month]+' '+day+', '+full:
                num(month+1)+'/'+num(day)+'/'+num(full%100)
            const clock=()=>[hour,min,sec].map(n=>String(n).padStart(2,'0')).join(':')
            switch(String.fromCharCode(guest[i])){
            case '%':part='%';break
            case 'a':part=crtWeek[weekday].slice(0,3);break
            case 'A':part=crtWeek[weekday];break
            case 'b':part=crtMonths[month].slice(0,3);break
            case 'B':part=crtMonths[month];break
            case 'c':part=date()+' '+clock();break
            case 'x':part=date();break
            case 'X':part=clock();break
            case 'd':part=num(day);break
            case 'H':part=num(hour);break
            case 'I':part=num(hour%12||12);break
            case 'j':part=num(yday+1,3);break
            case 'm':part=num(month+1);break
            case 'M':part=num(min);break
            case 'p':part=hour<12?'AM':'PM';break
            case 'S':part=num(sec);break
            case 'U':part=num(Math.floor((yday+7-weekday)/7));break
            case 'W':part=num(Math.floor((yday+7-(weekday+6)%7)/7));break
            case 'w':part=String(weekday);break
            case 'y':part=num(full%100);break
            case 'Y':part=String(full);break
            default:guest[out]=0;return invalid()
            }
        }
        if(used+part.length>=capacity){guest[out]=0;return 0}
        for(let j=0;j<part.length;j++)guest[out+used++]=part.charCodeAt(j)
    }
    guest[out]=0
    return invalid()
}

function coreCrtErrorText(code){
    return ({0:'No error',1:'Operation not permitted',2:'No such file or directory',3:'No such process',
        4:'Interrupted function call',5:'Input/output error',6:'No such device or address',
        7:'Arg list too long',8:'Exec format error',9:'Bad file descriptor',10:'No child processes',
        11:'Resource temporarily unavailable',12:'Not enough space',13:'Permission denied',14:'Bad address',
        16:'Resource device',17:'File exists',18:'Improper link',19:'No such device',20:'Not a directory',
        21:'Is a directory',22:'Invalid argument',23:'Too many open files in system',24:'Too many open files',
        25:'Inappropriate I/O control operation',27:'File too large',28:'No space left on device',
        29:'Invalid seek',30:'Read-only file system',31:'Too many links',32:'Broken pipe',
        33:'Domain error',34:'Result too large',36:'Resource deadlock avoided',38:'Filename too long',
        39:'No locks available',40:'Function not implemented',41:'Directory not empty',
        42:'Illegal byte sequence'}[code]??'Unknown error')
}

// VC71 data exports are addresses of guest objects, never import trampolines.
// Keep the two zone buffers stable when the guest refreshes TZ.
function coreCrtGlobals(guest,base,put){
    if(!Number.isInteger(base)||base<=0||base%4||base>guest.length-2048)
        throw Error('invalid CRT data area')
    const count=43,names=base+32,list=names+128
    const slots={_timezone:base,_daylight:base+4,_tzname:base+8,_sys_nerr:base+16,_sys_errlist:list,_HUGE:base+24}
    put(slots._HUGE,0)
    put(slots._HUGE+4,0x7ff00000)
    put(slots._sys_nerr,count)
    const encoder=new TextEncoder()
    let next=list+4*(count+1)
    for(let i=0;i<=count;i++){
        const bytes=encoder.encode(coreCrtErrorText(i)+'\0')
        if(next+bytes.length>base+2048)throw Error('CRT error table overflow')
        put(list+4*i,next)
        guest.set(bytes,next)
        next+=bytes.length
    }
    function update(tz,year=new Date().getFullYear()){
        const fixed=coreZoneOffset(tz)
        let standard=tz.slice(0,3),summer='',offset=fixed
        if(fixed==null){
            // Same January/July approximation used by coreLocalCalendar.
            const dates=[new Date(year,0,1),new Date(year,6,1)]
            dates.sort((a,b)=>b.getTimezoneOffset()-a.getTimezoneOffset())
            offset=dates[0].getTimezoneOffset()*60
            const format=new Intl.DateTimeFormat('en-US',{timeZoneName:'short'})
            const name=date=>format.formatToParts(date).find(p=>p.type==='timeZoneName').value
            standard=name(dates[0])
            if(dates[1].getTimezoneOffset()*60!==offset)summer=name(dates[1])
        }
        put(slots._timezone,offset)
        put(slots._daylight,+!!summer)
        for(const [i,label] of [standard,summer].entries()){
            const ptr=names+64*i
            guest.fill(0,ptr,ptr+64)
            guest.set(encoder.encode(label).subarray(0,63),ptr)
            put(slots._tzname+i*4,ptr)
        }
        return fixed
    }
    return {slots,update}
}

// Guest-only CRT worker and numbered lock state. Wait predicates run before
// the scheduler restores the waiter's TEB, so use the supplied guest ID.
function coreCrtThreads(threads,handles,next,put,valid,error){
    function begin(extended,entry,size,arg,flags,out,security){
        const fail=code=>{error(code);return extended?0:0xffffffff}
        if(!valid(entry,1)||security||flags&~0x10004||out&&!valid(out,4))return fail(22)
        const task=threads.create(entry,arg,size,!!(flags&4))
        if(!task)return fail(11)
        const handle=next()
        if(!extended)task.crtAutoClose=true
        handles.set(handle,task)
        if(out)put(out,task.id)
        return handle
    }
    function lock(number){
        const key='crt.lock.'+number
        function acquire(id){
            const state=handles.get(key)
            if(!state)handles.set(key,{owner:id,depth:1})
            else if(state.owner===id)state.depth++
            else return
            return 0
        }
        if(acquire(threads.id)===undefined)threads.block(acquire)
    }
    function unlock(number){
        const key='crt.lock.'+number,state=handles.get(key)
        if(state?.owner!==threads.id){error(1);return}
        if(!--state.depth)handles.delete(key)
    }
    function exit(id){
        for(const [key,state] of handles){
            if(typeof key==='string'&&key.startsWith('crt.lock.')&&state.owner===id)
                handles.delete(key)
            if(state?.kind==='thread'&&state.id===id&&state.crtAutoClose)handles.delete(key)
        }
    }
    return {begin,lock,unlock,exit}
}

// Pop before invoking the guest so callbacks registered during teardown
// run before older entries. Never keep a JS frame across a guest return.
function coreCrtExit(callbacks,invoke,handles,flush,done){
    function advance(){
        while(callbacks.length){
            const pc=callbacks.pop()
            if(pc)return invoke(pc,[],advance,true)
        }
        for(const h of handles.values())if(h?.stream)flush(h)
        done()
    }
    advance()
}

// VC71 x86 exception: vptr, ANSI message, ownership flag. The guest sees
// callable slots rather than host pointers. No RTTI or native unwinder.
function coreCrtExceptions(guest,base,get,put,alloc,release,whatPC,deletePC){
    const fallback=base+32,handler=base+64
    function valid(p,n){
        if(!p||p>guest.length-n)throw Error('invalid CRT object')
        return p
    }
    function initialize(){
        valid(base,68)
        guest.fill(0,base,base+68)
        for(let i=0;i<3;i++){
            put(base+8*i,deletePC+16*i)
            if(i!==2)put(base+8*i+4,whatPC)
        }
        guest.set(new TextEncoder().encode('Unknown exception\0'),fallback)
    }
    function construct(self,kind,message,owned){
        valid(self,12)
        if(owned && message){
            const end=guest.indexOf(0,valid(message,1))
            if(end<0)throw Error('unterminated CRT message')
            const dest=alloc(end-message+1)
            if(dest)guest.copyWithin(dest,message,end+1)
            message=dest
        }
        put(self,base+8*kind)
        put(self+4,message)
        put(self+8,owned)
        return self
    }
    function copy(self,kind,src){
        valid(src,12)
        return construct(self,kind,get(src+4),get(src+8))
    }
    function destroy(self,kind){
        valid(self,kind===2?8:12)
        const p=get(self+4)
        if(p && (kind===2||get(self+8)))release(p)
        put(self,kind===2?base+16:base)
    }
    function deleting(self,kind,flags){
        if(flags&2){
            if(kind===2)throw Error('unsupported type_info array')
            const start=valid(self-4,4),length=get(start)
            valid(self,12*length)
            for(let i=length;i>0;i--)destroy(self+12*(i-1),kind)
            if(flags&1)release(start)
            return start
        }
        destroy(self,kind)
        if(flags&1)release(self)
        return self
    }
    return {initialize,construct,copy,destroy,deleting,
        indirect(self,ref){return construct(self,0,get(valid(ref,4)),1)},
        what(self){return get(valid(self,12)+4)||fallback},
        exchange(fn){const previous=get(handler);put(handler,fn);return previous},
        current(){return get(handler)}}
}

// A lookahead never commits the first byte after the field. The file adapter
// also restores the physical cursor after a speculative CRLF read.
function coreScan(guest,view,fmt,arg,read,tell,seek,error){
    let assigned=0,next=2,used=0,look,after
    function peek(){
        if(look===undefined){
            const pos=tell()
            look=read()
            after=tell()
            seek(pos)
        }
        return look
    }
    function take(){
        const ch=peek()
        if(ch>=0){seek(after);used++;look=undefined}
        return ch
    }
    function space(ch){return ch===32||ch>=9&&ch<=13}
    function skipSpace(){while(space(peek()))take()}
    function output(size){
        const ptr=arg(next++)
        if(!ptr||ptr>guest.length-size){error(22);return 0}
        return ptr
    }
    for(let i=0;i<fmt.length;){
        if(space(fmt.charCodeAt(i))){skipSpace();i++;continue}
        if(fmt[i]!=='%'||fmt[i+1]==='%'){
            if(fmt[i]==='%')i++
            if(peek()<0)return assigned||-1
            if(peek()!==fmt.charCodeAt(i++))break
            take();continue
        }
        const spec=/^%(\*?)(\d*)(I64|ll|[hl]?)([sdiuoxXpcnfeEgG\[])/.exec(fmt.slice(i))
        if(!spec)throw Error('unsupported scanf '+fmt)
        const [,skip,num,len,raw]=spec,type=raw.toLowerCase()
        i+=spec[0].length
        const width=Number(num)||(type==='c'?1:Infinity),start=used
        let set,negate=false
        if(type==='['){
            set=new Set()
            if(fmt[i]==='^'){negate=true;i++}
            if(fmt[i]===']')set.add(fmt.charCodeAt(i++))
            while(i<fmt.length&&fmt[i]!==']'){
                const lo=fmt.charCodeAt(i++)
                if(fmt[i]==='-'&&i+1<fmt.length&&fmt[i+1]!==']'){
                    const hi=fmt.charCodeAt(i+1)
                    for(let j=Math.min(lo,hi);j<=Math.max(lo,hi);j++)set.add(j)
                    i+=2
                }else set.add(lo)
            }
            if(fmt[i++]!==']')throw Error('unterminated scanf scanset')
        }
        if(!'c[n'.includes(type))skipSpace()
        if(type!=='n'&&peek()<0)return assigned||-1
        if('sc['.includes(type)){
            if(len==='l')throw Error('unsupported wide scanf field')
            const bytes=[]
            let n=0
            while(n<width&&peek()>=0){
                if(type==='s'&&space(peek())||set&&set.has(peek())===negate)break
                if(!skip)bytes.push(peek())
                take();n++
            }
            if(!n)break
            if(!skip){
                if(type!=='c')bytes.push(0)
                const ptr=output(bytes.length)
                if(!ptr)return assigned||-1
                guest.set(bytes,ptr);assigned++
            }
            continue
        }
        const float='feg'.includes(type),begin=used
        const ch=()=>used-begin<width&&peek()>=0?String.fromCharCode(peek()):''
        let value=start
        if(type!=='n'){
            const sign=ch()==='-'?-1:1
            if(ch()==='+'||ch()==='-')take()
            if(float){
                let digits=''
                while(/\d/.test(ch()))digits+=String.fromCharCode(take())
                if(ch()==='.'){
                    take();digits+='.'
                    while(/\d/.test(ch()))digits+=String.fromCharCode(take())
                }
                if(!/\d/.test(digits))break
                if(/[eE]/.test(ch())){
                    take();digits+='e'
                    if(/[+-]/.test(ch()))digits+=String.fromCharCode(take())
                    if(!/\d/.test(ch()))break
                    while(/\d/.test(ch()))digits+=String.fromCharCode(take())
                }
                value=sign*Number(digits)
            }else{
                let base='xp'.includes(type)?16:type==='o'?8:10,n=0,v=0n
                if('ixp'.includes(type)&&ch()==='0'){
                    take();n++
                    if(/[xX]/.test(ch())){take();base=16;n=0}
                    else if(type==='i')base=8
                }
                for(;;){
                    const digit=parseInt(ch(),base)
                    if(!Number.isFinite(digit))break
                    v=BigInt.asUintN(64,v*BigInt(base)+BigInt(digit))
                    take();n++
                }
                if(!n)break
                value=sign<0?-v:v
            }
        }
        if(skip)continue
        const size=float?(len==='l'?8:4):len==='h'?2:len==='ll'||len==='I64'?8:4
        const dest=output(size)
        if(!dest)return assigned||-1
        if(float)view[size===8?'setFloat64':'setFloat32'](dest,value,true)
        else if(size===8)view.setBigUint64(dest,BigInt(value),true)
        else view[size===2?'setUint16':'setUint32'](dest,Number(BigInt.asUintN(32,BigInt(value))),true)
        if(type!=='n')assigned++
    }
    return assigned
}

function coreReadByte(fs,h){
    if(h.pushback){
        const {byte,resume}=h.pushback
        delete h.pushback
        h.pos=resume
        return byte
    }
    const byte=fs.readByte(h)
    if(!h.text)return byte
    if(byte===26){h.pos--;return -1}
    if(byte!==13)return byte
    const next=fs.readByte(h)
    if(next===10)return 10
    if(next>=0)h.pos--
    return 13
}

function coreStreamMode(h,mode,error){
    if(!h?.stream){error(9);return -1}
    if(mode!==0x4000&&mode!==0x8000){error(22);return -1}
    const old=h.text?0x4000:0x8000
    h.text=mode===0x4000
    return old
}

// _tempnam returns an allocated candidate, without creating a guest file.
function coreTempName(state,tmp,dir,prefix,exists,occupied,error){
    const fail=code=>{error(code);return null}
    if(/[\\/:*?"<>|]/.test(prefix))return fail(22)
    const base=[tmp,dir,'\\',state.cwd].find(p=>p&&exists(p))
    if(!base)return fail(2)
    const stem=base.replace(/[\\/]+$/,'')+'\\'+prefix
    if(stem.length+6>=260)return fail(34)
    for(let i=0;i<1000000;i++){
        const id=state.temp=((state.temp||0)+1)%1000000
        const name=stem+String(id).padStart(6,'0')
        if(!occupied(name))return name
    }
    return fail(17)
}

// One byte of pushback belongs to the stream, never to its backing file.
// Remember the physical resume position across text-mode CRLF translation.
function coreUngetByte(fs,h,value,error){
    if(!h?.stream){error(9);return -1}
    if(!h.pos||h.pushback||(value|0)===-1)return -1
    const resume=h.pos,byte=value&255
    let pos=resume-1
    if(h.text&&pos&&byte===10){
        h.pos=pos-1
        if(fs.readByte(h)===13&&fs.readByte(h)===10)pos--
    }
    h.pushback={byte,resume}
    h.pos=pos
    h.eof=false
    return byte
}

function coreStreamBytes(fs,h,n,bytes,out){
    let i=0
    if(n&&h.pushback)bytes[out+i++]=coreReadByte(fs,h)
    if(!h.text)return i===n?i:i+fs.readInto(h,n-i,bytes,out+i)
    while(i<n){
        const byte=coreReadByte(fs,h)
        if(byte<0)break
        bytes[out+i++]=byte
    }
    return i
}

function coreGetByte(fs,h,error){
    if(!h?.stream){error(9);return -1}
    const byte=coreReadByte(fs,h)
    if(byte<0)h.eof=true
    return byte
}

function coreGetLine(fs,h,guest,out,count,error){
    if(!h?.stream){error(9);return 0}
    if((count|0)<=0||!out||out>guest.length-count){error(22);return 0}
    let i=0
    while(i<count-1){
        const byte=coreGetByte(fs,h,error)
        if(byte<0)break
        guest[out+i++]=byte
        if(byte===10)break
    }
    if(!i&&count!==1)return 0
    guest[out+i]=0
    return out
}

function coreWideStream(api,fs,h,guest,value,error){
    if(!h?.stream){error(9);return 0xffff}
    const unit=value&65535
    if(api==='fputwc')
        return coreStreamWrite(fs,h,Uint8Array.of(unit,unit>>8),error,guest,false)?unit:0xffff
    if(api==='ungetwc'){
        if(h.pos<2||unit===0xffff||h.pushback)return 0xffff
        const before=h.pos
        h.pos-=2
        const lo=fs.readByte(h),hi=fs.readByte(h)
        if(lo>=0&&hi>=0&&(lo|(hi<<8))===unit){h.pos=before-2;h.eof=false;return unit}
        h.pos=before
        return 0xffff
    }
    const lo=h.pushback?coreReadByte(fs,h):fs.readByte(h)
    if(lo<0){h.eof=true;return 0xffff}
    const hi=fs.readByte(h)
    if(hi<0){h.eof=true;return 0xffff}
    return lo|(hi<<8)
}

function coreStreamPosition(api,fs,h,guest,view,arg,origin,error){
    if(!h?.stream){error(9);return -1}
    if(api==='ftell'){
        const position=(h.append&&h.pending?h.f.size:h.pos)+(h.pending||0)
        if(position>0x7fffffff){error(22);return -1}
        return position
    }
    if(api==='fgetpos'||api==='fsetpos'){
        if(!arg||arg>guest.length-8){error(22);return -1}
    }
    if(!coreDrain(fs,h,guest,error))return -1
    switch(api){
    case 'rewind':
        h.pos=0;h.eof=h.error=false
        delete h.pushback
        return 0
    case 'fgetpos':
        view.setBigInt64(arg,BigInt(h.pos),true)
        return 0
    case 'fsetpos':
        return coreCrtPosition(h,view.getBigInt64(arg,true),0,false,error)<0?-1:0
    case 'fseek':
        // Preserve the guest CRT's errno on a negative resulting offset.
        if(origin>2){error(22);return -1}
        return coreCrtPosition(h,BigInt(arg|0),origin,true,()=>{})<0?-1:0
    default:throw Error(api)
    }
}

// Keep the file object shared across handles. Append resolves EOF again
// inside writeRaw because another stream may grow the file before flush.
function coreOpenStream(fs,path,mode,fmode,recordings,mappings,error,canOpen){
    const fail=code=>{error(code);return null}
    if(!/^[raw]/.test(mode)||!path)return fail(22)
    const file=fs.stat(path),append=mode[0]==='a',truncate=mode[0]==='w'
    const writeDenied=mode[0]==='r'&&!mode.includes('+')
    if((file?.readOnly&&!writeDenied)||recordings.has(file)||truncate&&mappings.active(file))return fail(13)
    const access=mode.includes('+')?0xc0000000:writeDenied?0x80000000:0x40000000
    if(canOpen&&!canOpen(file,access,3))return fail(13)
    const h=fs.open(path,truncate?2:append?4:3)
    if(!h)return fail(2)
    if(append)h.pos=h.f.size
    h.stream=true
    h.access=access
    h.share=3
    h.append=append
    h.writeDenied=writeDenied
    h.text=!mode.includes('b')&&(mode.includes('t')||fmode!==0x8000)
    return h
}

// VC byte operations on the guest arena. Wasm fast imports keep their own
// implementations, so exercise this dispatch independently of the fast path.
function coreByteOperation(guest,api,a,b,count){
    switch(api){
    case 'strlen':return guest.indexOf(0,a)-a
    case 'memcpy':case 'memmove':
        guest.copyWithin(a,b,b+count)
        return a
    case 'memset':
        guest.fill(b,a,a+count)
        return a
    case 'memcmp':
        for(let i=0;i<count;i++){
            const diff=guest[a+i]-guest[b+i]
            if(diff)return diff
        }
        return 0
    case 'memchr':{
        const i=guest.subarray(a,a+count).indexOf(b&255)
        return i<0?0:a+i
    }
    default:throw Error('unexpected guest byte operation '+api)
    }
}
// End RecompCore
// RecompCore: avi
// Video for Windows, single uncompressed DIB stream on a bounded guest volume.
// Keep a complete RIFF and idx1 after each write so readers never need a host codec.
function coreAvi({guest,view,get,put,str,video,release,open,commit,close,limit}){
    const unsupported=0x80044065,badFormat=0x80044066,badFlags=0x80044069
    const badParam=0x8004406a,badSize=0x8004406b,badHandle=0x8004406c
    const fileWrite=0x8004406e,fileOpen=0x8004406f,noCodec=0x80044071
    const vids=0x73646976,dib=0x20424944
    const valid=(p,n)=>p>0&&p<=guest.length-n
    const state=p=>video.objects.get(p)?.avi
    let refs=0
    function object(type,names,widths,record,run,dispose){
        const ptr=video.object(type,('QueryInterface AddRef Release '+names).split(' '),[3,1,1,...widths],run)
        Object.assign(video.objects.get(ptr),{avi:record,dispose(){try{dispose()}finally{release(ptr)}}})
        return ptr
    }
    function createFile(out,path,mode,cls){
        if(!refs||!valid(out,4)||!valid(path,1))return badParam
        if(cls||!(mode&0x1000)||![1,2].includes(mode&3)||mode&~0x1073)return unsupported
        let name
        try{name=str(path)}catch{return badParam}
        if(!name)return badParam
        const file=open(name)
        if(!file)return fileOpen
        const record={file}
        const id=object('IAVIFile','Info GetStream CreateStream WriteData ReadData EndRecord DeleteStream',
            [3,4,3,4,4,1,3],record,(i,...args)=>i===5?createStream(id,...args,true):unsupported,()=>close(file))
        put(out,id)
        return 0
    }
    function createStream(id,out,info,wide=false){
        const owner=state(id)
        if(!owner?.file)return badHandle
        if(!valid(out,4)||!valid(info,wide?204:140))return badParam
        if(owner.stream||get(info)!==vids||get(info+28)||get(info+32)||get(info+48))return unsupported
        const scale=get(info+20),rate=get(info+24),width=get(info+60),height=get(info+64)
        if(!scale||!rate||!width||!height||width>32767||height>32767||
           get(info+52)||get(info+56)||1e6*scale/rate>0xffffffff)return badFormat
        const stream={owner,scale,rate,width,height,count:0}
        const ptr=object('IAVIStream','Create Info FindSample ReadFormat SetFormat Read Write Delete ReadData WriteData SetInfo',
            [3,3,3,4,4,7,8,3,4,4,3],stream,(i,...args)=>{
                if(i===7)return format(ptr,...args)
                if(i===9)return write(ptr,...args)
                return i===5?-1:unsupported
            },()=>video.drop(id))
        video.retain(id)
        owner.stream=ptr
        put(out,ptr)
        return 0
    }
    function options(hwnd,flags,n,streams,opts){
        if(n!==1||!valid(streams,4)||!state(get(streams))?.owner||!valid(opts,4))return 0
        const p=get(opts)
        if(!valid(p,44)||get(p+24)||get(p+32))return 0
        // Deterministic headless selection. Never claim to have run a UI.
        guest.fill(0,p,p+44)
        put(p,vids);put(p+4,dib);put(p+12,0xffffffff);put(p+20,8)
        return 1
    }
    function compressed(out,ptr,opt,cls){
        if(!state(ptr)?.owner)return badHandle
        if(!valid(out,4)||!valid(opt,44))return badParam
        if(cls||get(opt)!==vids||get(opt+4)!==dib||get(opt+24)||get(opt+32))return noCodec
        video.retain(ptr)
        put(out,ptr)
        return 0
    }
    function format(ptr,pos,p,size){
        const s=state(ptr)
        if(!s?.owner)return badHandle
        if(pos||s.count)return unsupported
        if(size!==40||!valid(p,size))return badParam
        const bits=view.getUint16(p+14,true)
        if(get(p)!==40||get(p+4)!==s.width||get(p+8)!==s.height||view.getUint16(p+12,true)!==1||
           ![24,32].includes(bits)||get(p+16)||get(p+32))return badFormat
        const bytes=Math.ceil(s.width*bits/32)*4*s.height
        if(bytes+256>limit||get(p+20)&&get(p+20)!==bytes)return badSize
        const next={...s,bytes,bitmap:guest.slice(p,p+40)}
        if(!store(next))return fileWrite
        Object.assign(s,next)
        return 0
    }
    function store(s,p){
        const {width,height,scale,rate,count,bytes,bitmap,owner:{file}}=s
        const stride=8+bytes,index=224+count*stride,length=index+8+16*count
        if(length>limit)return false
        const data=new Uint8Array(length),v=new DataView(data.buffer)
        const word=(i,x)=>v.setUint32(i,x,true)
        const tag=(i,t)=>{for(let k=0;k<4;k++)data[i+k]=t.charCodeAt(k)}
        tag(0,'RIFF');word(4,length-8);tag(8,'AVI ')
        tag(12,'LIST');word(16,192);tag(20,'hdrl')
        tag(24,'avih');word(28,56)
        word(32,Math.round(1e6*scale/rate));word(36,Math.min(0xffffffff,Math.ceil(stride*rate/scale)))
        word(44,16);word(48,count);word(56,1);word(60,bytes);word(64,width);word(68,height)
        tag(88,'LIST');word(92,116);tag(96,'strl')
        tag(100,'strh');word(104,56);word(108,vids);word(112,dib)
        word(128,scale);word(132,rate);word(140,count);word(144,bytes);word(148,0xffffffff)
        word(160,width+65536*height)
        tag(164,'strf');word(168,40);data.set(bitmap,172);word(192,bytes)
        tag(212,'LIST');word(216,index-220);tag(220,'movi')
        if(count){
            const at=index-stride
            if(file.f.size!==232+(count-1)*(stride+16))return false
            data.set(file.f.data.subarray(224,at),224)
            tag(at,'00db');word(at+4,bytes);data.set(guest.subarray(p,p+bytes),at+8)
        }
        tag(index,'idx1');word(index+4,count*16)
        for(let i=0;i<count;i++){
            const off=index+8+16*i
            tag(off,'00db');word(off+4,16);word(off+8,4+i*stride);word(off+12,bytes)
        }
        return commit(file,data)
    }
    function write(ptr,start,n,p,size,flags,samples,written){
        const s=state(ptr)
        if(!s?.owner)return badHandle
        if(!s.bitmap)return badFormat
        if(n!==1||start!==s.count&&start!==0xffffffff)return unsupported
        if(flags&~16)return badFlags
        if(size!==s.bytes)return badSize
        if(!valid(p,size)||samples&&!valid(samples,4)||written&&!valid(written,4))return badParam
        if(!store({...s,count:s.count+1},p))return fileWrite
        s.count++
        if(samples)put(samples,1)
        if(written)put(written,size)
        return 0
    }
    return {init(){refs++},exit(){if(refs)refs--},createFile,createStream,options,compressed,format,write}
}
// End RecompCore

// RecompCore: win32
function coreFileTime(ms) {
    return (BigInt(ms) + 11644473600000n) * 10000n
}
function coreSeek32(file, distance, origin) {
    const pos = (origin===2 ? file.f.size : origin===1 ? file.pos : 0) + (distance|0)
    if(pos<0) throw Error('negative seek')
    return pos
}
function coreDigit(c) { return +(c>=48 && c<=57) }
// C-locale subset of the MSVCRT wide classification masks.
function coreWideClass(api,word){
    const c=word&65535
    if(c>=128)return 0
    const alpha=c>=65&&c<=90?1:c>=97&&c<=122?2:0
    switch(api){
    case 'iswalpha':return alpha?0x100|alpha:0
    case 'iswdigit':return coreDigit(c)*4
    case 'iswspace':return coreSpace(c)*8
    case 'iswpunct':return c>=33&&c<=126&&!alpha&&!coreDigit(c)?16:0
    default:throw Error('unknown wide class '+api)
    }
}

function coreStreamRead(guest,stream,out,size,count,read,error){
    if(!size||!count)return 0
    if(!stream?.stream||!stream.f){error(9);return 0}
    const bytes=size*count
    if(!coreGuestRange(guest,out,bytes)){stream.error=true;error(22);return 0}
    const got=read(stream,bytes,guest,out)
    if(got<bytes)stream.eof=true
    return Math.floor(got/size)
}

function coreSpace(c) { return +(c===32 || c>=9 && c<=13) }

// Slot identity belongs to the process. Values belong to the current thread.
class CoreTLS {
    constructor(thread,error){this.thread=thread;this.error=error;this.slots=new Map()}
    alloc(){
        for(let i=0;i<1088;i++)if(!this.slots.has(i)){
            this.slots.set(i,new Map())
            return i
        }
        this.error(8)
        return 0xffffffff
    }
    invalid(){this.error(87);return 0}
    free(i){return this.slots.delete(i)?1:this.invalid()}
    get(i){
        if(!this.slots.has(i))return this.invalid()
        this.error(0)
        return this.slots.get(i).get(this.thread())??0
    }
    set(i,value){
        if(!this.slots.has(i))return this.invalid()
        this.slots.get(i).set(this.thread(),value)
        return 1
    }
    exit(id){for(const slot of this.slots.values())slot.delete(id)}
}

// Guest RTL_CRITICAL_SECTION layout, shared by all cooperative threads.
// A blocked caller acquires only when the scheduler restores that caller.
function coreCriticalSection(api,address,guest,get,put,threads){
    if(!coreGuestRange(guest,address,24))throw Error('invalid critical section')
    if(api==='InitializeCriticalSection'){
        guest.fill(0,address,address+24)
        put(address+4,-1)
        return 0
    }
    if(api==='DeleteCriticalSection')return 0 // no host allocation
    const depth=get(address+8),owner=get(address+12)
    if(api==='LeaveCriticalSection'){
        if(!depth||owner!==threads.id)throw Error('unbalanced critical section')
        put(address+4,get(address+4)-1)
        put(address+8,depth-1)
        if(depth===1)put(address+12,0)
        return 0
    }
    if(api!=='EnterCriticalSection'&&api!=='TryEnterCriticalSection')throw Error(api)
    if(depth&&owner!==threads.id){
        if(api==='EnterCriticalSection')threads.block(id=>{
            if(get(address+8))return
            put(address+4,0);put(address+8,1);put(address+12,id)
            return 1
        })
        return 0
    }
    put(address+4,get(address+4)+1)
    put(address+8,depth+1)
    put(address+12,threads.id)
    return 1
}

function coreSignalSync(api,h,threads,count,previous,view){
    if(api==='SetEvent'||api==='ResetEvent'){
        if(h?.kind!=='CreateEventA')return 6
        h.signaled=api==='SetEvent'
        if(!h.signaled)return 0
    }else if(api==='ReleaseMutex'){
        if(h?.kind!=='CreateMutexA')return 6
        if(!h.locked||h.owner!==threads.id)return 288
        if(--h.locked)return 0
        h.owner=0
    }else if(api==='ReleaseSemaphore'){
        const error=coreReleaseSemaphore(h,count,previous,view)
        if(error)return error
    }else throw Error(api)
    threads.notify(h)
    return 0
}

function coreReleaseSemaphore(h,n,previous=0,view){
    if(h?.kind!=='CreateSemaphoreA')return 6
    if((n|0)<=0)return 87
    if(h.count+n>h.max)return 298
    if(previous){
        if(!view||!coreGuestRange(view,previous,4))return 998
        view.setUint32(previous,h.count,true)
    }
    h.count+=n
    return 0
}

function coreThreadExit(handles,id){
    for(const h of handles.values()){
        if(h?.kind==='CreateMutexA' && h.owner===id && h.locked){
            h.locked=h.owner=0
            h.abandoned=true
        }
    }
}

// A null high pointer selects the signed 32-bit distance form.
function coreSeek(file,low,high,origin){
    if(!file?.f)return {error:6}
    if(![0,1,2].includes(origin))return {error:87}
    const base=origin===2?file.f.size:origin===1?file.pos:0
    const distance=high==null?(low|0):(high|0)*4294967296+(low>>>0)
    if(!Number.isSafeInteger(distance))return {error:87}
    const pos=base+distance
    if(pos<0)return {error:131}
    if(!Number.isSafeInteger(pos) || (high==null && pos>0xffffffff))return {error:87}
    return {pos}
}

// The optional high word is both input and output. Validate it before any
// mutation, including when the low word happens to equal INVALID_SET_FILE_POINTER.
function coreSetFilePointer(file,low,highPtr,origin,view,error){
    const fail=code=>{error(code);return 0xffffffff}
    if(!file?.f)return fail(6)
    if(highPtr && (highPtr<0||highPtr+4>view.byteLength))return fail(998)
    const high=highPtr?view.getUint32(highPtr,true):null
    const result=coreSeek(file,low,high,origin)
    if(result.error)return fail(result.error)
    if(highPtr)view.setUint32(highPtr,Math.floor(result.pos/4294967296),true)
    file.pos=result.pos
    const value=result.pos>>>0
    if(value===0xffffffff)error(0)
    return value
}

function coreRegString(bytes,type,data,size,{get,put,guest}){
    if(data&&!size)return 87
    if(type&&!coreGuestRange(guest,type,4)||size&&!coreGuestRange(guest,size,4))return 998
    const required=bytes.length+1,capacity=size&&get(size)
    if(data&&capacity>=required&&!coreGuestRange(guest,data,required))return 998
    if(type)put(type,1)
    if(size)put(size,required)
    if(data){
        if(capacity<required)return 234
        guest.set(bytes,data)
        guest[data+bytes.length]=0
    }
    return 0
}

// Process-local ANSI HKCU. Handles store paths so restoring a checkpoint
// never depends on object identity between the key and handle tables.
function coreUserRegistry(guest,{handles,next,put,get}){
    const root=0x80000001,keys=new Map()
    const owns=id=>id===root||handles.get(id)?.userKey!==undefined
    function name(p,limit){
        if(!p)return ''
        if(!coreGuestRange(guest,p,1))return null
        const bytes=guest.subarray(p,p+limit+1),end=bytes.indexOf(0)
        if(end<0)return null
        return String.fromCharCode(...bytes.subarray(0,end)).replace(/[A-Z]/g,c=>c.toLowerCase())
    }
    function open(parent,path,access,out,create=false,disposition=0){
        if(!owns(parent))return 6
        if(!out)return 87
        if(!coreGuestRange(guest,out,4)||disposition&&!coreGuestRange(guest,disposition,4))return 998
        const sub=name(path,16383)
        if(sub===null)return 998
        const parts=sub.split('\\').filter(Boolean)
        if(parts.some(x=>x.length>255))return 87
        let key=parent===root?'':handles.get(parent).userKey
        const chain=[]
        for(const part of parts){
            key=key?key+'\\'+part:part
            chain.push(key)
        }
        if(!key){
            if(create)return 87
            put(out,root)
            return 0
        }
        if(key.split('\\').length>512)return 87
        const exists=keys.has(key)
        if(!create&&!exists)return 2
        if(create&&!exists){
            if(parent!==root&&!(handles.get(parent).access&4))return 5
            if(chain.filter(k=>!keys.has(k)).length>32)return 87
            for(const k of chain)if(!keys.has(k))keys.set(k,new Map())
        }
        const id=next()
        handles.set(id,{userKey:key,access})
        put(out,id)
        if(disposition)put(disposition,exists?2:1)
        return 0
    }
    function set(id,p,reserved,type,data,size){
        const h=handles.get(id),values=keys.get(h?.userKey)
        if(!values)return 6
        if(!(h.access&2))return 5
        if(reserved||![1,3,4].includes(type)||type===4&&size!==4)return 87
        const key=name(p,16383)
        if(key===null||size&&!coreGuestRange(guest,data,size))return 998
        const bytes=new Uint8Array(size+(type===1&&(!size||guest[data+size-1]!==0)?1:0))
        bytes.set(guest.subarray(data,data+size))
        values.set(key,{type,bytes})
        return 0
    }
    function query(id,p,reserved,type,data,size){
        const h=handles.get(id),values=keys.get(h?.userKey)
        if(!values)return 6
        if(!(h.access&1))return 5
        if(reserved||data&&!size)return 87
        const key=name(p,16383)
        if(key===null)return 998
        const value=values.get(key)
        if(!value)return 2
        if(type&&!coreGuestRange(guest,type,4)||size&&!coreGuestRange(guest,size,4))return 998
        const n=value.bytes.length,capacity=size&&get(size)
        if(data&&capacity>=n&&!coreGuestRange(guest,data,n))return 998
        if(type)put(type,value.type)
        if(size)put(size,n)
        if(data){
            if(capacity<n)return 234
            guest.set(value.bytes,data)
        }
        return 0
    }
    function close(id){
        if(!owns(id))return 6
        if(id!==root)handles.delete(id)
        return 0
    }
    return {keys,owns,open,set,query,close}
}

class CoreApartments {
    constructor(){this.threads=new Map()}
    init(id,flags){
        if(flags&~14)return 0x80070057
        const mode=flags&2, prior=this.threads.get(id)
        if(prior){
            if(prior.mode!==mode)return 0x80010106
            prior.refs++
            return 1
        }
        this.threads.set(id,{mode,refs:1})
        return 0
    }
    uninit(id){
        const prior=this.threads.get(id)
        if(prior && !--prior.refs)this.threads.delete(id)
    }
    exit(id){this.threads.delete(id)}
}

function coreAllocBstr(guest,alloc,src,chars){
    if(!Number.isInteger(chars)||chars>0x7ffffffc||chars<0)return 0
    const n=chars*2
    if(n+6>guest.length||src<0||src+n>guest.length)return 0
    let raw
    try{raw=alloc(n+6)}
    catch(e){if(e.message?.startsWith('heap exhausted'))return 0;throw e}
    if(!raw)return 0
    new DataView(guest.buffer,guest.byteOffset,guest.length).setUint32(raw,n,true)
    if(src)guest.copyWithin(raw+4,src,src+n)
    else guest.fill(0,raw+4,raw+4+n)
    guest.fill(0,raw+4+n,raw+6+n)
    return raw+4
}

function validBstr(view,ptr,allocationSize){
    if(ptr<4||ptr+2>view.byteLength)return false
    const n=view.getUint32(ptr-4,true)
    return !(n&1)&&ptr+n+2<=view.byteLength&&(!allocationSize||allocationSize(ptr-4)>=n+6)
        &&view.getUint16(ptr+n,true)===0
}

function coreClearVariant(guest,p,release,interfaces,allocationSize){
    if(!p||p<0||p+16>guest.length)return 0x80070057
    const view=new DataView(guest.buffer,guest.byteOffset,guest.length)
    const type=view.getUint16(p,true),ptr=view.getUint32(p+8,true)
    const byRef=!!(type&0x4000),base=type&0x3fff
    const scalar=[0,1,2,3,4,5,6,7,8,9,10,11,13,14,16,17,18,19,20,21,22,23]
    if(type&0x8000 || !(scalar.includes(base) || byRef && (base===12 || base&0x2000)))
        return 0x80020008
    if(type===8 && ptr && !validBstr(view,ptr,allocationSize))return 0x80070057
    const owned=(type===9||type===13)&&ptr
    if(owned && !interfaces?.has(ptr))return 0x80004002
    // Mark empty before Release, which can re-enter the guest.
    guest.fill(0,p,p+16)
    if(type===8 && ptr)release(ptr-4)
    if(owned)interfaces.drop(ptr)
    return 0
}

// Process heap and PAGE_READWRITE regions backed by a consumer's Wasm allocator.
function coreMemory(guest,{alloc,release},error){
    const processHeap=0x100, regions=new Map(), blocks=new Set()
    function fail(code){error(code);return 0}
    function reserve(size){
        if(size>=guest.length)return 0
        try{return alloc(size)}
        catch(e){if(!e?.message?.startsWith('heap exhausted'))throw e;return 0}
    }
    // Wasm linear memory cannot enforce page faults. Track guest commitment
    // per page so recommitting a mixed range preserves live pages only.
    const page=4096
    const pageAccess=(region,i)=>region.protection?.[i]??(region.pages?.[i]===0?0:4)
    function changePages(a,b,commit){
        for(const [base,region] of regions){
            if(a<base||a>=base+region.size)continue
            if(region.mapping)return fail(487)
            if(!b&&a===base&&!commit)b=region.size
            if(!b||b>base+region.size-a)return fail(487)
            // Older checkpoints zeroed reservations eagerly.
            const pages=region.pages??=new Uint8Array(region.size/page).fill(1)
            const first=Math.floor((a-base)/page),end=Math.ceil((a+b-base)/page)
            for(let i=first;i<end;i++){
                if(!commit||!pages[i])guest.fill(0,base+i*page,base+(i+1)*page)
                if(region.protection&&(!commit||!pages[i]))region.protection[i]=commit?4:0
                pages[i]=+commit
            }
            return commit?base+first*page:1
        }
        return fail(487)
    }
    return {
        processHeap,regions,blocks,
        heapAlloc(heap,flags,n){
            if(heap!==processHeap||flags&~9)return fail(87)
            const ptr=reserve(Math.max(1,n))
            if(!ptr)return 0
            if(flags&8)guest.fill(0,ptr,ptr+n)
            blocks.add(ptr)
            return ptr
        },
        heapFree(heap,flags,ptr){
            if(heap!==processHeap||flags&~1||!blocks.delete(ptr))return fail(87)
            release(ptr)
            return 1
        },
        virtualAlloc(a,b,c,d){
            if(!b||d!==4||!c||c&~0x3000)return fail(87)
            if(a)return c===0x1000?changePages(a,b,true):fail(487)
            const size=Math.ceil(b/page)*page
            if(size>guest.length)return fail(8)
            const raw=reserve(size+65535)
            if(!raw)return fail(8)
            const value=Math.ceil(raw/65536)*65536
            if(value+size>guest.length){release(raw);return fail(8)}
            const pages=new Uint8Array(size/page)
            if(c&0x1000)pages.fill(1)
            regions.set(value,{raw,size,pages})
            guest.fill(0,value,value+size)
            return value
        },
        // Anonymous, read-only file mappings. Keep the backing file alive in
        // the checkpoint graph even after both guest handles have been closed.
        fileMappings(handles,next,fs){
            const granule=65536
            function create(id,security,protect,high,low,name){
                const file=handles.get(id)
                if(!file?.f||file.stream)return fail(6)
                if(security||name||protect!==2)return fail(87)
                if(!(file.access&0x90000001))return fail(5)
                const length=file.f.size
                if(!Number.isSafeInteger(length)||length<=0)return fail(1006)
                const maximum=high*4294967296+low
                if(maximum>length)return fail(5)
                const handle=next()
                handles.set(handle,{kind:'fileMapping',source:file.f,maximum:maximum||length})
                return handle
            }
            function map(id,access,high,low,count){
                const mapping=handles.get(id)
                if(mapping?.kind!=='fileMapping')return fail(6)
                if(access!==4)return fail(5)
                if(low%granule)return fail(1132)
                const offset=high*4294967296+low
                if(offset>=mapping.maximum||count>mapping.maximum-offset)return fail(87)
                const bytes=count||mapping.maximum-offset
                const capacity=Math.ceil(bytes/granule)*granule
                const raw=reserve(capacity+granule-1)
                if(!raw)return fail(8)
                const base=Math.ceil(raw/granule)*granule
                try{
                    if(base+capacity>guest.length)return fail(8)
                    // The archive reader uses a per-handle cursor and caps a
                    // single read. A view must not advance the caller's cursor.
                    const cursor={f:mapping.source,pos:offset}
                    for(let at=0;at<bytes;){
                        const n=Math.min(bytes-at,4194304)
                        if(fs.readInto(cursor,n,guest,base+at)!==n)return fail(30)
                        at+=n
                    }
                    guest.fill(0,base+bytes,base+capacity)
                    const size=Math.ceil(bytes/page)*page
                    regions.set(base,{raw,size,mapping,protection:new Uint8Array(size/page).fill(2)})
                    return base
                }catch(e){
                    if(!Number.isInteger(e?.win32Error)||e.win32Error<=0)throw e
                    return fail(e.win32Error)
                }finally{
                    if(!regions.has(base))release(raw)
                }
            }
            function unmap(base){
                const region=regions.get(base)
                if(!region?.mapping)return fail(87)
                regions.delete(base)
                release(region.raw)
                return 1
            }
            function active(file){
                if(!file)return false
                for(const h of handles.values())if(h?.kind==='fileMapping'&&h.source===file)return true
                for(const region of regions.values())if(region.mapping?.source===file)return true
                return false
            }
            return {create,map,unmap,active}
        },
        executable(address){
            for(const [base,region] of regions){
                if(address>=base&&address<base+region.size)
                    return [16,32,64].includes(pageAccess(region,Math.floor((address-base)/page)))
            }
            return false
        },
        // Outside tracked regions only linear memory bounds are known.
        badPointer(address,size,write){
            if(size===0)return 0
            if(!coreGuestRange(guest,address,size))return 1
            for(const [base,region] of regions){
                const lo=Math.max(address,base),hi=Math.min(address+size,base+region.size)
                if(lo>=hi)continue
                for(let i=Math.floor((lo-base)/page);i*page<hi-base;i++){
                    const access=pageAccess(region,i)
                    if(access!==4&&access!==64&&(write||access!==2&&access!==32))return 1
                }
            }
            return 0
        },
        // Private reservations and file views. Other queries can be served by
        // its loader. These attributes do not restrict direct Wasm accesses.
        virtualQuery(address,out,length){
            if(length<28||!coreGuestRange(guest,out,28)||address>=guest.length)return fail(87)
            for(const [base,region] of regions){
                if(address<base||address>=base+region.size)continue
                const first=Math.floor((address-base)/page)
                const access=i=>pageAccess(region,i)
                const protection=access(first)
                let end=first+1
                while(end<region.size/page&&access(end)===protection)end++
                const view=new DataView(guest.buffer,guest.byteOffset+out,28)
                const fields=[base+first*page,base,region.mapping?2:4,(end-first)*page,
                              protection?0x1000:0x2000,protection,region.mapping?0x40000:0x20000]
                fields.forEach((v,i)=>view.setUint32(i*4,v,true))
                return 28
            }
            return fail(487)
        },
        virtualProtect(address,size,protection,old){
            if(!size||!coreGuestRange(guest,old,4)||![1,2,4,16,32,64].includes(protection))return fail(87)
            for(const [base,region] of regions){
                if(address<base||address>=base+region.size)continue
                if(size>base+region.size-address)return fail(487)
                const first=Math.floor((address-base)/page),end=Math.ceil((address-base+size)/page)
                if(region.mapping&&protection!==1&&protection!==2)return fail(5)
                if(region.pages?.subarray(first,end).includes(0))return fail(487)
                const access=region.protection??=(region.pages?region.pages.map(v=>v?4:0):
                    new Uint8Array(region.size/page).fill(4))
                new DataView(guest.buffer,guest.byteOffset+old,4).setUint32(0,access[first],true)
                access.fill(protection,first,end)
                return 1
            }
            return fail(487)
        },
        virtualFree(a,b,c){
            if(c===0x4000)return changePages(a,b,false)
            if(c!==0x8000||b||!regions.has(a)||regions.get(a).mapping)return fail(87)
            release(regions.get(a).raw)
            regions.delete(a)
            return 1
        }
    }
}

// The handles Map is also serialized by the diagnostic checkpoint. Keep all
// object references in that graph so aliases survive a V8 round trip.
function coreOpenSync(handles,next,kind,name,create,error){
    if(name){
        for(const value of handles.values()){
            if(value?.syncName!==name)continue
            if(value.kind!==kind){error(6);return 0}
            const id=next()
            value.refs++
            handles.set(id,value)
            error(183)
            return id
        }
    }
    const object=create()
    if(!object){error(87);return 0}
    const id=next()
    handles.set(id,{...object,kind,syncName:name,refs:1})
    error(0)
    return id
}

function coreCloseSync(handles,id){
    const object=handles.get(id)
    if(!object || object.syncName===undefined)return false
    object.refs--
    return handles.delete(id)
}

// GetFileSize returns the low DWORD, GetFileSizeEx writes a LARGE_INTEGER.
function coreFileSize(file,out,extended,view,error){
    const failed=extended?0:0xffffffff
    if(!file?.f){error(6);return failed}
    const size=file.f.size
    if(!Number.isSafeInteger(size)||size<0){error(534);return failed}
    if(extended&&!out){error(87);return failed}
    if(out && (out<0||out+(extended?8:4)>view.byteLength)){error(998);return failed}
    if(extended){
        view.setBigUint64(out,BigInt(size),true)
        return 1
    }
    if(out)view.setUint32(out,Math.floor(size/4294967296),true)
    const low=size>>>0
    if(low===0xffffffff)error(0)
    return low
}

// SetEndOfFile uses the current offset and never moves the file pointer.
// GENERIC_WRITE, GENERIC_ALL and FILE_WRITE_DATA grant resize access.
function coreSetEndOfFile(file,fs,error){
    const fail=code=>{error(code);return 0}
    if(!file?.f)return fail(6)
    if(!(file.access&0x50000002))return fail(5)
    if(!Number.isSafeInteger(file.pos))return fail(87)
    if(file.pos<0)return fail(131)
    try{
        fs.truncate(file)
    }catch(e){
        if(!Number.isInteger(e?.win32Error)||e.win32Error<=0)throw e
        return fail(e.win32Error)
    }
    return 1
}

// Synchronous guest I/O. The mount owns the file position and storage limits.
// Map only explicit host errors. Unexpected backend failures must stay visible.
// Overlay I/O completes inline. Keep the result in the guest OVERLAPPED so
// callers can query multiple independent offsets without a host-side cache.
function coreOverlappedResult(file,request,out,wait,view,error){
    const fail=code=>{error(code);return 0}
    if(!file?.f||file.stream)return fail(6)
    if(!coreGuestRange(view,request,20)||!coreGuestRange(view,out,4))return fail(998)
    const status=view.getUint32(request,true)
    // This provider never queues work. A foreign pending request cannot be
    // waited on by spinning the browser thread.
    if(status===0x103)return fail(wait?50:996)
    const bytes=view.getUint32(request+4,true)
    view.setUint32(out,bytes,true)
    if(status===0xc0000011)return fail(38)
    return status===0?1:fail(87)
}

function coreTransfer(file,buffer,count,out,overlapped,write,context){
    const {view,error,handles,notify}=context
    const fail=code=>{error(code);return 0}
    if(out){
        if(out<0||out+4>view.byteLength)return fail(998)
        view.setUint32(out,0,true)
    }
    if(!file?.f)return fail(6)
    if(file.overlapped&&!overlapped)return fail(87)
    if(overlapped){
        if(!file.overlapped)return fail(50)
        if(!coreGuestRange(view,overlapped,20))return fail(998)
        const low=view.getUint32(overlapped+8,true),high=view.getUint32(overlapped+12,true)
        const eventId=view.getUint32(overlapped+16,true)
        const event=eventId?handles.get(eventId):null
        if(eventId&&event?.kind!=='CreateEventA')return fail(6)
        const append=write&&high===0xffffffff&&low===0xffffffff
        if(!append&&high>0x1fffff)return fail(87)
        const prior=file.pos
        file.pos=append?file.f.size:high*0x100000000+low
        view.setUint32(overlapped,0xc000000d,true) // invalidate an earlier completion
        view.setUint32(overlapped+4,0,true)
        try{
            if(!coreDiskTransfer(file,buffer,count,overlapped+4,write,context))return 0
        }finally{file.pos=prior}
        const bytes=view.getUint32(overlapped+4,true)
        const eof=!write&&count>0&&!bytes
        view.setUint32(overlapped,eof?0xc0000011:0,true)
        if(out)view.setUint32(out,bytes,true)
        if(event){event.signaled=true;notify(event)}
        return eof?fail(38):1
    }
    return coreDiskTransfer(file,buffer,count,out,write,context)
}

function coreDiskTransfer(file,buffer,count,out,write,{fs,guest,view,error}){
    const fail=code=>{error(code);return 0}
    if(file.access!==undefined&&!(file.access&(write?0x50000006:0x90000001)))return fail(5)
    if(count&&(!buffer||buffer<0||buffer+count>guest.byteLength))return fail(998)
    if(!count)return 1
    let transferred
    try{
        if(write){
            const appendOnly=file.access!==undefined&&!(file.access&0x50000002)&&(file.access&4)
            const prior=file.pos
            if(appendOnly)file.pos=file.f.size
            try{fs.write(file,guest.subarray(buffer,buffer+count))}
            catch(e){file.pos=prior;throw e}
            transferred=count
        }else transferred=fs.readInto(file,count,guest,buffer)
    }catch(e){
        if(!Number.isInteger(e?.win32Error)||e.win32Error<=0)throw e
        return fail(e.win32Error)
    }
    if(!Number.isInteger(transferred)||transferred<0||transferred>count)
        throw Error('invalid synchronous transfer count')
    if(out)view.setUint32(out,transferred,true)
    return 1
}

// One process map also contains HWNDs, registry keys and CRT streams. Each
// close API must refuse other object types before it runs any finalizer.
function coreCloseHandle(handles,id,api,flush){
    const object=handles.get(id)
    if(!object)return false
    if(api==='FindClose')return Array.isArray(object)&&handles.delete(id)
    if(api==='CloseHandle'){
        if(coreCloseSync(handles,id))return true
        if(object.kind==='thread'||object.kind==='fileMapping'||object.kind==='console'||object.kind==='processToken'||object.process===1)return handles.delete(id)
        if(!object.f||object.stream)return false
    }else if(api!=='fclose'||!object.f||!object.stream)return false
    flush(object)
    return handles.delete(id)
}

// SYSTEMTIME stores eight WORDs. Decode the full input before writing any
// output so overlapping guest buffers do not change a transition decision.
function coreTime(view,api,a,b,c,error){
    const valid=(p,n)=>Number.isInteger(p)&&p>0&&p+n<=view.byteLength
    const fail=()=>{error(87);return 0}
    const fields=p=>Array.from({length:8},(_,i)=>view.getUint16(p+2*i,true))
    const stamp=([year,month,,day,h,m,s,ms])=>{
        if(year<1601||year>30827||month<1||month>12||!day||day>31||h>23||m>59||s>59||ms>999)
            return NaN
        const value=Date.UTC(year,month-1,day,h,m,s,ms)
        return new Date(value).getUTCDate()===day?value:NaN
    }
    const write=(out,time,local=false)=>{
        if(!valid(out,16)||!Number.isFinite(time))return fail()
        const date=new Date(time)
        const values=['FullYear','Month','Day','Date','Hours','Minutes','Seconds','Milliseconds']
            .map(key=>date['get'+(local?'':'UTC')+key]())
        if(!Number.isFinite(values[0])||values[0]<1601||values[0]>30827)return fail()
        values[1]++
        values.forEach((v,i)=>view.setUint16(out+i*2,v,true))
        return 1
    }
    if(api==='GetSystemTime'||api==='GetLocalTime'){
        write(a,Date.now(),api==='GetLocalTime')
        return 0
    }
    if(api==='FileTimeToSystemTime'){
        if(!valid(a,8))return fail()
        const ticks=view.getBigUint64(a,true)
        if(ticks>=1n<<63n)return fail()
        return write(b,Number(ticks/10000n)-11644473600000)
    }
    if(api==='CompareFileTime'){
        if(!valid(a,8)||!valid(b,8))return fail()
        const x=view.getBigUint64(a,true),y=view.getBigUint64(b,true)
        return x===y?0:x<y?-1:1
    }
    if(api==='SystemTimeToFileTime'){
        if(!valid(a,16)||!valid(b,8))return fail()
        const value=stamp(fields(a))
        if(!Number.isFinite(value))return fail()
        view.setBigUint64(b,coreFileTime(value),true)
        return 1
    }
    if(api!=='SystemTimeToTzSpecificLocalTime'||!valid(b,16))return fail()
    const utc=stamp(fields(b))
    if(!Number.isFinite(utc))return fail()
    if(!a)return write(c,utc,true)
    if(!valid(a,172))return fail()
    const bias=view.getInt32(a,true)
    const standard=fields(a+68),daylight=fields(a+152)
    if(!standard[1]&&!daylight[1])return write(c,utc-bias*60000)
    const winter=bias+view.getInt32(a+84,true),summer=bias+view.getInt32(a+168,true)
    const year=new Date(utc-winter*60000).getUTCFullYear()
    function transition(rule,prior){
        const [absolute,month,weekday,week]=rule
        if(!absolute){
            if(weekday>6||week<1||week>5)return NaN
            const first=new Date(Date.UTC(year,month-1,1)).getUTCDay()
            let day=1+(7+weekday-first)%7+7*(week-1)
            if(day>new Date(Date.UTC(year,month,0)).getUTCDate())day-=7
            rule[0]=year
            rule[3]=day
        }
        return stamp(rule)+prior*60000
    }
    const start=transition(daylight,winter),stop=transition(standard,summer)
    if(!Number.isFinite(start)||!Number.isFinite(stop)||start===stop)return fail()
    const active=start<stop?utc>=start&&utc<stop:utc>=start||utc<stop
    return write(c,utc-(active?summer:winter)*60000)
}

// WIN32_FILE_ATTRIBUTE_DATA has three FILETIMEs and a high/low size pair.
// Preserve unknown timestamps as zero, matching directory enumeration.
function coreFileAttributes(view,out,level,file,directory,error){
    const fail=code=>{error(code);return 0}
    if(level!==0||!out)return fail(87)
    if(out<0||out+36>view.byteLength)return fail(998)
    if(!directory&&!file)return fail(2)
    const size=directory?0:file.size
    if(!Number.isSafeInteger(size)||size<0)return fail(534)
    const stamp=ms=>Number.isSafeInteger(ms)?coreFileTime(ms):0n
    view.setUint32(out,directory?16:file.readOnly?33:32,true)
    view.setBigUint64(out+4,stamp(file?.created),true)
    view.setBigUint64(out+12,stamp(file?.accessed),true)
    view.setBigUint64(out+20,stamp(file?.modified),true)
    view.setUint32(out+28,Math.floor(size/4294967296),true)
    view.setUint32(out+32,size>>>0,true)
    return 1
}

// Snapshot before clearing. The source (including a BYREF target) may
// point into the destination. Array ownership is not implemented here.
function coreCopyVariant(guest,dst,src,indirect,{alloc,release,interfaces,allocationSize}){
    const invalid=0x80070057, mismatch=0x80020005, oom=0x8007000e
    const valid=(p,n)=>Number.isInteger(p)&&p>0&&p+n<=guest.length
    if(!valid(dst,16)||!valid(src,16))return invalid
    if(dst===src&&!indirect)return 0
    const view=new DataView(guest.buffer,guest.byteOffset,guest.byteLength)
    let type=view.getUint16(src,true)
    for(let depth=0;indirect&&type===0x400c;depth++){
        src=view.getUint32(src+8,true)
        if(depth>=16||!valid(src,16))return invalid
        type=view.getUint16(src,true)
    }
    const bytes=Uint8Array.from(guest.subarray(src,src+16))
    const copy=new DataView(bytes.buffer)
    const widths=[0,0,2,4,4,8,8,8,4,4,4,2,0,4,0,0,1,1,2,4,8,8,4,4]
    if(type&0x4000){
        if(indirect){
            type&=~0x4000
            const p=copy.getUint32(8,true),n=widths[type]
            if(!n||!valid(p,n))return invalid
            bytes.fill(0)
            copy.setUint16(0,type,true)
            bytes.set(guest.subarray(p,p+n),8)
        }else if(!widths[type&~0x4000]&&type!==0x400c)return mismatch
    }else if(type>1&&!widths[type])return mismatch
    const ptr=copy.getUint32(8,true)
    let undo
    if(type===8&&ptr){
        if(!validBstr(view,ptr,allocationSize))return invalid
        const n=view.getUint32(ptr-4,true)
        const clone=coreAllocBstr(guest,alloc,ptr,n/2)
        if(!clone)return oom
        copy.setUint32(8,clone,true)
        undo=()=>release(clone-4)
    }else if((type===9||type===13)&&ptr){
        if(!interfaces?.has(ptr))return 0x80004002
        interfaces.retain(ptr)
        undo=()=>interfaces.drop(ptr)
    }
    const status=coreClearVariant(guest,dst,release,interfaces,allocationSize)
    if(status){undo?.();return status}
    guest.set(bytes,dst)
    return 0
}

function coreGuestRange(guest,p,size){
    return Number.isInteger(p)&&p>0&&Number.isInteger(size)&&size>=0&&p<=guest.byteLength-size
}

// StringFromGUID2 counts UTF-16 units including the terminator.
function coreGuidString(guest,src,out,capacity){
    if((capacity|0)<39||!coreGuestRange(guest,src,16)||!coreGuestRange(guest,out,78))return 0
    const order=[3,2,1,0,5,4,7,6,8,9,10,11,12,13,14,15]
    const digits=order.map(i=>guest[src+i].toString(16).padStart(2,'0')).join('').toUpperCase()
    const id='{'+digits.replace(/^(........)(....)(....)(....)(.*)$/,'$1-$2-$3-$4-$5')+'}\0'
    for(let i=0;i<id.length;i++){
        guest[out+2*i]=id.charCodeAt(i)
        guest[out+2*i+1]=0
    }
    return id.length
}

// WIN32_FIND_DATAA/W on x86. Do not consume an entry on a failed copy.
function coreFindData(view,out,wide,{name,attr,size,modified}){
    const length=wide?592:320
    if(!coreGuestRange(view,out,length))return 998
    const encoded=wide?null:new TextEncoder().encode(name)
    if((wide?name.length:encoded.length)>=260)return 206
    if(!Number.isSafeInteger(size)||size<0)return 87
    const record=new Uint8Array(view.buffer,view.byteOffset+out,length)
    record.fill(0)
    view.setUint32(out,attr,true)
    if(Number.isSafeInteger(modified))view.setBigUint64(out+20,coreFileTime(modified),true)
    view.setUint32(out+28,Math.floor(size/4294967296),true)
    view.setUint32(out+32,size,true)
    if(wide){
        for(let i=0;i<name.length;i++)view.setUint16(out+44+i*2,name.charCodeAt(i),true)
    }else record.set(encoded,44)
    return 0
}

// Directory and full path queries count bytes (A) or UTF-16 units (W).
function corePathResult(view,path,out,capacity,wide,part,error){
    const encoded=wide?null:new TextEncoder().encode(path)
    const n=wide?path.length:encoded.length,unit=wide?2:1
    if(capacity<=n)return n+1
    if(!coreGuestRange(view,out,(n+1)*unit)||part&&!coreGuestRange(view,part,4)){
        error(998);return 0
    }
    if(wide){
        for(let i=0;i<n;i++)view.setUint16(out+2*i,path.charCodeAt(i),true)
        view.setUint16(out+2*n,0,true)
    }else{
        new Uint8Array(view.buffer,view.byteOffset+out,n).set(encoded)
        view.setUint8(out+n,0)
    }
    if(part){
        const start=wide?Math.max(path.lastIndexOf('/'),path.lastIndexOf('\\'))+1:
            Math.max(encoded.lastIndexOf(47),encoded.lastIndexOf(92))+1
        view.setUint32(part,start===n?0:out+start*unit,true)
    }
    return n
}

// A single stereo speaker destination, scoped to one guest audio context.
// MIXERCONTROL is 148 bytes on i686, including both six-DWORD unions.
function corePlaybackMixer(guest,send){
    const view=new DataView(guest.buffer,guest.byteOffset,guest.byteLength)
    const get=p=>view.getUint32(p,true),put=(p,v)=>view.setUint32(p,v,true)
    const valid=(p,n)=>coreGuestRange(guest,p,n)
    const handles=new Set(),line=0x1000
    const controls=[{id:1,type:0x50030001,name:'Volume',max:65535},{id:2,type:0x20010002,name:'Mute',max:1}]
    let serial=0,volume=65535,mute=0
    function reset(){
        handles.clear()
        volume=65535;mute=0
    }
    function name(p,text){
        for(let i=0;i<text.length;i++)guest[p+i]=text.charCodeAt(i)
    }
    function control(p,c){
        guest.fill(0,p,p+148)
        put(p,148);put(p+4,c.id);put(p+8,c.type);put(p+12,1)
        name(p+20,c.name);name(p+36,c.name)
        put(p+104,c.max);put(p+124,c.max+1)
    }
    function invoke(api,object,p,flags,active){
        if(api==='mixerClose')return handles.delete(object)?0:5
        if(!active)return coreMixerUnavailable(api,guest,object,p,flags)
        if(api==='mixerGetDevCapsA'){
            if(object&&!handles.has(object))return 2
            const size=Math.min(48,flags)
            if(!size)return 0
            if(!valid(p,size))return 11
            const caps=new Uint8Array(48)
            caps[5]=1;caps[44]=1
            caps.set(new TextEncoder().encode('Web Audio'),8)
            guest.set(caps.subarray(0,size),p)
            return 0
        }
        const query=flags&0x0fffffff
        if(flags&0x70000000)return 10
        if(flags&0x80000000){
            if(!handles.has(object))return 5
        }else if(object)return 2
        if(api==='mixerOpen'){
            if(query)return 10 // No callback delivery.
            if(!valid(p,4))return 11
            if(serial===0xffffff)return 7
            const id=0x4d000000+(++serial)
            handles.add(id);put(p,id)
            return 0
        }
        const size=api==='mixerGetLineInfoA'?168:24
        if(!valid(p,size)||get(p)!==size)return 11
        if(api==='mixerGetLineInfoA'){
            if(query>4)return 10
            if(query===1||query===0&&get(p+4)!==0||query===2&&get(p+12)!==line||
               query===3&&get(p+24)!==4||query===4&&get(p+120)!==1)return 1024
            guest.fill(0,p,p+168)
            put(p,168);put(p+8,0xffffffff);put(p+12,line);put(p+16,1)
            put(p+24,4);put(p+28,2);put(p+36,2)
            name(p+40,'Speakers');name(p+56,'Web Audio Speakers')
            put(p+120,1);put(p+132,0x100);name(p+136,'Web Audio')
            return 0
        }
        const out=get(p+20)
        if(api==='mixerGetLineControlsA'){
            if(query>2)return 10
            if(query!==1&&get(p+4)!==line)return 1024
            const key=get(p+8)
            const found=query?controls.filter(c=>(query===1?c.id:c.type)===key):controls
            if(!found.length)return 1025
            if(get(p+12)!==found.length||get(p+16)!==148||!valid(out,148*found.length))return 11
            put(p+4,line)
            found.forEach((c,i)=>control(out+148*i,c))
            return 0
        }
        if(query)return 10
        const id=get(p+4)
        if(id!==1&&id!==2)return 1025
        if(get(p+8)!==1||get(p+12)||get(p+16)!==4||!valid(out,4))return 11
        if(api==='mixerGetControlDetailsA'){
            put(out,id===1?volume:mute)
            return 0
        }
        if(api!=='mixerSetControlDetails')return 8
        const value=get(out)
        if(value>controls[id-1].max)return 1026
        if(id===1)volume=value
        else mute=value
        send({op:'mixer',gain:mute?0:volume/65535})
        return 0
    }
    return {invoke,reset}
}

// Preserve the no-driver path until the guest selects an audio context.
function coreMixerUnavailable(api,guest,object,output,flags){
    if(api==='mixerClose')return 5
    if(api==='mixerGetDevCapsA'){
        if(flags&&!coreGuestRange(guest,output,Math.min(flags,48)))return 11
        return 2
    }
    const kind=(flags>>>28)&7,handle=!!(flags&0x80000000)
    if(kind>5||kind===5&&handle)return 10
    if(api==='mixerOpen'){
        const mode=flags&0x0fffffff
        if(mode!==0&&mode!==0x10000)return 10
        if(output&&!coreGuestRange(guest,output,4))return 11
    }else{
        const query=flags&0x0fffffff
        const max=api==='mixerGetLineInfoA'?4:api==='mixerGetLineControlsA'?2:1
        if(query>max)return 10
        if(!coreGuestRange(guest,output,4))return 11
    }
    if(handle)return 5
    return object===0&&api==='mixerOpen'?6:2
}

// Packed Win32 SHFILEOPSTRUCTW. Only a single explicit file per side.
// Parse both MULTI_SZ strings before touching the virtual filesystem.
function coreShellFile(view,p,read,change){
    if(!coreGuestRange(view,p,30))return 87
    const get=i=>view.getUint32(p+i,true)
    const op=get(4),flags=view.getUint16(p+16,true)
    view.setUint32(p+18,0,true)
    if(op<1||op>4)return 87
    if(flags&~0x614)return 50
    function single(ptr){
        if(!ptr)return ''
        const path=read(ptr)
        return view.getUint16(ptr+path.length*2+2,true)===0?path:''
    }
    let source,target
    try{
        source=single(get(8))
        if(op!==3)target=single(get(12))
    }catch{return 998}
    if(!source||op!==3&&!target)return 87
    return change(op===3?'delete':op===2?'copy':'move',source,target,1)
}

// Operate on a guest volume only. The adapter commits after every path,
// sharing and destination check has succeeded.
function coreFileChange(op,source,target,exclusive,{stat,dir,locked,commit}){
    if(!['delete','move','copy'].includes(op))return 87
    const remove=op==='delete',copy=op==='copy'
    for(const path of remove?[source]:[source,target]){
        if(!path)return 2
        if(/[<>:"|?*\x00-\x1f]/.test(path.replace(/^[a-z]:/i,'')))return 123
        if(dir(path))return 5
        if(path.endsWith('/')||!dir(path.slice(0,path.lastIndexOf('/'))+'/'))return 3
    }
    const file=stat(source)
    if(!file)return 2
    if(locked(file,copy))return 32
    if(!remove){
        const existing=stat(target)
        if(existing){
            if(copy&&exclusive)return 80
            if(!copy&&existing!==file)return 183
            if(copy&&existing===file)return 32
            if(locked(existing,false))return 32
        }
    }
    return commit(op,source,target)
}

// One aligned little-endian x86 LONG within the guest's slice of Wasm memory.
// The JS host uses native little-endian typed arrays for the guest registers too.
function coreInterlocked(guest,api,p,value,comparand){
    if(!coreGuestRange(guest,p,4)||p%4)throw new RangeError(api+' invalid LONG')
    const word=new Uint32Array(guest.buffer,guest.byteOffset+p,1)
    switch(api){
        case 'InterlockedIncrement':return (Atomics.add(word,0,1)+1)>>>0
        case 'InterlockedDecrement':return (Atomics.sub(word,0,1)-1)>>>0
        case 'InterlockedCompareExchange':return Atomics.compareExchange(word,0,comparand,value)
        case 'InterlockedExchange':return Atomics.exchange(word,0,value)
        case 'InterlockedExchangeAdd':return Atomics.add(word,0,value)
        default:throw new TypeError('unknown interlocked operation '+api)
    }
}

// Code pages used by the guest's ANSI and OEM defaults. Undefined CP1252
// bytes keep their C1 control values. Use explicit tables in Node and browsers.
const coreSingleBytePages={
    850:"ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0",
    1252:"€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ\u00a0¡¢£¤¥¦§¨©ª«¬\u00ad®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿ",
    437:"ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0",
}
function coreConvertText(view,toBytes,page,flags,src,count,out,capacity,fallback,used,error){
    const fail=code=>{error(code);return 0}
    const unit=toBytes?2:1,utf8=page===65001
    const ansi=page===0
    if(ansi||page===3)page=1252
    if(page===1)page=437
    const table=coreSingleBytePages[page]
    if(!utf8 && !table)return fail(87)
    if(utf8 && (fallback||used))return fail(87)
    const allowed=utf8?(toBytes?0x80:8):(toBytes?0x400:9)
    if(flags&~allowed)return fail(1004)
    count|=0
    if(!src||!count||count< -1||(capacity|0)<0||src===out||(!out&&capacity))return fail(87)
    if((used&&!coreGuestRange(view,used,4))||(fallback&&!coreGuestRange(view,fallback,1)))return fail(998)
    if(count===-1){
        count=0
        for(let at=src;;at+=unit){
            if(!coreGuestRange(view,at,unit))return fail(998)
            count++
            if(!(toBytes?view.getUint16(at,true):view.getUint8(at)))break
        }
    }
    if(!coreGuestRange(view,src,count*unit))return fail(998)
    // XP preserves the ANSI prefix on a short default WideCharToMultiByte call.
    let result,substituted=false
    if(toBytes){
        if(utf8){
            let text=''
            for(let i=0;i<count;i++)text+=String.fromCharCode(view.getUint16(src+2*i,true))
            if(flags&0x80){
                for(const ch of text){
                    const cp=ch.codePointAt(0)
                    if(cp>=0xd800&&cp<=0xdfff)return fail(1113)
                }
            }
            result=new TextEncoder().encode(text)
        }else{
            result=new Uint8Array(count)
            const replacement=fallback?view.getUint8(fallback):63
            for(let i=0;i<count;i++){
                const cp=view.getUint16(src+2*i,true)
                if(cp<128){result[i]=cp;continue}
                const index=table.indexOf(String.fromCharCode(cp))
                if(index<0){substituted=true;result[i]=replacement}
                else result[i]=128+index
            }
        }
    }else if(utf8){
        // Copy shared Wasm bytes before passing them to TextDecoder.
        const bytes=new Uint8Array(view.buffer,view.byteOffset+src,count).slice()
        try{result=new TextDecoder('utf-8',{fatal:!!(flags&8),ignoreBOM:true}).decode(bytes)}
        catch(e){if(e instanceof TypeError)return fail(1113);throw e}
    }else{
        result=''
        for(let i=0;i<count;i++){
            const v=view.getUint8(src+i)
            result+=v<128?String.fromCharCode(v):table[v-128]
        }
    }
    if(capacity){
        if(capacity<result.length){
            if(toBytes&&ansi&&!flags&&!fallback&&!used){
                if(!coreGuestRange(view,out,capacity))return fail(998)
                new Uint8Array(view.buffer,view.byteOffset+out,capacity).set(result.subarray(0,capacity))
            }
            return fail(122)
        }
        if(!coreGuestRange(view,out,result.length*(toBytes?1:2)))return fail(998)
        if(toBytes)new Uint8Array(view.buffer,view.byteOffset+out,result.length).set(result)
        else for(let i=0;i<result.length;i++)view.setUint16(out+2*i,result.charCodeAt(i),true)
    }
    if(used)view.setUint32(used,+substituted,true)
    return result.length
}

// Guest memory DCs only. Keep plain records in the process handle table so
// save/restore preserves object selections without serializing JS closures.
function coreGdi(guest,handles,next,alloc,release){
    const view=new DataView(guest.buffer,guest.byteOffset,guest.length)
    const span=(p,n)=>coreGuestRange(guest,p,n)
    const put=(p,x)=>view.setUint32(p,x,true)
    const brush=2,font=6,bitmap=7
    function create(record){
        const h=next()
        handles.set(h,record)
        return h
    }
    function stock(type){
        for(const [h,item] of handles)if(item?.kind==='gdi'&&item.type===type&&item.stock)return h
        const record=type===brush?{color:0xffffff}:type===font?{header:new Uint8Array(28),face:'System'}:
            {width:1,height:1,stride:2,bpp:1,bits:0}
        return create({kind:'gdi',type,stock:true,...record})
    }
    const dc=h=>handles.get(h)?.kind==='memoryDC'?handles.get(h):null
    const object=h=>handles.get(h)?.kind==='gdi'?handles.get(h):null
    function selected(h){
        const type=object(h).type
        for(const item of handles.values())if(item?.kind==='memoryDC'&&item.selected[type]===h)return true
        return false
    }
    function section(h,info,usage,out,file,offset){
        if((h&&!dc(h))||usage||file||offset||!span(info,40)||!span(out,4))return 0
        const width=view.getInt32(info+4,true),height=view.getInt32(info+8,true)
        const bpp=view.getUint16(info+14,true)
        if(view.getUint32(info,true)!==40||width<=0||!height||view.getUint16(info+12,true)!==1||
           ![24,32].includes(bpp)||view.getUint32(info+16,true))return 0
        const stride=Math.ceil(width*bpp/32)*4,size=stride*Math.abs(height)
        if(!Number.isSafeInteger(size)||size+4095>guest.length)return 0
        let base
        try{base=alloc(size+4095)}catch(e){
            if(!e.message?.startsWith('heap exhausted '))throw e
            return 0
        }
        if(!base)return 0
        const bits=Math.ceil(base/4096)*4096
        if(!span(bits,size)){release(base);return 0}
        guest.fill(0,bits,bits+size)
        put(out,bits)
        return create({kind:'gdi',type:bitmap,width,height,stride,bpp,size,base,bits})
    }
    function createFont(p,wide){
        if(!span(p,wide?92:60))return 0
        let face=''
        for(let i=0;i<32;i++){
            const v=wide?view.getUint16(p+28+2*i,true):guest[p+28+i]
            if(!v)break
            face+=!wide&&v>=128?coreSingleBytePages[1252][v-128]:String.fromCharCode(v)
        }
        return create({kind:'gdi',type:font,header:guest.slice(p,p+28),face})
    }
    // Printable ASCII, five bits per row. One horizontal and one vertical
    // spacing pixel complete a 6x8 cell. Missing characters use '?'.
    const rows=[
        '0000000','4444404','aa00000','aavava0','4fke5u4','oh248h3','cik8laq','4400000',
        '2488842','8422248','0alela0','004v400','0000048','000v000','0000004','112448g',
        'ehjlphe','4c4444e','eh1248v','u11e11u','26aiv22','vggu11u','68guhhe','v124888',
        'ehhehhe','ehhf12c','0040040','0040048','1248421','00v0v00','g84248g','eh12404',
        'ehlnlge','ehhvhhh','uhhuhhu','fgggggf','uhhhhhu','vgguggv','vgguggg','fggnhhf',
        'hhhvhhh','e44444e','72222ic','hikokih','ggggggv','hrllhhh','hppljjh','ehhhhhe',
        'uhhuggg','ehhhlid','uhhukhh','fgge11u','v444444','hhhhhhe','hhhhha4','hhhllla',
        'hha4ahh','hha4444','v1248gv','e88888e','gg84421','e22222e','4ah0000','000000v',
        '8400000','00e1fhf','gguhhhu','00fgggf','11fhhhf','00ehvge','349e888','00fhf1e',
        'gguhhhh','40c444e','206222c','ggiokih','c44444e','00qlllh','00uhhhh','00ehhhe',
        '00uhhug','00fhhf1','00mpggg','00fge1u','88u8896','00hhhhf','00hhha4','00hhlla',
        '00ha4ah','00hhf1e','00v248v','3488443','4444444','o42244o','009m000'
    ]
    function layout(h){
        const target=dc(h)
        if(!target||target.mapMode!==1)return null
        const {header}=object(target.selected[font])
        const log=new DataView(header.buffer,header.byteOffset,header.byteLength)
        const height=Math.abs(log.getInt32(0,true))||16
        const width=Math.abs(log.getInt32(4,true))||Math.max(1,Math.round(height*0.75))
        if(height>512||width>512||log.getInt32(8,true)||log.getInt32(12,true))return null
        const ascent=Math.max(1,Math.round(height*7/8))
        return {target,header,height,width,ascent,ink:Math.max(1,Math.round(width*5/6))}
    }
    const glyph=ch=>ch>=32&&ch<=126?ch:63
    function inkAt(shape,ch,x,y){
        const row=rows[glyph(ch)-32][Math.floor(y*7/shape.ascent)]
        return (parseInt(row,32)>>(4-Math.floor(x*5/shape.ink)))&1
    }
    function metrics(h,out,wide){
        const shape=layout(h),size=wide?60:56
        if(!shape||!span(out,size))return 0
        const {height,width,ascent,header}=shape
        const weight=new DataView(header.buffer,header.byteOffset).getInt32(16,true)||400
        guest.fill(0,out,out+size)
        ;[height,ascent,height-ascent,0,0,width,width,weight,0,96,96].forEach((v,i)=>put(out+i*4,v))
        const unit=wide?2:1
        ;[32,126,63,32].forEach((v,i)=>guest[out+44+unit*i]=v)
        guest.set([header[20],header[21],header[22],header[27]&0xf0,header[23]],out+44+4*unit)
        return 1
    }
    function outline(h,ch,format,gm,size,buf,mat){
        const shape=layout(h),mode=format&~0x80,fail=0xffffffff
        if(!shape||!span(gm,20)||!span(mat,16)||![0,1,4,5,6].includes(mode))return fail
        for(let i=0;i<4;i++)if(view.getUint32(mat+4*i,true)!==(i%3===0?65536:0))return fail
        const {width,ascent,ink}=shape
        const stride=Math.ceil((mode===1?ink/8:ink)/4)*4
        const count=ch===32||!mode?0:stride*ascent
        if(count&&buf&&size&&(size<count||!span(buf,count)))return fail
        put(gm,ch===32?0:ink);put(gm+4,ch===32?0:ascent)
        put(gm+8,0);put(gm+12,ch===32?0:ascent);put(gm+16,width)
        if(!count||!buf||!size)return count
        guest.fill(0,buf,buf+count)
        for(let y=0;y<ascent;y++)for(let x=0;x<ink;x++){
            if(!inkAt(shape,ch,x,y))continue
            const p=buf+y*stride
            if(mode===1)guest[p+(x>>3)]|=128>>(x&7)
            else guest[p+x]=1<<(2*(mode-3))
        }
        return count
    }
    function placement(h,src,count,max,result,flags,wide){
        const shape=layout(h),unit=wide?2:1
        if(!shape||!count||count>65535||!span(src,count*unit)||(flags&~0x100000))return 0
        const {width,height}=shape
        const fit=flags&0x100000?Math.min(count,Math.floor(max/width)):count
        if(fit*width>65535)return 0
        if(result){
            if(!span(result,36)||view.getUint32(result,true)!==36)return 0
            const capacity=view.getUint32(result+28,true),n=Math.min(fit,capacity)
            const ptrs=Array.from({length:6},(_,i)=>view.getUint32(result+4+i*4,true))
            if(ptrs.some((p,i)=>p&&!span(p,n*[unit,4,4,4,1,2][i])))return 0
            const [text,order,dx,caret,classes,glyphs]=ptrs
            const input=guest.slice(src,src+n*unit)
            if(text)guest.set(input,text)
            for(let i=0;i<n;i++){
                const ch=wide?input[i*2]|input[i*2+1]<<8:input[i]
                if(order)put(order+4*i,i)
                if(dx)put(dx+4*i,width)
                if(caret)put(caret+4*i,i*width)
                if(classes)guest[classes+i]=ch>=48&&ch<=57?5:(ch>=65&&ch<=90)||(ch>=97&&ch<=122)?1:3
                if(glyphs)view.setUint16(glyphs+2*i,glyph(ch),true)
            }
            put(result+28,n);put(result+32,fit)
        }
        return height*65536+fit*width
    }
    function drawText(h,x,y,flags,rect,src,count,dx,wide){
        const shape=layout(h),unit=(wide||(flags&16))?2:1
        if(!shape||(flags&~0x1016)||count>8192||(count&&!span(src,count*unit))||
            (dx&&count&&!span(dx,count*4))||(flags&6&&!span(rect,16)))return 0
        const {target,width,height,ink,ascent}=shape
        const dib=object(target.selected[bitmap]),align=target.alignment
        if(!dib?.bits||(align&0x100))return 0
        const {bits,stride,bpp}=dib,lines=Math.abs(dib.height),bytes=bpp/8
        let left=0,right=dib.width,top=0,bottom=lines
        function pixel(col,row,color){
            const off=bits+(dib.height<0?row:lines-1-row)*stride+col*bytes
            guest[off]=color>>16;guest[off+1]=color>>8;guest[off+2]=color
            if(bytes===4)guest[off+3]=0
        }
        function fill(l,t,r,b){
            for(let j=Math.max(t,top);j<Math.min(b,bottom);j++)
                for(let i=Math.max(l,left);i<Math.min(r,right);i++)pixel(i,j,target.background)
        }
        const chars=Array.from({length:count},(_,i)=>unit===2?view.getUint16(src+i*2,true):guest[src+i])
        const advance=chars.map((_,i)=>dx?view.getInt32(dx+4*i,true):width)
        const length=advance.reduce((sum,n)=>sum+n,0)
        if(align&1){x=target.x;y=target.y}
        x|=0;y|=0
        if(flags&6){
            const [l,t,r,b]=[0,4,8,12].map(i=>view.getInt32(rect+i,true))
            if(flags&2)fill(l,t,r,b)
            if(flags&4){
                left=Math.max(left,l);right=Math.min(right,r)
                top=Math.max(top,t);bottom=Math.min(bottom,b)
            }
        }
        if(align&1)target.x=(x+length)>>>0
        if((align&6)===6)x-=Math.floor(length/2)
        else if(align&2)x-=length
        if((align&24)===24)y-=ascent
        else if(align&8)y-=height
        if(target.backgroundMode===2&&count)fill(Math.min(x,x+length),y,Math.max(x,x+length),y+height)
        for(let i=0;i<count;i++){
            if(i)x+=advance[i-1]
            if(chars[i]===32||x>=right||x+ink<=left)continue
            for(let j=Math.max(0,top-y);j<Math.min(ascent,bottom-y);j++)
                for(let k=Math.max(0,left-x);k<Math.min(ink,right-x);k++)
                    if(inkAt(shape,chars[i],k,j))pixel(x+k,y+j,target.text)
        }
        return 1
    }
    function describe(h,n,p,wide){
        const item=object(h)
        if(!item)return 0
        const full=item.type===brush?12:item.type===font?(wide?92:60):item.stock?24:84
        if(!p)return full
        const size=item.type===bitmap&&n<84?24:full
        if((n|0)<size||!span(p,size))return 0
        guest.fill(0,p,p+size)
        if(item.type===brush)put(p+4,item.color)
        else if(item.type===font){
            guest.set(item.header,p)
            for(let i=0;i<item.face.length;i++){
                const ch=item.face.charCodeAt(i)
                if(wide)view.setUint16(p+28+i*2,ch,true)
                else{
                    const index=coreSingleBytePages[1252].indexOf(item.face[i])
                    guest[p+28+i]=ch<128?ch:index<0?63:index+128
                }
            }
        }else{
            const {width,height,stride,bpp,bits}=item
            put(p+4,width);put(p+8,Math.abs(height));put(p+12,stride)
            put(p+16,1|(bpp<<16));put(p+20,bits)
            if(size===84){
                put(p+24,40);put(p+28,width);put(p+32,height)
                put(p+36,1|(bpp<<16));put(p+44,item.size)
            }
        }
        return size
    }
    function select(h,value){
        const target=dc(h),item=object(value)
        if(!target||!item)return 0
        const old=target.selected[item.type]
        if(old!==value&&item.type===bitmap&&!item.stock&&selected(value))return 0
        target.selected[item.type]=value
        return old
    }
    function remove(h){
        const item=object(h)
        if(!item)return 0
        if(item.stock)return 1
        if(selected(h))return 0
        handles.delete(h)
        if(item.base)release(item.base)
        return 1
    }
    function change(h,field,value){
        const target=dc(h)
        if(!target)return field==='backgroundMode'||field==='mapMode'?0:0xffffffff
        if(field==='backgroundMode'&&value!==1&&value!==2)return 0
        if(field==='mapMode'&&(value<1||value>8))return 0
        if(field==='alignment'&&((value&~0x11f)||(value&6)===4||(value&24)===16))return 0xffffffff
        const old=target[field]
        target[field]=value
        return old
    }
    return {
        brush:color=>create({kind:'gdi',type:brush,color}),
        createDC:h=>h&&!dc(h)?0:create({kind:'memoryDC',selected:{
            [brush]:stock(brush),[font]:stock(font),[bitmap]:stock(bitmap)},
            text:0,background:0xffffff,backgroundMode:2,mapMode:1,alignment:0,x:0,y:0}),
        deleteDC:h=>dc(h)?+handles.delete(h):0,
        current:(h,type)=>dc(h)?.selected[type]??0,
        move(h,x,y,out){
            const target=dc(h)
            if(!target||(out&&!span(out,8)))return 0
            if(out){put(out,target.x);put(out+4,target.y)}
            target.x=x;target.y=y
            return 1
        },
        write(h,n,p){
            const item=object(h)
            if(item?.type!==bitmap||!item.bits||(n|0)<=0)return 0
            const size=Math.min(n,item.size)
            if(!span(p,size))return 0
            guest.copyWithin(item.bits,p,p+size)
            return size
        },
        // This raster font has neither shaping tables nor scalable outlines.
        language:h=>dc(h)?0:0xffffffff,
        outlineMetrics(h,size,out,error){
            if(!dc(h))error(6)
            else if(out&&size&&!span(out,size))error(998)
            return 0
        },
        section,createFont,describe,select,remove,change,metrics,placement,outline,drawText
    }
}

// Read only terminated guest strings. A paths follow the guest UTF-8 convention.
function coreGuestString(guest,p,wide=false){
    const unit=wide?2:1
    if(!coreGuestRange(guest,p,unit))return null
    const end=Math.min(guest.length,p+unit*32768)
    for(let i=p;i+unit<=end;i+=unit){
        if(!guest[i]&&(!wide||!guest[i+1]))
            return new TextDecoder(wide?'utf-16le':'utf-8',{ignoreBOM:true}).decode(guest.slice(p,i))
    }
    return null
}

function coreTempPath(variable){
    const path=variable('TMP')||variable('TEMP')||variable('USERPROFILE')||'C:\\WINDOWS'
    return path.replace(/[\\/]+$/,'')+'\\'
}

function coreExpandEnvironment(view,input,out,size,variable,error){
    if(input===null){error(998);return 0}
    let expanded='',start=0
    for(const token of input.matchAll(/%([^%]+)%/g)){
        expanded+=input.slice(start,token.index)+(variable(token[1])??token[0])
        if(expanded.length>=32767){error(206);return 0}
        start=token.index+token[0].length
    }
    expanded+=input.slice(start)
    const need=new TextEncoder().encode(expanded).length+1
    if(need>32767){error(206);return 0}
    if(size<need)return need
    if(!coreGuestRange(view,out,need)){error(998);return 0}
    corePathResult(view,expanded,out,size,false,0,error)
    return need
}

function coreTempFile(view,path,prefix,unique,out,wide,dir,create,error){
    if(path===null||prefix===null){error(998);return 0}
    const length=s=>wide?s.length:new TextEncoder().encode(s).length
    if(length(path)>246){error(111);return 0}
    prefix=prefix.slice(0,3)
    if(!path||/[\\/:*?"<>|]/.test(prefix)){error(123);return 0}
    if(!unique&&!dir(path)){error(3);return 0}
    const stem=path.replace(/[\\/]+$/,'')+'\\'+prefix
    for(let id=unique?unique&65535:1;id<=65535;id++){
        const name=stem+id.toString(16).toUpperCase()+'.tmp'
        const size=length(name)+1
        if(size>260){error(111);return 0}
        // Check the destination before exclusive creation so a failed write cannot leak a file.
        if(!coreGuestRange(view,out,size*(wide?2:1))){error(998);return 0}
        if(!unique&&(dir(name)||!create(name)))continue
        corePathResult(view,name,out,size,wide,0,error)
        return unique||id
    }
    error(80);return 0
}

// Process-local CF_TEXT. Clipboard ownership transfers only after EmptyClipboard.
// The state map is part of the guest checkpoint. Never read the host clipboard.
function coreClipboard(guest,{alloc,release},thread,error){
    const state=new Map()
    function session(){
        if(!state.has(0))state.set(0,{next:0x46000000,thread:0,window:0,owner:0,text:0})
        return state.get(0)
    }
    function fail(code){error(code);return 0}
    function drop(handle){
        if(!handle)return
        release(state.get(handle).address)
        state.delete(handle)
    }
    function exit(id){
        const s=state.get(0)
        if(s&&s.thread===id){s.thread=0;s.window=0}
    }
    function invoke(name,a,b){
        const s=session(),block=a?state.get(a):null
        switch(name){
        case 'GlobalAlloc':{
            const movable=!!(a&2)
            if(a&~0x42||movable&&!b)return fail(87)
            if(b>=guest.length||movable&&s.next>0xffffffff)return fail(8)
            let address
            try{address=alloc(Math.max(1,b))}
            catch(e){if(e?.message?.startsWith('heap exhausted'))return fail(8);throw e}
            if(!address)return fail(8)
            if(a&64)guest.fill(0,address,address+b)
            const handle=movable?s.next++:address
            state.set(handle,{address,movable,locks:0})
            return handle
        }
        case 'GlobalFree':
            if(!a)return 0
            if(!block||a===s.text){error(6);return a}
            drop(a);return 0
        case 'GlobalLock':
            if(!block)return fail(6)
            if(block.movable)block.locks++
            return block.address
        case 'GlobalUnlock':
            if(!block)return fail(6)
            if(!block.movable)return 1
            if(!block.locks)return fail(158)
            if(--block.locks)return 1
            error(0);return 0
        case 'OpenClipboard':
            if(s.thread)return 0
            s.thread=thread();s.window=a;return 1
        case 'CloseClipboard':
            if(s.thread!==thread())return 0
            exit(s.thread);return 1
        case 'EmptyClipboard':
            if(s.thread!==thread())return 0
            drop(s.text);s.text=0;s.owner=s.window;return 1
        case 'SetClipboardData':{
            const item=state.get(b)
            if(s.thread!==thread()||!s.owner||s.owner!==s.window||a!==1||!item?.movable||item.locks)return 0
            if(s.text!==b)drop(s.text)
            s.text=b;return b
        }
        case 'IsClipboardFormatAvailable':return +(a===1&&!!s.text)
        case 'GetClipboardData':return s.thread===thread()&&a===1?s.text:0
        default:throw Error('unknown guest clipboard operation '+name)
        }
    }
    return {state,invoke,exit}
}

// ReBF2 uses a single virtual desktop with a 24-pixel caption and no side borders.
function coreWindowInfo(view,out,win,active,error){
    if(!win){error(1400);return 0}
    if(!out||out>view.byteLength-60){error(998);return 0}
    if(view.getUint32(out,true)!==60){error(87);return 0}
    const x=win.x|0,y=win.y|0,right=x+win.width,bottom=y+win.height
    const inset=win.height-(win.clientHeight??win.height)
    const style=((win.style??0)&~0x10000000)|(win.visible?0x10000000:0)
    const fields=[x,y,right,bottom,x,y+inset,right,bottom,style,win.exstyle??0,+active,0,0]
    fields.forEach((v,i)=>view.setUint32(out+4+i*4,v,true))
    view.setUint16(out+56,win.atom??0,true)
    view.setUint16(out+58,0x0501,true)
    return 1
}

// Decode the 28-byte x86 INPUT union before delivery. No host input is generated.
function coreKeyBatch(view,count,ptr,size,resolve,deliver,error){
    if(!count||size!==28){error(87);return 0}
    if(!ptr||ptr>view.byteLength-count*size){error(998);return 0}
    const record=p=>{
        if(view.getUint32(p,true)!==1)return null
        const vk=view.getUint16(p+4,true),scan=view.getUint16(p+6,true),flags=view.getUint32(p+8,true)
        if(flags&~11)return null
        return resolve(vk,scan,flags)
    }
    for(let i=0;i<count;i++)if(!record(ptr+i*size)){error(87);return 0}
    for(let i=0;i<count;i++)deliver(record(ptr+i*size))
    return count
}

// The pseudo handle denotes the current guest only. Older checkpoints
// predate access masks and contain the current-process marker alone.
// Metadata-only MINIDUMP_NORMAL for the synthetic XP guest. No host state,
// guest memory ranges, stack contents or callback execution.
function coreModuleDump(pid,images){
    const system=68,misc=system+56,list=misc+24
    const csd=list+4+108*images.length
    // Leave a zero terminator after each counted UTF-16 string and align RVAs.
    const stringBytes=s=>(4+2*s.length+2+3)&~3
    const names=csd+stringBytes('')
    const bytes=new Uint8Array(names+images.reduce((n,[s])=>n+stringBytes(s),0))
    const view=new DataView(bytes.buffer)
    const word=(offset,v)=>view.setUint32(offset,v,true)
    const fields=(offset,values)=>values.forEach((v,i)=>word(offset+i*4,v))
    fields(0,[0x504d444d,42899,3,32])
    fields(32,[7,56,system,15,24,misc,4,csd-list,list])
    fields(system,[6<<16,0x01010000,5,1,2600,2,csd])
    fields(misc,[24,1,pid])
    word(list,images.length)
    let pos=names
    for(const [i,[name,image]] of images.entries()){
        fields(list+4+i*108,[image.base,0,image.size,0,0,pos])
        word(pos,name.length*2)
        for(let j=0;j<name.length;j++)view.setUint16(pos+4+2*j,name.charCodeAt(j),true)
        pos+=stringBytes(name)
    }
    return bytes
}

function coreProcessError(handles,id,required){
    if(id===0xffffffff)return 0
    const item=handles.get(id)
    if(item?.process!==1)return 6
    return item.access===undefined||(item.access&required)===required?0:5
}

// A guest token never carries host privileges. A known LUID can be looked
// up even though the empty token cannot enable it.
function coreProcessToken(handles,next,view,read,error){
    const valid=(p,n)=>coreGuestRange(view,p,n)
    const fail=code=>{error(code);return 0}
    const put=(p,x)=>view.setUint32(p,x,true)
    const ids=new Map([['sedebugprivilege',20],['seincreasequotaprivilege',5],
        ['sebackupprivilege',17],['serestoreprivilege',18],['seshutdownprivilege',19],
        ['sesystemtimeprivilege',12],['seincreasebasepriorityprivilege',14]])
    return {
        open(id,access,out){
            const code=coreProcessError(handles,id,0x400)
            if(code)return fail(code)
            if(!valid(out,4))return fail(998)
            if(access&~0x28)return fail(5)
            const token=next()
            handles.set(token,{kind:'processToken',access})
            put(out,token)
            return 1
        },
        lookup(system,name,out){
            if(!valid(name,1)||!valid(out,8))return fail(998)
            let id
            try{
                if(system&&read(system))return fail(1722)
                id=ids.get(read(name).toLowerCase())
            }catch{return fail(998)}
            if(!id)return fail(1313)
            put(out,id);put(out+4,0)
            return 1
        },
        adjust(id,disable,state,size,previous,needed){
            const token=handles.get(id)
            if(token?.kind!=='processToken')return fail(6)
            const required=previous?0x28:0x20
            if((token.access&required)!==required)return fail(5)
            let count=0
            if(!disable){
                if(!valid(state,4))return fail(998)
                count=view.getUint32(state,true)
                if(!valid(state,4+12*count))return fail(998)
            }
            if(previous){
                if(!valid(needed,4))return fail(998)
                put(needed,4)
                if(size<4)return fail(122)
                if(!valid(previous,4))return fail(998)
                put(previous,0)
            }
            error(count?1300:0)
            return 1
        }
    }
}

function coreProcessStatus(handles,view,id,out,error){
    const code=coreProcessError(handles,id,0x400)
    if(code||!coreGuestRange(view,out,4)){error(code||998);return 0}
    view.setUint32(out,259,true)
    return 1
}

// Offline dialogs choose the default button. No browser modal or nested
// message loop is entered. The caller remains responsible for diagnostics.
function coreMessageChoice(style){
    const sets=[[1],[1,2],[3,4,5],[6,7,2],[6,7],[4,2],[2,10,11]]
    const row=sets[style&15]??sets[0]
    return row[style>>>8&15]??row[0]
}

// Directory changes are process-local. Use the same canonical keys as the
// mounted guest filesystem and wake waiters only after a successful mutation.
function coreDirectoryChanges(handles,next,notify,error){
    const fail=code=>{error(code);return 0}
    function open(path,recursive,mask,exists){
        if(!mask||mask&~0x17f){fail(87);return -1}
        if(!path||!exists(path)){fail(3);return -1}
        const id=next()
        handles.set(id,{kind:'change',prefix:path+'/',recursive:!!recursive,mask,signaled:false})
        return id
    }
    function change(path,bits){
        for(const h of handles.values()){
            if(h?.kind!=='change'||h.signaled||!(h.mask&bits)||!path.startsWith(h.prefix))continue
            if(!h.recursive&&path.indexOf('/',h.prefix.length)>=0)continue
            h.signaled=true
            notify(h)
        }
    }
    function reset(id,close){
        const h=handles.get(id)
        if(h?.kind!=='change')return fail(6)
        if(close)handles.delete(id)
        else h.signaled=false
        return 1
    }
    return {open,change,reset}
}

// A handle can disappear while the scheduler still owns a task. Keep the
// task object, not its numeric handle, in pending waits and saved contexts.
function coreKernelHandles({handles,next,threads,pid,view,error,start,clock}){
    const fail=(code,result=0)=>{error(code);return result}
    const add=object=>{
        const id=next()
        handles.set(id,object)
        return id
    }
    const thread=id=>id===0xfffffffe?threads.current:handles.get(id)
    const waited=value=>value===-1?fail(6,-1):value
    // Process-wide guest metadata only. Never change host scheduling.
    const classes=new Set([0x20,0x40,0x80,0x100,0x4000,0x8000])
    const levels=new Set([-15,-2,-1,0,1,2,15])
    let priorityClass=0x20
    return {
        priority(id,value){
            const query=value===undefined
            const status=coreProcessError(handles,id,query?0x400:0x200)
            if(status)return fail(status)
            if(query)return priorityClass
            if(!classes.has(value))return fail(87)
            priorityClass=value
            return 1
        },
        threadPriority(id,value){
            const task=thread(id)
            const query=value===undefined
            if(task?.kind!=='thread')return fail(6,query?0x7fffffff:0)
            if(query)return task.priority??0
            if(task.done)return fail(5)
            if(!levels.has(value|0))return fail(87)
            task.priority=value|0
            return 1
        },
        restorePriority(value=0x20,level=0){
            if(!levels.has(level))throw Error('invalid guest thread priority')
            if(!classes.has(value))throw Error('invalid guest process priority')
            priorityClass=value
            threads.current.priority=level
        },
        process(access,inherit,target){
            if(target!==pid)return fail(87)
            return add({process:1,access,inherit:!!inherit})
        },
        create(size,entry,arg,flags,out){
            if(out&&!coreGuestRange(view,out,4))return fail(998)
            const task=threads.create(entry,arg,size,!!(flags&4))
            if(!task)return fail(8)
            const handle=add(task)
            if(out)view.setUint32(out,task.id,true)
            return handle
        },
        resume(id){
            const task=handles.get(id)
            if(task?.kind!=='thread')return fail(6,-1)
            const count=task.suspended
            if(count)task.suspended--
            return count
        },
        terminate(id,code){
            const status=threads.terminate(thread(id),code)
            return status?fail(status):1
        },
        status(id,out){
            const task=thread(id)
            if(task?.kind!=='thread')return fail(6)
            if(!coreGuestRange(view,out,4))return fail(998)
            view.setUint32(out,task.done?task.code:259,true)
            return 1
        },
        times(process,id,creation,exit,kernel,user){
            if(process){
                const status=coreProcessError(handles,id,0x400)
                if(status)return fail(status)
            }else if(thread(id)?.kind!=='thread')return fail(6)
            if(![creation,exit,kernel,user].every(p=>coreGuestRange(view,p,8)))return fail(998)
            // Guest clock approximation, no per-thread CPU accounting.
            view.setBigUint64(creation,coreFileTime(Math.floor(clock.timeOrigin+start)),true)
            view.setBigUint64(exit,0n,true)
            view.setBigUint64(kernel,0n,true)
            view.setBigUint64(user,BigInt(Math.floor((clock.now()-start)*10000)),true)
            return 1
        },
        sync(kind,name,initial,limit){
            return coreOpenSync(handles,next,kind,name,()=>{
                if(kind==='CreateMutexA')return {locked:+!!initial,owner:initial?threads.id:0}
                if(kind==='CreateEventA')return {manual:!!initial,signaled:!!limit}
                if(kind!=='CreateSemaphoreA')throw Error(kind)
                return (initial|0)>=0&&(limit|0)>0&&initial<=limit?{count:initial,max:limit}:null
            },error)
        },
        wait(id,timeout){
            const object=handles.get(id)
            return object?waited(threads.wait(object,timeout)):fail(6,-1)
        },
        waitMany(count,address,all,timeout){
            if(!count||count>64||!coreGuestRange(view,address,count*4))return fail(87,-1)
            const ids=Array.from({length:count},(_,i)=>view.getUint32(address+4*i,true))
            if(new Set(ids).size!==count)return fail(87,-1)
            return waited(threads.waitMany(ids.map(id=>handles.get(id)),!!all,timeout))
        }
    }
}

function coreCleanupThread(handles,id,release,services){
    for(const service of services)service.exit(id)
    for(const prefix of ['ws.hostent.','ws.inet_ntoa.','ws.protoent.','ws.servent.','crt.tm.','crt.asctime.','crt.strerror.']){
        const key=prefix+id
        if(handles.has(key)){release(handles.get(key));handles.delete(key)}
    }
    coreThreadExit(handles,id)
}

// In-session DATA_BLOB round trips only. This format is private to
// this VM unless the launcher supplies a lasting key. Other records fail closed.
function sessionProtection({guest,get,put,alloc,release,teb,secret}){
    const buffers=new Map()
    let key
    function free(ptr){
        if(!ptr)return 0
        const length=buffers.get(ptr)
        if(length===undefined)return ptr
        guest.fill(0,ptr,ptr+length)
        buffers.delete(ptr)
        release(ptr)
        return 0
    }
    function copy(bytes){
        const ptr=alloc(bytes.length||1)
        guest.set(bytes,ptr)
        buffers.set(ptr,bytes.length)
        return ptr
    }
    function valid(p,n){return p>0&&p+n<=guest.length}
    function blob(p,limit=1048576){
        if(!valid(p,8))throw Error()
        const n=get(p),src=get(p+4)
        if(n>limit||n&&!valid(src,n))throw Error()
        return guest.slice(src,src+n)
    }
    async function invoke(name,[input,description,entropy,reserved,prompt,flags,output]){
        const seal=name==='CryptProtectData'
        const fail=code=>{put(teb+52,code);return 0}
        if(!valid(output,8))return fail(87)
        put(output,0);put(output+4,0)
        if(!seal&&description){
            if(!valid(description,4))return fail(87)
            put(description,0)
        }
        if(reserved||prompt||flags&~1)return fail(50)
        let data,aad,label=new Uint8Array(2)
        try{
            data=blob(input,seal?1048576:1048576+65564)
            aad=entropy?blob(entropy):new Uint8Array()
            if(seal&&description){
                let end=description
                while(true){
                    if(!valid(end,2)||end-description>=65534)return fail(87)
                    end+=2
                    if(!guest[end-2]&&!guest[end-1])break
                }
                label=guest.slice(description,end)
            }
        }catch{return fail(87)}
        let ptr=0
        try{
            const subtle=globalThis.crypto.subtle
            key??=secret?subtle.importKey('raw',secret,'AES-GCM',false,['encrypt','decrypt']):
                subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
            if(seal){
                const iv=crypto.getRandomValues(new Uint8Array(12))
                const plain=new Uint8Array(2+label.length+data.length)
                new DataView(plain.buffer).setUint16(0,label.length,true)
                plain.set(label,2);plain.set(data,2+label.length)
                const encrypted=await subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},await key,plain)
                data=new Uint8Array(iv.length+encrypted.byteLength)
                data.set(iv);data.set(new Uint8Array(encrypted),iv.length)
            }else{
                if(data.length<32)return fail(13)
                const plain=await subtle.decrypt({name:'AES-GCM',iv:data.subarray(0,12),additionalData:aad},await key,data.subarray(12))
                const n=new DataView(plain).getUint16(0,true)
                label=new Uint8Array(plain,2,n)
                data=new Uint8Array(plain,2+n)
            }
            ptr=copy(data)
            if(!seal&&description)put(description,copy(label))
            put(output,data.length);put(output+4,ptr)
            return 1
        }catch{free(ptr);return fail(13)}
    }
    return {invoke,free}
}

// Project desired access onto FILE_SHARE_READ, WRITE and DELETE. Attribute
// queries alone take no data access and do not reserve a share category.
function coreFileAccess(access){
    return (access&0xb0000021?1:0)|(access&0x50000006?2:0)|(access&0x10010000?4:0)
}

function coreShareAllowed(handles,file,access,share){
    if(!file)return true
    const requested=coreFileAccess(access)
    if(!requested)return true
    for(const h of handles.values()){
        if(h?.f!==file||h.access===undefined)continue
        const held=coreFileAccess(h.access)
        if(held&&((requested&~h.share)||(held&~share)))return false
    }
    return true
}

function coreOpenFile(path,access,share,disposition,flags,{fs,handles,next,recordings,mappings,error}){
    const fail=code=>{error(code);return -1}
    if(disposition<1||disposition>5||share&~7)return fail(87)
    if(disposition===5&&!(access&0x50000002))return fail(5)
    const file=fs.stat(path)
    if(file&&disposition===1)return fail(80)
    const truncate=disposition===2||disposition===5
    if(file?.readOnly&&(access&0x50000006||truncate))return fail(5)
    if(recordings.has(file))return fail(32)
    if(truncate&&mappings.active(file))return fail(1224)
    // Test both directions before fs.open can truncate or notify watchers.
    if(!coreShareAllowed(handles,file,truncate?access|2:access,share))return fail(32)
    const h=fs.open(path,disposition)
    if(!h)return fail(file?80:2)
    h.overlapped=!!(flags&0x40000000)
    h.access=access
    h.share=share
    const id=next()
    handles.set(id,h)
    if(file&&(disposition===2||disposition===4))error(183)
    return id
}


// One explicit observer per guest process. It receives copies of guest state,
// never references to writable CPU or memory views.
function coreGuestDebugger(){
    let receiver
    return {
        attach(callback){
            if(typeof callback!=='function')throw new TypeError('guest debug callback required')
            if(receiver)throw Error('guest debugger already attached')
            const token={callback}
            receiver=token
            return ()=>{if(receiver===token)receiver=undefined}
        },
        get attached(){return !!receiver},
        output(message,thread,registers){
            if(receiver)receiver.callback({message,thread,registers:Array.from(registers)})
        }
    }
}

// Keep the process-relative tick count separate from wall time and the
// absolute monotonic performance counter. Each API reads at most one clock.
function coreClock(view,api,out,start,monotonic=()=>performance.now(),wall=Date.now){
    switch(api){
    case 'timeGetTime':case 'GetTickCount':case 'clock':
        return Math.floor(monotonic()-start)>>>0
    case 'QueryPerformanceCounter':case 'QueryPerformanceFrequency':
        view.setBigUint64(out,api==='QueryPerformanceFrequency'?1000000n:BigInt(Math.floor(monotonic()*1000)),true)
        return 1
    case 'GetSystemTimeAsFileTime':
        view.setBigUint64(out,coreFileTime(wall()),true)
        return 0
    case 'time':{
        const seconds=Math.floor(wall()/1000)
        if(out)view.setUint32(out,seconds,true)
        return seconds
    }
    default:throw Error('unexpected guest clock '+api)
    }
}
// End RecompCore
import {localJoinArgs} from './transport.mjs'
import {isFrameLimiter} from './timing.mjs'
import {audio,functions as audioFunctions} from './audio.mjs'
import {copyBounded,findByte,compareBytes,tokenizer,ctype1,formatter,decimalToken} from './strings.mjs'
import {codec} from './codec.mjs'
import {scheduler,networkTurns} from './threads.mjs'

// The cumulative counter includes every frame. Keep slice limits and
// scheduling intact, but don't end a live game after a fixed number of steps.
export function executionLimit(name,{interactive,d3dx,longRun}){
    if(interactive&&d3dx&&longRun&&name==='BF2.exe')return Infinity
    return d3dx?(longRun?120000000000:12000000000):400000000
}
import {internetJoinArgs} from './directory.mjs'
import {offline} from './offline.mjs'
import {bindingPoll,directInput,messages,virtualKey,asciiKey,guestKey,keyScan} from './input.mjs'
import {graphics} from './d3d9.mjs'
import {mount} from "./files.mjs"
const hex=x=>'0x'+(x>>>0).toString(16)
// Read runtime/initializers.cpp's wasm32 records. Symbols may be imported
// by ordinal and exported without a name.
export function moduleTable(w){
    const bytes=new Uint8Array(w.memory.buffer),words=new Uint32Array(bytes.buffer)
    const decoder=new TextDecoder()
    function string(address){
        if(!address)return null
        const end=bytes.indexOf(0,address)
        if(end<0)throw Error('invalid module string')
        return decoder.decode(bytes.subarray(address,end))
    }
    const count=w.module_count(),table=w.module_table()>>>2
    if(!count||table+8*count>words.length)throw Error('invalid module table')
    const modules={}
    for(let i=0;i<count;i++){
        const at=table+i*8
        const [label,base,size,entry,imp,ni,exp,ne]=words.subarray(at,at+8)
        const name=string(label)
        if(!name||name in modules||base+size>0x9000000||entry>=size||
           imp+16*ni>bytes.length||exp+12*ne>bytes.length)throw Error('invalid module '+name)
        const imports=[],exports=[]
        for(let j=0;j<ni;j++){
            const p=(imp>>>2)+4*j
            imports.push([words[p],string(words[p+1]),string(words[p+2])??words[p+3]])
        }
        for(let j=0;j<ne;j++){
            const p=(exp>>>2)+3*j
            exports.push([words[p],string(words[p+1]),words[p+2]])
        }
        modules[name]={base,size,entry,imports,exports}
    }
    return modules
}

// Keep the last twelve host calls in chronological order on export.
// Reuse rows in place and detach both snapshots and restored checkpoint data.
export function importTrace(){
    const rows=Array.from({length:12},()=>[0,0,''])
    let next=0,count=0
    function record(last,ret,key){
        const row=rows[next]
        if(row.length!==3)row.length=3
        row[0]=last;row[1]=ret;row[2]=key
        if(++next===12)next=0
        if(count<12)count++
        return row
    }
    function recent(){
        return Array.from({length:count},(_,i)=>{
            const row=rows[(next+12-count+i)%12].slice()
            if(typeof row[0]==='number'){
                row[0]=hex(row[0]);row[1]=hex(row[1])
            }
            return row
        })
    }
    function restore(saved){
        next=count=0
        for(const [last,ret,key,...extra] of saved)record(last,ret,key).push(...extra)
    }
    return {record,recent,restore,latest:()=>rows[next?next-1:11]}
}
// Read binary64 words directly to preserve signaling NaNs and signed zero.
export function fpclass(lo,hi){
    const exp=(hi>>>20)&2047,frac=(hi&0xfffff)||lo,negative=hi>>>31
    if(exp===2047)return frac?(hi&0x80000?2:1):negative?4:512
    if(exp)return negative?8:256
    if(frac)return negative?16:128
    return negative?32:64
}
// Synchronous Wasm import, private to this worker. No callbacks between
// writing a float and reading its adjacent representation.
const adjacentFloat=new Float32Array(1)
const adjacentBits=new Uint32Array(adjacentFloat.buffer)
export function nextafterf(x,y){
    if(Number.isNaN(x+y)||x===y)return x===y?y:NaN
    if(!x)return Math.sign(y)*2**-149
    adjacentFloat[0]=x
    adjacentBits[0]+=(x<y)===(x>0)?1:-1
    return adjacentFloat[0]
}
// RecompCore: system_parameters
// XP guest settings only. Never change browser or host accessibility settings.
// Registry writes and WM_SETTINGCHANGE broadcasts are outside this virtual desktop.
function coreSystemParameters(view,error){
    const state=new Map()
    const fail=n=>{error(n);return 0}
    const valid=(p,n)=>Number.isInteger(p)&&p>0&&p<=view.byteLength-n
    const read=p=>view.getUint32(p,true)
    const write=(p,n)=>view.setUint32(p,n,true)
    function invoke(action,size,p,flags){
        if(flags&~3)return fail(87)
        if(action===0x30){
            if(!valid(p,16))return fail(998)
            // Match BF2's fixed 1024x768 desktop profile.
            for(const [i,n] of [0,0,1024,768].entries())write(p+4*i,n)
            return 1
        }
        if(action===0x2001){
            state.set(0x2000,p>>>0)
            return 1
        }
        if(action===0x10||action===0x5e||action===0x2000){
            if(!valid(p,4))return fail(998)
            write(p,state.get(action)??0)
            return 1
        }
        // FILTERKEYS, TOGGLEKEYS and STICKYKEYS use consecutive GET/SET pairs.
        const key=action&~1
        if(![0x32,0x34,0x3a].includes(key))return fail(50)
        const bytes=key===0x32?24:8
        if(size!==bytes)return fail(87)
        if(!valid(p,bytes))return fail(998)
        if(read(p)!==bytes)return fail(87)
        if(action===key){
            const fields=state.get(key)
            for(let i=1;i<bytes/4;++i)write(p+4*i,fields?.[i-1]??(i===1?2:0))
        }else{
            const fields=[]
            for(let i=1;i<bytes/4;++i)fields.push(read(p+4*i))
            state.set(key,fields)
        }
        return 1
    }
    return {invoke,state}
}
// End RecompCore

// RecompCore: kernel
// One handle namespace per guest process. The checkpoint retains the Map
// contents and next ID separately, including aliases to a shared object.
// The scheduler swaps TEB bytes at this address when changing guest threads.
function coreKernelState(view,teb){
    const handles=new Map()
    let serial=0x200
    return {
        handles,
        next:()=>serial++,
        get serial(){return serial},
        set serial(value){serial=value},
        getLastError:()=>view.getUint32(teb+52,true),
        setLastError:code=>view.setUint32(teb+52,code,true)
    }
}

// One byte per aligned slot on pages that actually contain small objects.
// Zero means absent. Large and unaligned allocations keep the sparse map.
// The diagnostic serializer continues using the original Map format.
function allocationSizes(){
    const pages=[],large=new Map()
    return {
        set(a,n){
            if(n<=4080&&!(a&15)){
                const page=pages[a>>>20]??=new Uint8Array(65536)
                page[(a>>>4)&65535]=n>>>4
            }else large.set(a,n)
        },
        get(a){
            const units=!(a&15)&&pages[a>>>20]?.[(a>>>4)&65535]
            return units?units*16:large.get(a)
        },
        take(a){
            const page=pages[a>>>20],slot=(a>>>4)&65535
            const units=!(a&15)&&page?.[slot]
            if(units){
                page[slot]=0
                return units*16
            }
            const size=large.get(a)
            large.delete(a)
            return size
        },
        delete(a){
            const page=pages[a>>>20],slot=(a>>>4)&65535
            if(!(a&15)&&page?.[slot])page[slot]=0
            else large.delete(a)
        },
        snapshot(){return {pages,large}},
        restore(state){Object.assign(pages,state.pages);for(const [p,n] of state.large)large.set(p,n)},
        clear(){pages.length=0;large.clear()}
    }
}
// Keep the checkpoint Map authoritative. The small bins are references
// to its arrays and must be rebuilt after restoring a checkpoint.
function guestHeap(capacity,save=false){
    const live=save?new Map():allocationSizes(),bins=new Map()
    // Keep normal allocation order stable across DLL startup. Superseded
    // callback arrays are free, available to the heap's fallback allocator.
    const retired=new Map()
    function retire(a){
        const size=live.get(a)
        if(!size)throw Error('invalid retired allocation')
        live.delete(a)
        retired.set(a,size)
    }
    const small=new Array(256)
    let heap=0x9000000
    function reindex(){
        small.fill(undefined)
        for(const [n,list] of bins)if(n<=4080)small[n>>>4]=list
    }
    function release(a){
        if(!a)return
        const n=save?live.get(a):live.take(a)
        if(!n)throw Error('invalid free '+hex(a))
        if(save)live.delete(a)
        recycle(a,n)
    }
    function recycle(a,n){
        let list=n<=4080?small[n>>>4]:bins.get(n)
        if(!list){
            list=[]
            bins.set(n,list)
            if(n<=4080)small[n>>>4]=list
        }
        list.push(a)
    }
    // Only enter this path when the bump allocator cannot satisfy a request.
    // Disconnect releases blocks in a different size mix from the next map.
    function splitFree(n){
        let size=Infinity,choice
        for(const [length,list] of bins){
            if(list.length&&length>=n&&length<size){size=length;choice=list}
        }
        if(!choice)return 0
        const a=choice.pop()
        if(size>n)recycle(a+n,size-n)
        live.set(a,n)
        return a
    }
    function coalesce(){
        // Merge only adjacent free ranges. Neither live guest pointers nor
        // the reserved address gap between the two arenas can move.
        const starts=new Map(),ends=new Map()
        for(const [size,list] of bins)for(const a of list){
            const b=a+size,lo=ends.get(a)??a,hi=starts.get(b)??b
            ends.delete(a)
            starts.delete(b)
            starts.set(lo,hi)
            ends.set(hi,lo)
        }
        bins.clear()
        small.fill(undefined)
        for(const [lo,hi] of starts){
            if(hi===heap)heap=lo
            else recycle(lo,hi-lo)
        }
    }
    // Commit the arena transition only when the allocation succeeds.
    function allocationBase(n){
        return heap<0x10000000&&n>0xe000000-heap?0x10000000:heap
    }
    function alloc(n){
        // Bound the integer fast path before rounding, including calloc
        // products that could wrap back to a valid small allocation.
        n=(n>>>0)===n&&n<=0x3fffffff ? ((n+15)&~15)||16 : Math.ceil(Math.max(1,n)/16)*16
        const list=n<=4080?small[n>>>4]:bins.get(n)
        if(list&&list.length){
            const a=list.pop()
            live.set(a,n)
            return a
        }
        // Preserve the original stack, synthetic DLLs, TEB and import page.
        let a=allocationBase(n)
        if(n>capacity-a){
            if(!Number.isSafeInteger(n)||n>capacity)throw Error('heap exhausted '+n)
            for(const [ptr,size] of retired)recycle(ptr,size)
            retired.clear()
            const block=splitFree(n)
            if(block)return block
            coalesce()
            a=allocationBase(n)
            if(n>capacity-a){
                const merged=splitFree(n)
                if(merged)return merged
                throw Error('heap exhausted '+n)
            }
        }
        heap=a+n
        live.set(a,n)
        return a
    }
    return {live,bins,release,alloc,reindex,retired,retire,get top(){return heap},set top(value){heap=value},
        used:()=>heap-0x9000000-(heap>=0x10000000?0x2000000:0)}
}
// End RecompCore
export {allocationSizes,guestHeap}

// A diagnostic Wasm build samples complete compiled dispatches. Retain
// numeric control flow and step totals only, without registers or RAM.
export function dispatchSampler(){
    const groups=new Map()
    let samples=0,steps=0
    function record(entry,last,next,n){
        const key=entry+','+last+','+next
        let row=groups.get(key)
        if(!row)groups.set(key,row=[entry>>>0,last>>>0,next>>>0,0,0])
        row[3]++
        row[4]+=n
        samples++
        steps+=n
    }
    function take(){
        const rows=Array.from(groups.values())
        const top=rows.sort((a,b)=>b[3]-a[3]).slice(0,8192)
        const bySteps=rows.sort((a,b)=>b[4]-a[4]).slice(0,128)
        const result={samples,steps,distinct:rows.length,top,bySteps}
        groups.clear()
        samples=steps=0
        return result
    }
    return {record,take}
}

export async function load(read,assets,options={}){
    const paths={cwd:'D:/BF2'}
    const fs=mount(assets,paths,(path,bits)=>changes.change(path,bits))
    const fullPath=fs.resolve
    const codecBytes=options.d3dx?await read('codec.wasm'):null
    if(options.profiles)fs.restoreProfiles(await options.profiles.read())
    let saving,pendingProtection
    function flushFile(file){
        if(!coreDrain(fs,file,guest,crtError))return false
        if(options.profiles&&file?.profile&&file.dirty)saving=options.profiles.write(fs.saveProfiles())
        if(file?.effect&&file.dirty)assets.effects.save(file.effect,file.f.data)
        return true
    }
    function closeHandle(id,api){
        const file=options.streaming&&handles.get(id)?.f?.i
        const ok=coreCloseHandle(handles,id,api,flushFile)
        if(ok&&file!==undefined)options.streaming?.closed(file,handles)
        return ok
    }
    const start=performance.now()
    const env=Object.assign(Object.create(Math),{ticks:()=>performance.now()*2000000,nextafterf,ldexp:coreLdexp})
    const bursts=options.clockBursts
    const clockSites=bursts&&new Set()
    if(bursts)env.ticks=()=>{
        const now=performance.now()
        if(bursts.active&&clockSites.has(r[8])){
            const sp=r[4],pc=get(sp)
            const limiter=isFrameLimiter(pc,sp,r[5],view)
            bursts.read(pc,sp,w.count(),now,limiter)
        }
        return now*2000000
    }
    const costs=options.profile?.cost?new Map():null
    if(costs)env.dispatch_cost=(pc,steps,lookup,body)=>{
        let row=costs.get(pc)
        if(!row)costs.set(pc,row={pc:hex(pc),crossings:0,steps:0,lookup:0,body:0})
        row.crossings++
        row.steps+=steps
        // The existing clock uses two million ticks per millisecond.
        row.lookup+=lookup/2000000
        row.body+=body/2000000
    }
    env.crt_service=(kind,a,b,c,d)=>{
        if(kind===17)return crtMalloc(a>>>0)
        if(kind===18){release(a>>>0);return 0}
        if(kind===19)return fread(a>>>0,b>>>0,c>>>0,d>>>0)
        if(kind===38)return coreGetByte(fs,handles.get(a>>>0),crtError)
        if(kind>=41&&kind<=47)return video.invokeQueued(a>>>0,b>>>0,kind-40)
        throw Error('invalid CRT service')
    }
    // Inline services run inside w.run(). Report their inclusive time
    // separately without changing the total charged to the caller.
    const inlineTimes=options.profile?.time?new Map():null
    if(inlineTimes){
        const service=env.crt_service
        env.crt_service=(kind,a,b,c,d)=>{
            const key=kind>=41?a:kind
            let row=inlineTimes.get(key)
            if(!row){
                const name=kind>=41?imports.get(a)?.join('!')??hex(a):
                    ({17:'alloc',18:'release',19:'fread',38:'getc'})[kind]
                inlineTimes.set(key,row={name,calls:0,ms:0})
            }
            const start=performance.now()
            const value=service(kind,a,b,c,d)
            row.ms+=performance.now()-start
            row.calls++
            return value
        }
    }
    let dispatches
    if(options.profile?.time)env.dispatch_edge=(entry,last,next,n)=>{
        if(!dispatches)dispatches=dispatchSampler()
        dispatches.record(entry,last,next,n)
    }
    const instance=options.compiled?await WebAssembly.instantiate(options.compiled,{env}):
        (await WebAssembly.instantiate(await read(options.d3dx?'bf2fx.wasm':'bf2.wasm'),{env})).instance
    const w=instance.exports
    if(costs&&!w.take_cost_samples)throw Error('profile-cost requires a BF2_COST_PROFILE build')
    const dec=new TextDecoder()
    if(!w.initialize_sections||!w.module_table||!w.module_count)
        throw Error('Wasm lacks embedded BF2 initializers. Rebuild with ./build.sh wasm.')
    const modules=moduleTable(w)
    w.initialize_sections()
    const guest=new Uint8Array(w.memory.buffer,w.guest(),w.capacity?.()??0x10000000)
    const strtok=tokenizer(guest)
    const view=new DataView(guest.buffer,guest.byteOffset,guest.length)
    const get=a=>view.getUint32(a,true), put=(a,v)=>view.setUint32(a,v,true)
    const writable=(ptr,size)=>ptr!==0&&size<=guest.length-ptr
    const r=new Uint32Array(w.memory.buffer,w.regs(),9)
    const symbols=new Map(),imports=new Map(),lookup=new Map()
    for(const [name,m] of Object.entries(modules)){
        lookup.set(name.toLowerCase(),m.base)
        for(const [offset,s,ord] of m.exports){
            for(const key of [s,ord])if(key!=null)symbols.set(name.toLowerCase()+'!'+key,m.base+offset)
        }
    }
    const teb=0xfe00000
    const kernelState=coreKernelState(view,teb)
    const parameters=coreSystemParameters(view,kernelState.setLastError)
    const {handles}=kernelState
    const pool=guestHeap(guest.length,!!options.save)
    const {alloc,release,live,bins}=pool
    const processMemory=coreMemory(guest,pool,kernelState.setLastError)
    function text(s){
        const bytes=new TextEncoder().encode(s+'\0'),a=alloc(bytes.length)
        guest.set(bytes,a);return a
    }
    const crtLocale=coreCrtLocale(view,coreSingleBytePages[1252],ctype1)
    const formatGuest=formatter(guest,view,get,str)
    function str(a){
        const z=guest.indexOf(0,a)
        if(z<0||z-a>65535)throw Error('string '+hex(a))
        return dec.decode(guest.subarray(a,z))
    }
    const command='BF2.exe +modPath mods/bf2 +fullscreen 0'+(options.internet?internetJoinArgs(options.internet):options.lan&&options.join?
        localJoinArgs(options.join===true?2:options.join):options.oman?
        ' +szx 800 +szy 600 +restart 1 +hostServer 1 +playerName LocalPlayer +loadLevel Gulf_of_Oman +gameMode sp1 +maxPlayers 16':'')
    const args=command.split(' '),cmd=text(command)
    const pid=options.guestPid??1
    if(!Number.isInteger(pid)||pid<1||pid>0x7fffffff)throw Error('invalid guest PID')
    const argv=alloc(4*(args.length+1))
    const {envp,lookup:environment}=coreEnvironment(options.guestEnvironment,alloc,text,put)
    const variable=name=>{const p=environment(name);return p?str(p):undefined}
    const fmode=alloc(4),commode=alloc(4)
    args.forEach((s,i)=>put(argv+4*i,text(s)))
    put(argv+4*args.length,0)
    // One flag per CRT, shared only by importers of the same DLL.
    const data={_acmdln:alloc(4),_adjust_fdiv:alloc(8),_iob:alloc(640)}
    put(data._adjust_fdiv,0)
    put(data._adjust_fdiv+4,0)
    guest.fill(0,data._iob,data._iob+640)
    for(let fd=0;fd<3;fd++){
        const stream=data._iob+32*fd
        put(stream+12,fd===0?1:2) // _IOREAD or _IOWRT
        put(stream+16,fd)
    }
    put(data._acmdln,cmd)
    // threads.mjs swaps the first 16 KiB of the TEB reservation.
    // CRT data must stay process-wide and outside the allocation arenas.
    const hapticData=teb+0x5900
    const globals=coreCrtGlobals(guest,teb+0x4000,put)
    Object.assign(data,globals.slots)
    const zone=()=>globals.update(variable('TZ')??'')
    let west=zone()
    for(const m of Object.values(modules))for(const [off,dll,s] of m.imports){
        const key=dll.toLowerCase()+'!'+s
        if(!symbols.has(key)){
            if(lookup.has(dll.toLowerCase()))throw Error('missing export '+key)
            if(dll.toLowerCase()==='msvcr71.dll'&&Object.hasOwn(data,s)){
                symbols.set(key,data[s])
                // Retire the old callable slots without renumbering later imports.
                if(Object.hasOwn(globals.slots,s))imports.set(0xff00000+imports.size*16,[dll,null])
            }
            else if(key==='novinthfx.dll!Haptics'){
                symbols.set(key,hapticData)
                imports.set(0xff00000+imports.size*16,[dll,null])
            }
            else if(key==='msvcrt.dll!_adjust_fdiv')symbols.set(key,data._adjust_fdiv+4)
            else {
                const pc=0xff00000+imports.size*16
                symbols.set(key,pc);imports.set(pc,[dll,s])
            }
        }
        put(m.base+off,symbols.get(key))
    }
    // Adjacent to the process-wide CRT data, outside the swapped TEB.
    const deletePC=0xfff0020
    const exceptions=coreCrtExceptions(guest,teb+0x4800,get,put,crtAlloc,release,
        symbols.get('msvcr71.dll!?what@exception@@UBEPBDXZ'),deletePC)
    exceptions.initialize()
    const hapticDelete=0xfff0050
    const haptic=coreHapticObjects(guest,view,teb+0x4900,symbols,release,hapticDelete)
    const hapticSystem=coreHapticSystem(guest,view,hapticData,crtAlloc,release,haptic.standardName,options.hapticDevices)
    hapticSystem.initialize()
    const guestDebugger=coreGuestDebugger()
    const mixer=corePlaybackMixer(guest,options.audio)
    const sound=options.audio&&audio({guest,get,put,view,str,text,send:options.audio,resetMixer:mixer.reset})
    const device=sound&&{guid:text('BF2-WebAudio-001'),name:text('Web Audio'),driver:text('web-audio'),primary:text('Primary Sound Driver'),empty:text('')}
    if(sound)for(const name of audioFunctions){
        const pc=0xff00000+imports.size*16
        if(pc>=0xfff0000)throw Error('audio import capacity')
        symbols.set('bf2openal.dll!'+name,pc);imports.set(pc,['bf2openal.dll',name])
    }
    const records=[],trace=importTrace(),calls={},libs=new Map()
    const {recent}=trace
    // Index the verified local exports once. Synthetic handles are stable
    // across repeated LoadLibrary calls and restored diagnostic snapshots.
    const exportLibraries=new Set()
    for(const name of symbols.keys())exportLibraries.add(name.slice(0,name.indexOf('!')))
    const dynamicExports=[]
    function bindPsapi(sym,pc=0xff00000+imports.size*16){
        const key='psapi.dll!'+sym
        if(!['GetProcessMemoryInfo','GetPerformanceInfo'].includes(sym)||symbols.has(key)||
            pc!==0xff00000+imports.size*16||pc>=0xfff0000)throw Error('unexpected PSAPI binding')
        exportLibraries.add('psapi.dll')
        symbols.set(key,pc);imports.set(pc,['psapi.dll',sym])
        dynamicExports.push([sym,pc])
    }
    const librariesByHandle=new Map()
    function indexLibraryHandles(){
        librariesByHandle.clear()
        for(const [name,base] of lookup)librariesByHandle.set(base,name)
        for(const [name,base] of libs)librariesByHandle.set(base,name)
    }
    indexLibraryHandles()
    const protection=sessionProtection({guest,get,put,alloc,release,teb,secret:options.accountKey})
    put(teb,0xffffffff);put(teb+4,0xf000000);put(teb+8,0xe800000);put(teb+24,teb)
    const dirs=new Set(['c:','c:/windows','c:/windows/temp','d:','d:/bf2','c:/documents and settings','c:/documents and settings/player','c:/documents and settings/player/my documents'])
    function wideStr(ptr){
        const chars=[]
        for(let i=0;i<32768;i++){
            const v=view.getUint16(ptr+2*i,true)
            if(!v)return String.fromCharCode(...chars)
            chars.push(v)
        }
        throw Error('wide string too long')
    }
    const norm=fs.norm
    const directory=path=>dirs.has(norm(path))||fs.dir(path)
    const callbacks=[],attached=new Set(),attaching=[]
    let startupModule=0
    // Capture the relocated, import-bound image before the first DLL entry.
    // A subsequent LoadLibrary must not reuse mutable CRT or singleton state.
    // The section exporter omits PE headers. Verify these directory RVAs
    // against the mapped images with tools/resource_directories.py.
    const peDirectories={
        "BF2.exe":[4194304, 7303168, 6533120, 4360],
        "BF2Audio.dll":[83886080, 315392, 299008, 880],
        "msvcp71.dll":[12582912, 503808, 483328, 960],
        "d3dx9_25.dll":[138412032, 2437120, 2367488, 904],
        "d3dx9_24.dll":[142606336, 2326528, 2256896, 904]
    }
    const peResource=corePeResources(view,(ptr,module)=>{
        for(const [name,image] of Object.entries(modules)){
            const {base,size}=image,lib=name.toLowerCase()
            if(ptr?ptr<base||ptr>=base+size:base!==(module||modules['BF2.exe'].base))continue
            if(lib!=='bf2.exe'&&!attached.has(lib)&&!attaching.some(m=>m.lib===lib))return null
            const layout=peDirectories[name]
            if(!layout||layout[0]!==base||layout[1]!==size)return {base,size}
            return {base,size,rva:layout[2],bytes:layout[3]}
        }
    },coreSingleBytePages[1252],kernelState.setLastError)
    const unloadedImages=new Map(),references=new Map(),moduleEvents=[]
    function attach(lib,requested=lib,cleanup=8){
        if(attaching.some(item=>item.lib===lib))throw Error('recursive attach '+lib)
        if(attached.has(lib))return
        const base=lookup.get(lib),sp=r[4]
        const m=Object.values(modules).find(x=>x.base===base)
        for(const [,name] of m.imports){
            const dep=name.toLowerCase()
            if(lookup.has(dep)&&!attached.has(dep)&&dep!=='bf2.exe')
                return attach(dep,requested,cleanup)
        }
        if(!unloadedImages.has(lib))
            unloadedImages.set(lib,guest.slice(base,base+m.size))
        attaching.push({lib,base,sp,ret:get(sp),args:[...r],requested,cleanup})
        put(sp-16,0xfff0000);put(sp-12,base);put(sp-8,1);put(sp-4,0)
        r[4]=sp-16;r[8]=base+m.entry
    }
    const classes=new Map()
    let focus=0,cursor=0,cursorCount=0,cursorHideRequested=false
    const tls=new CoreTLS(()=>threads.id,kernelState.setLastError)
    const apartments=new CoreApartments()
    const clipboard=coreClipboard(guest,pool,()=>threads.id,kernelState.setLastError)
    function cleanupThread(id){
        coreCleanupThread(handles,id,release,[crtThreads,clipboard,apartments,tls,strtok])
    }
    const locale=alloc(128),ctype=alloc(514)+2
    function finishThread(code){
        if(threads.finish(threads.current.crtAutoClose?0:code))throw Error('invalid guest thread exit')
    }
    const initialSeed=options.coreSeed==null?1:options.coreSeed>>>0
    let seed=initialSeed,active=alloc(4)
    const fileMappings=processMemory.fileMappings(handles,kernelState.next,fs)
    const userRegistry=coreUserRegistry(guest,{handles,next:kernelState.next,put,get})
    const processToken=coreProcessToken(handles,kernelState.next,view,str,kernelState.setLastError)
    const gdi=coreGdi(guest,handles,kernelState.next,alloc,release)
    for(let i=0;i<128;i++)view.setUint16(ctype+i*2,(i>=65&&i<=90?1:0)|(i>=97&&i<=122?2:0)|(i>=48&&i<=57?4:0)|(i===32||i>=9&&i<=13?8:0)|(i<32||i===127?32:0)|(i===32?64:0)|(/[0-9A-Fa-f]/.test(String.fromCharCode(i))?128:0)|(/[!-/:-@[-`{-~]/.test(String.fromCharCode(i))?16:0),true)
    // Diagnostic factory checkpoint or offline menu startup cache. No Wasm
    // code, function table or host pointers are restored from the snapshot.
    const cpuBytes=new Uint8Array(w.memory.buffer,w.regs(),w.cpu_bytes())
    w.enter(0,0)
    const scheduleStats=options.profile?.time?{attempts:0,kept:0,saves:0,restores:0,selfRestores:0}:undefined
    const threads=scheduler({pid,onExit:cleanupThread,stats:scheduleStats,cpu:cpuBytes,blank:cpuBytes.slice(),guest,teb,get,put})
    const kernelHandles=coreKernelHandles({handles,next:kernelState.next,threads,pid,view,
        error:kernelState.setLastError,start,clock:performance})
    const changes=coreDirectoryChanges(handles,kernelState.next,h=>threads.notify(h),kernelState.setLastError)
    const crtThreads=coreCrtThreads(threads,handles,kernelState.next,put,writable,crtError)
    const terminal=coreConsole(guest,handles,kernelState.next,kernelState.setLastError,threads.block)
    let quantum=0
    // Track each disabled service separately. Failed initialization must never
    // leave an active server pointer or dispatch a guest audio callback.
    const voiceObjects=new Map()
    function voiceObject(self){
        if(!coreGuestRange(guest,self,32)||!voiceObjects.has(self))throw Error('invalid voice object')
        return voiceObjects.get(self)
    }
    let binkError='Bink decoder unavailable',binkMessage=0
    const collections={desktopParameters:parameters.state,voiceObjects,live,bins,retired:pool.retired,handles,libs,classes,dirs,attached,used:fs.used,
        userKeys:userRegistry.keys,clipboard:clipboard.state,tlsSlots:tls.slots,apartments:apartments.threads,regions:processMemory.regions,heapBlocks:processMemory.blocks}
    let restoredSteps=0
    function saveRoot(){
        if(attaching.length)throw Error('busy loader')
        // Copy only nonzero 64 KiB pages. The remaining reserved memory
        // belongs to the fresh instance and is cleared on restore.
        const pages=[]
        if(tape){
            const words=new Uint32Array(guest.buffer,guest.byteOffset,guest.length/4)
            for(let i=0;i<words.length;i+=16384){
                for(let j=i;j<i+16384;j++)if(words[j]){
                    pages.push([i*4,guest.slice(i*4,i*4+65536)])
                    break
                }
            }
        }
        return (options.save||options.snapshot.save)({cpu:cpuBytes.slice(),guest:tape?null:guest,
            ...(tape?{pages,audio:sound?.snapshot(),log:tape.stop(),sizes:live.snapshot()}:{}),profiles:fs.saveProfiles(),collections:tape?{...collections,live:[]}:collections,
            root:{paths:{...paths},priorityClass:kernelHandles.priority(0xffffffff),
                threadPriority:kernelHandles.threadPriority(0xfffffffe),binkError,binkMessage,dynamicExports,exceptionFilter:seh.snapshot(),crtGlobals:true,crtHuge:true,crtObjects:true,hapticData:true,west,importCount:imports.size,steps:w.count()+restoredSteps,moduleEvents,
                references,unloadedImages,profileAccess:fs.profileAccess},
            counters:[pool.top,focus,cursor,cursorCount,seed,active,kernelState.serial,cursorHideRequested],callbacks,records,trace:recent(),calls})
    }
    async function resume(state){
        if(!state.collections.tlsSlots)throw Error('Recreate the diagnostic checkpoint with BF2_CHECKPOINT=save')
        if(state.root){
            const root=state.root
            kernelHandles.restorePriority(root.priorityClass,root.threadPriority)
            Object.assign(paths,root.paths)
            binkError=root.binkError??binkError
            binkMessage=root.binkMessage??0
            for(const [sym,pc] of root.dynamicExports)bindPsapi(sym,pc)
            if(state.log){
                for(const [key,value] of state.collections.handles)handles.set(key,value)
                if(state.audio)sound.restore(state.audio)
                await tape.restore(state.log,options.gpu)
                tape=null
            }
            if(imports.size!==root.importCount)throw Error('checkpoint import table mismatch')
            for(const [name,count] of root.references)references.set(name,count)
            for(const [name,image] of root.unloadedImages)unloadedImages.set(name,image)
            for(const item of root.profileAccess)fs.profileAccess.add(item)
            moduleEvents.push(...root.moduleEvents)
            restoredSteps=root.steps
        }
        if(state.pages){
            guest.fill(0)
            for(const [offset,data] of state.pages)guest.set(data,offset)
            state.pages=null
            state.log=null
        }else guest.set(state.guest)
        cpuBytes.set(state.cpu)
        seh.restore(state.root?.exceptionFilter)
        if(!state.root?.crtObjects)exceptions.initialize()
        if(!state.root?.hapticData){
            hapticSystem.initialize()
            for(const m of Object.values(modules))for(const [off,dll,s] of m.imports)
                if(dll.toLowerCase()==='novinthfx.dll'&&s==='Haptics')put(m.base+off,hapticData)
        }
        if(state.root?.crtGlobals){
            west=state.root.west
            if(!state.root.crtHuge){
                put(data._HUGE,0);put(data._HUGE+4,0x7ff00000)
                for(const m of Object.values(modules))for(const [off,dll,s] of m.imports)
                    if(dll.toLowerCase()==='msvcr71.dll'&&s==='_HUGE')put(m.base+off,data._HUGE)
            }
        }
        else{
            // Old diagnostic roots stored callable placeholders in these IATs.
            coreCrtGlobals(guest,teb+0x4000,put)
            west=zone()
            for(const m of Object.values(modules))for(const [off,dll,s] of m.imports)
                if(dll.toLowerCase()==='msvcr71.dll'&&Object.hasOwn(globals.slots,s))
                    put(m.base+off,globals.slots[s])
        }
        if(imports.get(r[8])?.[1] !== (state.sizes?'CreateThread':'Direct3DCreate9'))throw Error('checkpoint mismatch')
        for(const [name,target] of Object.entries(collections)){
            target.clear()
            if((name==='desktopParameters'||name==='voiceObjects'||name==='retired'||name==='clipboard'||name==='userKeys')&&!state.collections[name])continue // older checkpoints
            for(const item of state.collections[name]){
                if(target instanceof Map||target===live)target.set(...item)
                else target.add(item)
            }
        }
        if(state.sizes)live.restore(state.sizes)
        pool.reindex()
        ;[pool.top,focus,cursor,cursorCount,seed,active,kernelState.serial,cursorHideRequested=false]=state.counters
        indexLibraryHandles()
        fs.restoreProfiles(state.profiles)
        callbacks.push(...state.callbacks);records.push(...state.records)
        trace.restore(state.trace);Object.assign(calls,state.calls)
        return execute('BF2.exe',true)
    }
    const fastCounters=[]
    const clockCounters=[]
    // Read the same field as the 1.5 game.lockFps getter at 0x5d1fa0.
    function frameCap(){
        const engine=get(0x986f48)
        return engine&&engine<=guest.length-0x98?get(engine+0x94):null
    }
    function clockReads(){
        let total=0
        for(const counter of clockCounters)total+=counter[0]
        return clockCounters.length?total:null
    }
    const allowFast=w.bind_fast&&!options.save&&!options.resume&&!globalThis.BF2_TRACE
    function bindFast(pc,key,kind){
        const ptr=w.bind_fast((pc-0xff00000)>>>4,kind)
        if(ptr){
            const counter=new Uint32Array(w.memory.buffer,ptr,1)
            fastCounters.push([key,counter])
            if(kind===15){clockCounters.push(counter);clockSites?.add(pc)}
        }
    }
    const bindQueued=allowFast&&w.fast_graphics?.()?
        (pc,key,n)=>{if(n>=1&&n<=7)bindFast(pc,key,40+n)}:undefined
    const recording=options.snapshot?(await import('./startup_snapshot.mjs')).journal({guest,get,alloc,release,wideStr,view}):null
    const video=graphics({imports,bindQueued,alloc,get,put,view,guest,handles,wideStr,release,...recording?.wrapped,gpu:options.gpu,recordShader:(event,blob)=>sources.push([event,blob])})
    const recordings=new Set()
    const avi=coreAvi({guest,view,get,put,str,video,release,limit:16777216,
        open(name){
            const path=fullPath(name),existing=fs.stat(path)
            if(!path.toLowerCase().endsWith('.avi')||fs.dir(path)||existing?.readOnly||
               existing&&(recordings.has(existing)||fileMappings.active(existing)||[...handles.values()].some(h=>h?.f===existing)))return null
            const file=fs.open(path,2)
            if(file)recordings.add(file.f)
            return file
        },
        commit(file,data){
            if(!recordings.has(file.f)||fileMappings.active(file.f))return false
            file.pos=0
            try{fs.write(file,data);return true}catch(e){if(e.win32Error)return false;throw e}
        },
        close(file){recordings.delete(file.f);flushFile(file)}
    })
    const events=messages(),translated=new Map()
    const rebind=bindingPoll()
    const input=directInput({onPoll:options.frame?rebind.poll:null,now:()=>performance.now()-start,object:video.object,objects:video.objects,guest,put,get,alloc,release,callback,...recording?.wrapped})
    let tape=recording?.attach(video,input)
    const continuations=[],effects=[],sources=[]
    const cppSlots=new Map()
    for(const mod of Object.values(modules))for(const [off,dll,name] of mod.imports){
        if(name==='__CxxFrameHandler'&&/^(msvcr71|msvcrt)[.]dll$/i.test(dll))
            cppSlots.set(mod.base+off,symbols.get(dll.toLowerCase()+'!'+name))
    }
    // VC7 basic_string catches bad_alloc and retries with exact capacity.
    // Its two catch returns start three MOVs before the next linked block.
    function sehCallback(pc,args,done,cdecl){
        callback(pc,args,result=>{
            done(result)
            const ip=r[8]
            if(ip!==0xc01f18&&ip!==0xc0258b)return
            if(lookup.get('msvcp71.dll')!==0xc00000||get(ip)!==0x8be87d8b||
               get(ip+4)!==0x5d8b0875||guest[ip+8]!==0xec)throw Error('unexpected VC7 catch layout')
            const fp=r[5]
            r[7]=get(fp-24);r[6]=get(fp+8);r[3]=get(fp-20)
            r[8]=ip+9
        },cdecl)
    }
    // The linked intrinsic returns false outside unwind. Guest callbacks run
    // cooperatively, so use the host path only while a cleanup is executing.
    let cleanupDepth=0
    const uncaughtPc=symbols.get('msvcr71.dll!__uncaught_exception')
    function onCppCleanup(enter){
        cleanupDepth+=enter?1:-1
        if(cleanupDepth<0)throw Error('unbalanced C++ cleanup')
        if(allowFast&&uncaughtPc&&fastCounters.some(([key])=>key.toLowerCase()==='msvcr71.dll!__uncaught_exception'))
            w.bind_fast((uncaughtPc-0xff00000)>>>4,cleanupDepth?0:29)
    }
    const seh=coreSeh({guest,r,get,put,teb,callback:sehCallback,continuations,onCppCleanup,
        isCppHandler:(pc,slot)=>pc!==0&&cppSlots.get(slot)===pc,terminate:code=>{exitCode=code|0}})
    function callback(pc,args,done,cdecl=false){
        const saved=r.slice()
        continuations.push({saved,done,cleanup:cdecl?4*args.length:0})
        for(let i=args.length-1;i>=0;i--)put(r[4]-=4,args[i])
        put(r[4]-=4,0xfff0010)
        r[8]=pc
    }
    // Startup probes the same parent for Language. Expose the license
    // branch only once the actual Internet handshake has started.
    let joiningInternet=false
    const installation=(options.internet||options.online)&&options.installationValue?.length?
        installationRegistry(bf2Registration(options.installationValue),{handles,next:kernelState.next,str,put,get,guest,onRead:options.onRegistrationRead}):null
    let emptyReceives=0
    const sockets=offline({thread:()=>threads.id,block:threads.block,lan:options.lan,online:options.online,attachLan:options.attachLan,trace:options.network,guest,view,get,put,str,handles,alloc,teb,next:kernelState.next})
    // Import addresses remain bound for this VM. Defer formatting until
    // diagnostics are consumed, rather than allocating two strings per call.
    const bindings=[]
    function binding(pc){
        const index=(pc-0xff00000)>>>4
        if(pc&15||index>=0xf000)return
        if(bindings[index])return bindings[index]
        const pair=imports.get(pc)
        if(pair?.[1])return bindings[index]={dll:pair[0],s:pair[1],key:pair[0]+'!'+pair[1]}
    }
    function crtError(code){put(teb+0x400,code)}
    function crtMalloc(size){
        try{return alloc(size)}
        catch(e){
            // Wasm service 17 also handles operator new. Only malloc returns NULL.
            if(!e.message?.startsWith('heap exhausted ')||binding(r[8])?.s!=='malloc')throw e
            crtError(12)
            return 0
        }
    }
    function crtAlloc(size){
        if(size<=guest.length){
            try{return alloc(size)}
            catch(e){if(!e.message.startsWith('heap exhausted'))throw e}
        }
        crtError(12)
        return 0
    }
    const readStream=(h,n,bytes,out)=>coreStreamBytes(fs,h,n,bytes,out)
    function fread(a,b,c,d){
        return coreStreamRead(guest,handles.get(d),a,b,c,readStream,code=>put(teb+0x400,code))
    }
    function host(){
        if(r[8]===0xfff0010){
            const {saved,done,cleanup}=continuations.pop(),hr=r[0]
            if(saved[4]!==r[4]+cleanup)throw Error('callback stack')
            r.set(saved);done(hr);return
        }
        if(r[8]===0xfff0000){
            const {lib,base,sp,ret,args,requested,cleanup}=attaching.pop()
            if(r[4]!==sp||!r[0])throw Error('attach failed '+lib)
            attached.add(lib)
            references.set(lib,1)
            moduleEvents.push(['attach',lib])
            r.set(args)
            if(lib!==requested)return attach(requested,requested,cleanup)
            r[0]=base;r[4]=sp+cleanup;r[8]=ret
            return
        }
        if(r[8]>=deletePC && r[8]<=deletePC+32 && !(r[8]&15)){
            const sp=r[4],ret=get(sp)
            r[0]=exceptions.deleting(r[1],(r[8]-deletePC)/16,get(sp+4))
            r[4]=sp+8;r[8]=ret
            return
        }
        if(r[8]>=hapticDelete&&r[8]<=hapticDelete+32&&!(r[8]&15)){
            const sp=r[4],ret=get(sp)
            r[0]=haptic.deleting((r[8]-hapticDelete)/16,r[1],get(sp+4))
            r[4]=sp+8;r[8]=ret
            return
        }
        const bound=binding(r[8])
        if(!bound)throw Error('unbound import '+hex(r[8]))
        const {dll,s,key}=bound
        const sp=r[4],ret=get(sp)
        if(s==="Direct3DCreate9"&&options.save)saveRoot()
        trace.record(w.last(),ret,key)
        calls[key]=(calls[key]||0)+1
        if(dll==='bf2openal.dll'){
            const arg=i=>get(sp+4*(i+1))
            r[0]=sound.invoke(s,arg);r[4]=sp+4;r[8]=ret
            return
        }
        if(dll.toLowerCase()==='zlib122.dll'){
            const arg=i=>get(sp+4*(i+1))
            if(!options.codec)options.codec=codec(codecBytes,{guest,get,put})
            r[0]=options.codec(s,arg);r[4]+=4;r[8]=ret
            return
        }
        const a=get(sp+4),b=get(sp+8),c=get(sp+12),d=get(sp+16)
        // Keep common CRT/kernel calls in a small optimizable function.
        // Preserve the same trace, counters and scheduler boundary.
        let value=0,n=0
        switch(s){
        case 'fread':value=fread(a,b,c,d);break
        case 'tolower':value=a>=65&&a<=90?a+32:a;break
        case 'toupper':value=a>=97&&a<=122?a-32:a;break
        case 'strlen':case 'memcpy':case 'memmove':case 'memset':case 'memcmp':
            value=coreByteOperation(guest,s,a,b,c);break
        case 'strcmp':case '_strcmpi':case '_stricmp':case 'strncmp':case '_strnicmp':{
            value=compareBytes(guest,a,b,s.includes('n')?c:Infinity,s.startsWith('_'))
            break
        }
        case 'InitializeCriticalSection':case 'DeleteCriticalSection':
        case 'EnterCriticalSection':case 'TryEnterCriticalSection':case 'LeaveCriticalSection':
            n=1;value=coreCriticalSection(s,a,guest,get,put,threads);break
        case 'QueryPerformanceCounter':case 'QueryPerformanceFrequency':
            n=1;value=coreClock(view,s,a,start);break
        case 'malloc':value=crtMalloc(a);break
        case '??2@YAPAXI@Z':value=alloc(a);break
        case 'free':case '??3@YAXPAX@Z':release(a);break
        case 'GetCurrentThreadId':value=threads.id;break
        case '_atoi64':case '_wtoi64':{
            const result=coreDecimal64(guest,a,s==='_wtoi64',crtError)
            r[2]=Number(result>>32n);value=Number(result&0xffffffffn);break
        }
        case 'abs':value=Math.abs(a|0);break
        case 'isgraph':case 'iscntrl':case 'isprint':case 'ispunct':
            value=coreByteClass(s,a);break
        case 'towupper':case 'towlower':{
            const x=a&65535
            value=s==='towupper'?(x>=97&&x<=122?x-32:x):(x>=65&&x<=90?x+32:x)
            break
        }
        case 'strtol':case 'strtoul':case '_strtoi64':case '_strtoui64':{
            const wide=s.endsWith('64')
            const result=coreParseInteger(guest,a,c,s==='strtol'||s==='_strtoi64',wide?64:32,code=>put(teb+0x400,code))
            if(b)put(b,result.end)
            if(wide)r[2]=Number(result.value>>32n)
            value=Number(result.value&0xffffffffn)
            break
        }
        case 'strtod':{
            const number=decimalToken(guest,a,true,put,b)
            if(number!==undefined){w.push_float(number);break}
            const match=/^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(str(a))
            if(b)put(b,a+(match?.[0].length||0))
            const x=match?Number(match[0]):0
            if(!Number.isFinite(x))put(teb+0x400,34)
            w.push_float(x);break
        }
        case 'swprintf':case 'sprintf':case 'vsprintf':case '_snprintf':case '_vsnprintf':case '_vsnwprintf':
            value=formatGuest(s,sp,a,b,c);break
        case 'floor':w.push_float(Math.floor(view.getFloat64(sp+4,true)));break
        default:return hostSlow(dll,s,key,sp,ret,a,b,c,d)
        }
        r[0]=value;r[4]+=4+4*n;r[8]=ret
    }
    function hostSlow(dll,s,key,sp,ret,a,b,c,d){
        const arg=i=>get(sp+4*(i+1))
        let value=0,n=0
        if(/^ws(2_32|ock32)[.]dll$/i.test(dll)){
            const result=sockets(s,arg)
            if(installation&&result.value>0&&(s==='sendto'&&!options.online?.service(get(arg(4)+4))||
                s==='send'&&options.online))joiningInternet=true
            // The join handshake spins on nonblocking UDP without Present.
            // Return to the worker event loop so WebTransport can deliver replies.
            if((options.lan||options.internet||options.online)&&(s==='recvfrom'||s==='recv'||s==='select')){
                if(result.value>0)emptyReceives=0
                else emptyReceives++
            }
            delay=result.delay
            r[0]=result.value;r[4]+=4+result.n*4;r[8]=ret
            return
        }
        if(dll.toLowerCase()==='novinthfx.dll'){
            const hit=coreHaptic(view,s,r[1],sp)??haptic.invoke(s,r[1],a,b)??hapticSystem.invoke(s,r[1],a,b,c,d)
            if(hit){r[0]=hit.value;r[4]+=4+4*hit.n;r[8]=ret;return}
        }
        const com=video.invoke(r[8],arg)
        if(com){
            if(video.shouldYield())delay=0
            r[0]=com.value;r[4]+=4+4*com.n;r[8]=ret
            if(typeof com.value==='function')com.value()
            return
        }
        switch(s){
        case 'AVIFileInit':avi.init();break
        case 'AVIFileExit':avi.exit();break
        case 'AVIFileOpenA':n=4;value=avi.createFile(a,b,c,d);break
        case 'AVIFileCreateStreamA':n=3;value=avi.createStream(a,b,c);break
        case 'AVISaveOptions':n=5;value=avi.options(a,b,c,d,arg(4));break
        case 'AVIMakeCompressedStream':n=4;value=avi.compressed(a,b,c,d);break
        case 'AVIStreamSetFormat':n=4;value=avi.format(a,b,c,d);break
        case 'AVIStreamWrite':n=8;value=avi.write(a,b,c,d,arg(4),arg(5),arg(6),arg(7));break
        case 'SetConsoleCtrlHandler':n=2;value=terminal.control(a,b);break
        case '_tzset':west=zone();break
        case 'ldexp':{
            const x=view.getFloat64(sp+4,true),result=coreLdexp(x,c|0)
            if(x&&Number.isFinite(x)&&(!result||!Number.isFinite(result)))put(teb+0x400,34)
            w.push_float(result);break
        }
        case 'frexp':{
            const [f,e]=coreFrexp(view.getFloat64(sp+4,true))
            put(c,e);w.push_float(f);break
        }
        case 'clearerr':{
            const stream=handles.get(a)
            if(stream)stream.eof=stream.error=false
            break
        }
        case 'ferror':value=+!!handles.get(a)?.error;break
        case 'printf':case 'fprintf':case 'vfprintf':
        case 'fputs':case 'fputc':case 'putc':{
            const formatted=s==='printf'||s==='fprintf'||s==='vfprintf'
            const file=s==='printf'?data._iob+32:formatted?a:b
            const bytes=formatted?formatGuest(s,sp,a,b,c):
                s==='fputs'?guest.subarray(a,guest.indexOf(0,a)):new Uint8Array([a])
            if(file===data._iob+32||file===data._iob+64){
                if(globalThis.BF2_TRACE)console.error('stdio',dec.decode(bytes).slice(0,384))
            }else if(!coreStreamWrite(fs,handles.get(file),bytes,crtError,guest)){value=-1;break}
            value=formatted?bytes.length:s==='fputs'?0:a&255;break
        }
        case 'ungetc':value=coreUngetByte(fs,handles.get(b),a,crtError);break
        case '_fileno':
            if(handles.get(a)?.f)value=a
            else if(a>=data._iob&&a<data._iob+96&&(a-data._iob)%32===0)value=(a-data._iob)/32
            else{value=-1;put(teb+0x400,9)}
            break
        case '_stat':case '_wstat':{
            const path=s==='_stat'?str(a):wideStr(a),file=fs.stat(path)
            trace.latest().push(path.slice(0,160))
            const directory=fs.dir(path)||dirs.has(norm(path))
            if(!directory&&!file){put(teb+0x400,2);value=-1;break}
            guest.fill(0,b,b+36)
            view.setUint16(b+6,directory?0x41c0:file.readOnly?0x8100:0x8180,true)
            view.setUint16(b+8,1,true);put(b+20,file?.size||0)
            break
        }
        case 'signal':{
            if(![2,4,8,11,15,21,22].includes(a)){put(teb+0x400,22);value=-1;break}
            const key='signal:'+a
            value=handles.get(key)||0;handles.set(key,b);break
        }
        case '_getpid':value=pid;break
        case 'strcat':case 'strncat':
            value=coreStringCopy(guest,a,b,true,s==='strncat'?c:Infinity);break
        case 'AllocConsole':value=terminal.attach();break
        case 'FreeConsole':value=terminal.detach();break
        case 'GetConsoleCP':case 'GetConsoleOutputCP':value=terminal.codePage();break
        case 'GetStdHandle':n=1;value=terminal.standard(a);break
        case 'SetConsoleTitleA':n=1;value=terminal.title(a);break
        case 'GetConsoleMode':case 'SetConsoleMode':n=2;value=terminal.mode(a,b,s==='GetConsoleMode');break
        case 'ReadConsoleInputA':n=4;value=terminal.read(a,b,c,d);break
        case 'SetConsoleCursorPosition':case 'SetConsoleWindowInfo':
        case 'SetConsoleScreenBufferSize':case 'WriteConsoleOutputCharacterA':
            n=s==='WriteConsoleOutputCharacterA'?5:s==='SetConsoleWindowInfo'?3:2
            value=terminal.screen(s,a,b,c,d,n===5?arg(4):0);break
        case '_fstat':{
            const h=handles.get(a)
            if(a>2&&!h?.f){put(teb+0x400,9);value=-1;break}
            guest.fill(0,b,b+36)
            view.setUint16(b+6,(a<=2?0x2000:0x8000)|(h?.f?.readOnly?0x100:0x180),true)
            view.setUint16(b+8,1,true);put(b+20,h?.f?.size||0)
            break
        }
        case '_isatty':value=+(a<=2);break
        case 'getenv':
            if(!a){put(teb+0x400,22);break}
            value=environment(str(a));break
        case '_gcvt':{
            const number=view.getFloat64(sp+4,true),digits=Math.max(1,Math.min(17,c))
            let result=number.toPrecision(digits).split('e')
            if(Math.abs(number)>0&&Math.abs(number)<1e-4)result=number.toExponential(digits-1).split('e')
            let mantissa=result[0]
            if(mantissa.includes('.'))mantissa=mantissa.replace(/0+$/,'').replace(/[.]$/,'')
            if(result[1])mantissa+='e'+result[1][0]+result[1].slice(1).padStart(3,'0')
            guest.set(new TextEncoder().encode(mantissa+'\0'),d);value=d;break
        }
        case '??0Vect3@NovintHFX@@QAE@ABN00@Z':
            if(!coreGuestRange(guest,r[1],24)||![a,b,c].every(p=>coreGuestRange(guest,p,8)))
                throw Error('invalid Vect3 range')
            value=r[1];n=3
            // Snapshot the three references before writing an overlapping result.
            ;[a,b,c].map(p=>view.getFloat64(p,true)).forEach((v,i)=>view.setFloat64(value+8*i,v,true))
            break
        case 'LoadImageA':{
            const name=b<65536?b:str(b)
            n=6;trace.latest().push(name)
            if(c!==2){kernelState.setLastError(50);break}
            if(arg(5)&16?!fs.stat(name):!a){kernelState.setLastError(1814);break}
            value=kernelState.next();handles.set(value,{cursor:name});break
        }
        case 'LoadCursorFromFileA':{
            const path=str(a)
            n=1;trace.latest().push(path)
            if(!fs.stat(path)){kernelState.setLastError(2);break}
            value=kernelState.next();handles.set(value,{cursor:path});break
        }
        case 'DestroyCursor':
            n=1;if(handles.get(a)?.cursor)value=+handles.delete(a);break
        case '_BinkClose@4':if(a)throw Error('unknown Bink handle');n=1;break
        // No Bink decoder or DirectSound backend is installed in this Worker.
        case '_BinkOpenDirectSound@4':
            // The parameter is an optional guest DirectSound interface.
            // Do not follow it or manufacture a usable sound callback.
            binkError=a?'Bink DirectSound interface unavailable':'Bink default DirectSound device unavailable'
            n=1;break
        case '_BinkDoFrame@4':case '_BinkNextFrame@4':case '_BinkWait@4':
        case '_BinkGetSummary@8':case '_BinkPause@8':case '_BinkCopyToBuffer@28':{
            // Open cannot issue handles on this backend. Reject stale values
            // before touching the frame destination or summary structure.
            const name=s.slice(1,s.indexOf('@'))
            binkError=name+(a?': unknown Bink handle':': no open movie')
            n=s==='_BinkCopyToBuffer@28'?7:(s==='_BinkPause@8'||s==='_BinkGetSummary@8'?2:1)
            break
        }
        case '_BinkSetSoundSystem@8':
            binkError=a?'Bink sound backend unavailable':'Missing Bink sound callback'
            n=2;break
        case '_BinkOpen@8':
            n=2
            if(!coreGuestRange(guest,a,1)){binkError='Invalid Bink path';break}
            {
                const bytes=guest.subarray(a,a+65536),end=bytes.indexOf(0)
                if(end<1){binkError='Invalid Bink path';break}
                const path=dec.decode(bytes.subarray(0,end)).slice(0,200)
                trace.latest().push(path)
                binkError='Bink decoder unavailable'
                video.events.push({op:'MediaUnavailable',path,reason:binkError})
            }
            break
        case '_BinkGetError@0':
            // Borrowed string, reused across calls. All messages are fixed ASCII.
            binkMessage ||= alloc(64)
            if(binkMessage)guest.set(new TextEncoder().encode(binkError+'\0'),binkMessage)
            value=binkMessage;break
        case 'EnumProcesses':
            n=3
            if(!coreGuestRange(guest,c,4)||b>=4&&!coreGuestRange(guest,a,4)){kernelState.setLastError(998);break}
            if(b>=4)put(a,pid)
            put(c,b>=4?4:0);value=1;break
        case 'OpenProcessToken':n=3;value=processToken.open(a,b,c);break
        case 'LookupPrivilegeValueA':n=3;value=processToken.lookup(a,b,c);break
        case 'AdjustTokenPrivileges':n=6;value=processToken.adjust(a,b,c,d,arg(4),arg(5));break
        // This VM runs a single process. Never forward a launch to the host.
        case 'CreateProcessA':
            n=10
            if(!writable(arg(8),68)||!writable(arg(9),16)){kernelState.setLastError(998);break}
            if(!a&&!b||get(arg(8))<68){kernelState.setLastError(87);break}
            guest.fill(0,arg(9),arg(9)+16)
            kernelState.setLastError(5);break
        case 'ShellExecuteA':
            n=6;value=c?5:2;kernelState.setLastError(value);break
        case 'ShellExecuteExA':
            n=1
            if(!writable(a,60)){kernelState.setLastError(998);break}
            if(get(a)!==60){kernelState.setLastError(87);break}
            put(a+32,get(a+16)?5:2);put(a+56,0);kernelState.setLastError(get(a+32));break
        case 'OpenProcess':n=3;value=kernelHandles.process(a,b,c);break
        case 'GetExitCodeProcess':
            n=2;value=coreProcessStatus(handles,view,a,b,kernelState.setLastError);break
        case 'TerminateProcess':{
            n=2
            const code=coreProcessError(handles,a,1)
            if(code)kernelState.setLastError(code)
            else exitCode=b|0
            break
        }
        case 'ExitProcess':n=1;exitCode=a|0;break
        case 'EnumProcessModules':{
            const images=Object.entries(modules).filter(([name])=>name==='BF2.exe'||attached.has(name.toLowerCase()))
            images.sort(([x],[y])=>+(y==='BF2.exe')-+(x==='BF2.exe'))
            images.forEach(([,m],i)=>{if(c>=4*(i+1))put(b+4*i,m.base)})
            put(d,images.length*4);value=1;n=4;break
        }
        case 'MiniDumpWriteDump':{
            n=7
            const file=handles.get(c)
            let code=coreProcessError(handles,a,0x410)
            if(!code){
                if(b!==pid)code=87
                else if(!file?.f)code=6
                else if(!(file.access&0x50000002)||file.readOnly)code=5
                else if(d||arg(4)||arg(5)||arg(6)||file.overlapped||file.pos||file.f.size)code=50
                else if(recordings.has(file.f)||fileMappings.active(file.f))code=32
                else{
                    const images=Object.entries(modules).filter(([name])=>name==='BF2.exe'||attached.has(name.toLowerCase()))
                    try{fs.write(file,coreModuleDump(pid,images));value=1}
                    catch(e){if(!e.win32Error)throw e;code=e.win32Error}
                }
            }
            if(code)kernelState.setLastError(0x80070000|code)
            break
        }
        case 'EnumerateLoadedModules':{
            n=3
            if(a!==0xffffffff&&!handles.get(a)?.process){kernelState.setLastError(6);break}
            if(!b){kernelState.setLastError(87);break}
            const list=Object.entries(modules).filter(([name])=>name==='BF2.exe'||attached.has(name.toLowerCase()))
            r[4]+=16;r[8]=ret
            function next(){
                if(!list.length){r[0]=1;return}
                const [name,m]=list.shift(),p=text(name)
                callback(b,[p,m.base,m.size,c],result=>{
                    release(p)
                    if(result)next()
                    else r[0]=1
                })
            }
            next();return
        }
        case 'VirtualLock':case 'VirtualUnlock':
            n=2;kernelState.setLastError(50);break
        case '_mkdir':{
            let path
            try{path=a?str(a):''}catch{crtError(22);value=-1;break}
            const dir=norm(fullPath(path)),parent=dir.slice(0,dir.lastIndexOf('/'))
            const exists=p=>dirs.has(p)||fs.dir(p)
            if(!path){crtError(2);value=-1}
            else if(exists(dir)||fs.stat(dir)){crtError(17);value=-1}
            else if(!exists(parent)){crtError(2);value=-1}
            else{dirs.add(dir);changes.change(dir,2|64)}
            break
        }
        case '_chdir':case '_chmod':{
            const path=coreGuestString(guest,a)
            if(path===null){crtError(22);value=-1;break}
            if(!path){crtError(2);value=-1;break}
            if(s==='_chmod'){
                const error=fs.chmod(path,b)
                if(error){crtError(error);value=-1}
            }else if(!directory(path)){crtError(2);value=-1}
            else{
                const resolved=fullPath(path)
                paths.cwd=resolved.length>3?resolved.replace(/[/]$/,''):resolved
            }
            break
        }
        case '_tempnam':{
            const dir=a?coreGuestString(guest,a):'',prefix=b?coreGuestString(guest,b):''
            if(dir===null||prefix===null){crtError(22);break}
            const name=coreTempName(paths,variable('TMP'),dir,prefix,directory,
                path=>directory(path)||fs.stat(path),crtError)
            if(name)value=text(name)
            break
        }
        case '_getcwd':{
            const bytes=new TextEncoder().encode(paths.cwd.replaceAll('/','\\')+'\0')
            if((b|0)<0||a&&!b){crtError(22);break}
            if(a&&b<bytes.length){crtError(34);break}
            if(a&&!coreGuestRange(guest,a,bytes.length)){crtError(22);break}
            value=a||alloc(Math.max(b,bytes.length))
            guest.set(bytes,value);break
        }
        case 'FindFirstChangeNotificationA':{
            n=3
            const path=coreGuestString(guest,a)
            if(path===null){kernelState.setLastError(998);value=-1;break}
            value=changes.open(path&&norm(path),b,c,()=>directory(path))
            break
        }
        case 'FindNextChangeNotification':case 'FindCloseChangeNotification':
            n=1;value=changes.reset(a,s==='FindCloseChangeNotification');break
        case '_splitpath':{
            const file=str(a),drive=file[1]===':'?2:0
            const end=Math.max(drive,file.lastIndexOf('/')+1,file.lastIndexOf('\\')+1)
            const dot=file.lastIndexOf('.'),ext=dot<end?file.length:dot
            for(const [ptr,start,stop] of [[b,0,drive],[c,drive,end],[d,end,ext],[arg(4),ext,file.length]]){
                if(!ptr)continue
                guest.copyWithin(ptr,a+start,a+stop);guest[ptr+stop-start]=0
            }
            break
        }
        // The browser host has no Novint haptic controller. Match the
        // locked mouse_settings constructor (RVA 1190), then report no device.
        case '??0mouse_settings@ApplicationData@NovintHFX@@QAE@XZ':
            if(!coreGuestRange(guest,r[1],28))throw Error('invalid mouse_settings range')
            value=r[1];guest.set([0,1,0],value)
            ;[14,0,0,1,1,1].forEach((v,i)=>put(value+4*i+4,v))
            break
        case 'GetWindowRect':case 'GetClientRect':{
            const win=a===0x10001?{width:1024,height:768}:handles.get(a)
            if(win&&b){
                put(b,0);put(b+4,0);put(b+8,win.width)
                put(b+12,s==='GetClientRect'?win.clientHeight||win.height:win.height)
                value=1
            }
            n=2;break
        }
        case 'ClientToScreen':case 'ScreenToClient':
            value=+(!!b&&handles.has(a));n=2;break
        case 'GetCursorPos':{
            const win=handles.get(focus)
            put(a,win?.xpos??(win?.width||800)/2)
            put(a+4,win?.ypos??(win?.clientHeight||600)/2)
            value=1;n=1;break
        }
        case 'SetCursorPos':{
            const win=handles.get(focus)
            if(win){win.xpos=a;win.ypos=b;value=1}
            n=2;break
        }
        case 'sscanf':case 'fscanf':{
            const file=s==='fscanf',h=file?handles.get(a):{pos:a}
            if(file&&!h?.stream){crtError(9);value=-1;break}
            if(file&&!coreDrain(fs,h,guest,crtError)){value=-1;break}
            const read=()=>{
                if(!file)return guest[h.pos]?guest[h.pos++]:-1
                const x=coreReadByte(fs,h)
                if(x<0)h.eof=true
                return x
            }
            const tell=()=>h.pushback?{pos:h.pos,pushback:h.pushback}:h.pos
            const seek=p=>{
                if(typeof p==='number'){h.pos=p;delete h.pushback}
                else {h.pos=p.pos;h.pushback=p.pushback}
            }
            value=coreScan(guest,view,str(b),arg,read,tell,seek,crtError)
            break
        }
        case 'InflateRect':case 'OffsetRect':
            if(writable(a,16)){
                const sign=s==='InflateRect'?-1:1
                put(a,get(a)+sign*b);put(a+4,get(a+4)+sign*c)
                put(a+8,get(a+8)+b);put(a+12,get(a+12)+c)
                value=1
            }
            n=3;break
        case 'SetRect':
            if(a){put(a,b);put(a+4,c);put(a+8,d);put(a+12,arg(4));value=1}
            n=5;break
        case 'SetRectEmpty':if(a){guest.fill(0,a,a+16);value=1}n=1;break
        case 'CopyRect':if(a&&b){guest.copyWithin(a,b,b+16);value=1}n=2;break
        case 'IsRectEmpty':value=+(!a||(get(a)|0)>=(get(a+8)|0)||(get(a+4)|0)>=(get(a+12)|0));n=1;break
        case 'qsort':{
            if(b<2)break
            if(!c||!a||!d||a+b*c>guest.length)throw Error('invalid qsort')
            // The comparator is translated guest code with cdecl stack cleanup.
            const order=Array.from({length:b},(_,i)=>a+i*c)
            let i=1,j=1
            function advance(){
                if(i===b){
                    const sorted=new Uint8Array(b*c)
                    order.forEach((p,k)=>sorted.set(guest.subarray(p,p+c),k*c))
                    guest.set(sorted,a);r[4]=sp+4;r[8]=ret
                    return
                }
                callback(d,[order[j-1],order[j]],result=>{
                    if((result|0)>0){
                        const tmp=order[j];order[j]=order[j-1];order[j-1]=tmp
                        --j
                    }else j=0
                    if(!j)j=++i
                    advance()
                },true)
            }
            advance();return
        }
        case 'IsProcessorFeaturePresent':value=+[2,3,6,8,10].includes(a);n=1;break
        case '_isnan':value=+Number.isNaN(view.getFloat64(sp+4,true));break
        case 'VirtualAlloc':n=4;value=processMemory.virtualAlloc(a,b,c,d);break
        case 'IsBadCodePtr':{
            // Linked images have no per-section permissions in the Wasm loader.
            // Check residency, not whether an arbitrary byte starts an instruction.
            const image=Object.entries(modules).some(([name,m])=>a>=m.base&&a<m.base+m.size&&
                (name==='BF2.exe'||attached.has(name.toLowerCase())||attaching.some(x=>x.lib===name.toLowerCase())))
            value=+!(binding(a)||image||processMemory.executable(a))
            n=1;break
        }
        case 'IsBadReadPtr':case 'IsBadWritePtr':
            n=2;value=processMemory.badPointer(a,b,s==='IsBadWritePtr');break
        case 'IsDBCSLeadByte':n=1;value=0;break // ACP 1252 is single-byte
        case 'CreateFileMappingA':n=6;value=fileMappings.create(a,b,c,d,arg(4),arg(5));break
        case 'MapViewOfFile':n=5;value=fileMappings.map(a,b,c,d,arg(4));break
        case 'UnmapViewOfFile':n=1;value=fileMappings.unmap(a);break
        case 'VirtualFree':n=3;value=processMemory.virtualFree(a,b,c);break
        case 'HeapAlloc':n=3;value=processMemory.heapAlloc(a,b,c);break
        case 'HeapFree':n=3;value=processMemory.heapFree(a,b,c);break
        case '_strdup':value=coreStringDup(guest,a,alloc,code=>put(teb+0x400,code));break
        case 'Sleep':n=1;if(a>60000)throw Error('long wait '+a);delay=a;break
        case 'SetProcessAffinityMask':n=2;value=+(a===0xffffffff&&b===1);if(!value)kernelState.setLastError(87);break
        case 'EnumDisplaySettingsA':{
            n=3
            const mode=video.modes[b>=0xfffffffe?1:b]
            if(!mode)break
            if(!writable(c,38)){kernelState.setLastError(998);break}
            const size=view.getUint16(c+36,true)
            if(size<124){kernelState.setLastError(87);break}
            if(!writable(c,Math.min(156,size))){kernelState.setLastError(998);break}
            guest.fill(0,c,c+Math.min(156,size));view.setUint16(c+36,size,true)
            guest.set(new TextEncoder().encode('WebGPU'),c)
            put(c+40,0x5c0000);put(c+104,32);put(c+108,mode[0]);put(c+112,mode[1]);put(c+120,60)
            value=1;break
        }
        case '_wtoi':value=parseInt(wideStr(a),10)||0;break
        case 'CoInitialize':n=1;value=apartments.init(threads.id,2);break
        case 'CoInitializeEx':n=2;value=apartments.init(threads.id,b);break
        case 'CoUninitialize':apartments.uninit(threads.id);break
        case 'SysAllocStringLen':n=2;value=coreAllocBstr(guest,alloc,a,b);break
        case 'SysStringLen':n=1;value=a?get(a-4)>>>1:0;break
        case 'SysFreeString':n=1;if(a)release(a-4);break
        case 'CoCreateInstance':n=5;value=video.coCreate(a,d,arg(4));break
        case 'VariantInit':n=1;guest.fill(0,a,a+16);break
        case 'VariantCopy':case 'VariantCopyInd':
            n=2;value=coreCopyVariant(guest,a,b,s==='VariantCopyInd',{alloc,release,allocationSize:p=>live.get(p),
                interfaces:{has:p=>video.objects.has(p),retain:video.retain,drop:video.drop}})
            break
        case 'VariantClear':n=1;value=coreClearVariant(guest,a,release,{has:p=>video.objects.has(p),drop:video.drop},p=>live.get(p));break
        case 'StringFromGUID2':n=3;value=coreGuidString(guest,a,b,c);break
        case 'D3DXCreateEffect':{
            const macros=[]
            for(let p=d;p&&get(p);p+=8){
                if(macros.length>=1024)throw Error('macro array')
                macros.push([str(get(p)),get(p+4)?str(get(p+4)):''])
            }
            const src=guest.slice(b,b+c),name=dec.decode(src).match(/^#line [0-9]+ "([^"]+)"/)?.[1]
            const record={name,macros,flags:arg(5),size:c,includes:[]}
            effects.push(record);sources.push([record,src])
            const ctx=arg(4)
            if(!ctx)throw Error('D3DXCreateEffect without include callback')
            // Trace literal include requests through the title's real stdcall
            // implementation. This is diagnostic, not a macro preprocessor.
            const queue=Array.from(dec.decode(src).matchAll(/^[ \t]*#include\s+"([^"]+)"/gm),m=>m[1])
            const refs=alloc(8)
            function next(){
                if(!queue.length){
                    release(refs)
                    throw Error('D3DXCreateEffect compiler required '+name)
                }
                const path=queue.shift(),filename=text(path)
                put(refs,0);put(refs+4,0)
                callback(get(get(ctx)),[ctx,0,filename,0,refs,refs+4],hr=>{
                    release(filename)
                    const ptr=get(refs),size=get(refs+4),item={path,hr:hex(hr),size}
                    record.includes.push(item)
                    if(hr>>>31)return next()
                    if(!ptr||size>16777216)throw Error('invalid include '+path)
                    sources.push([item,guest.slice(ptr,ptr+size)])
                    callback(get(get(ctx)+4),[ctx,ptr],code=>{
                        if(code>>>31)throw Error('include close '+path)
                        next()
                    })
                })
            }
            next();return
        }
        case 'D3DXLoadSurfaceFromSurface':
            if(b||c||arg(4)||arg(5)||arg(7))throw Error('surface rect, palette or key')
            n=8;value=video.copySurface(a,d,arg(6));break
        case 'DirectInput8Create':value=input.create(b,c,d,arg(4));n=5;break
        case 'Direct3DCreate9':value=video.create(a);n=1;break
        case 'CreateSolidBrush':n=1;value=gdi.brush(a);break
        case 'CreateCompatibleDC':n=1;value=gdi.createDC(a);break
        case 'CreateDIBSection':n=6;value=gdi.section(a,b,c,d,arg(4),arg(5));break
        case 'GetFontLanguageInfo':n=1;value=gdi.language(a);break
        case 'GetOutlineTextMetricsA':n=3;value=gdi.outlineMetrics(a,b,c,kernelState.setLastError);break
        case 'GetTextMetricsA':case 'GetTextMetricsW':
            n=2;value=gdi.metrics(a,b,s.endsWith('W'));break
        case 'GetGlyphOutlineA':case 'GetGlyphOutlineW':
            n=7;value=gdi.outline(a,b,c,d,arg(4),arg(5),arg(6));break
        case 'GetCharacterPlacementA':case 'GetCharacterPlacementW':
            n=6;value=gdi.placement(a,b,c,d,arg(4),arg(5),s.endsWith('W'));break
        case 'ExtTextOutA':case 'ExtTextOutW':
            n=8;value=gdi.drawText(a,b,c,d,arg(4),arg(5),arg(6),arg(7),s.endsWith('W'));break
        case 'CreateFontIndirectA':case 'CreateFontIndirectW':
            n=1;value=gdi.createFont(a,s.endsWith('W'));break
        case 'DeleteObject':n=1;value=gdi.remove(a);break
        case 'DeleteDC':n=1;value=gdi.deleteDC(a);break
        case 'GetCurrentObject':n=2;value=gdi.current(a,b);break
        case 'GetObjectA':case 'GetObjectW':n=3;value=gdi.describe(a,b,c,s.endsWith('W'));break
        case 'SelectObject':n=2;value=gdi.select(a,b);break
        case 'SetBitmapBits':n=3;value=gdi.write(a,b,c);break
        case 'MoveToEx':n=4;value=gdi.move(a,b,c,d);break
        case 'SetBkColor':n=2;value=gdi.change(a,'background',b);break
        case 'SetTextColor':n=2;value=gdi.change(a,'text',b);break
        case 'SetBkMode':n=2;value=gdi.change(a,'backgroundMode',b);break
        case 'SetMapMode':n=2;value=gdi.change(a,'mapMode',b);break
        case 'SetTextAlign':n=2;value=gdi.change(a,'alignment',b);break
        case 'GetWindowInfo':{
            n=2
            const win=handles.get(a)
            const target=a===0x10001?{width:1024,height:768,visible:true}:win?.proc?win:null
            value=coreWindowInfo(view,b,target,a===focus,kernelState.setLastError)
            break
        }
        case 'SendInput':
            n=3
            if(!handles.get(focus)?.proc){kernelState.setLastError(1400);break}
            value=coreKeyBatch(view,a,b,c,guestKey,event=>{
                const ch=asciiKey(event.keyCode,0,events.keys)
                if(ch)event.key=String.fromCharCode(ch)
                receive(event)
            },kernelState.setLastError)
            break
        case 'SetWindowLongA':{
            n=3
            const win=handles.get(a)
            const prop=({[-4]:'proc',[-16]:'style',[-20]:'exstyle',[-21]:'userdata'})[b|0]
            if(!win?.proc){kernelState.setLastError(1400);break}
            if(!prop){kernelState.setLastError(1413);break}
            if(prop==='proc'&&!c){kernelState.setLastError(87);break}
            value=win[prop]||0
            if(prop==='style')value=(value&~0x10000000)|(win.visible?0x10000000:0)
            win[prop]=c
            if(prop==='style'){
                win.visible=!!(c&0x10000000)
                win.clientHeight=Math.max(0,win.height-((c&0xc00000)===0xc00000?24:0))
            }
            break
        }
        case 'SetWindowPos':{
            const win=handles.get(a),flags=arg(6)
            n=7
            if(!win?.proc){kernelState.setLastError(1400);break}
            if(!(flags&1)){
                const border=win.height-(win.clientHeight??win.height)
                win.width=arg(4);win.height=arg(5)
                win.clientHeight=Math.max(0,win.height-border)
            }
            if(!(flags&2)){win.x=c;win.y=d}
            if(flags&64)win.visible=true
            if(flags&128)win.visible=false
            value=1;break
        }
        case 'MapVirtualKeyExA':
            n=3
            if(b===1)value=virtualKey(a)
            else if(b===2)value=a>=65&&a<=90?a:asciiKey(a,0,[])
            break
        case 'ToAsciiEx':{
            n=6
            if(!writable(c,256)||!writable(d,2)){kernelState.setLastError(998);break}
            const ch=asciiKey(a,b,guest.subarray(c,c+256))
            if(ch)view.setUint16(d,ch,true)
            value=Number(!!ch);break
        }
        case 'GetKeyboardLayout':n=1;value=0x4090409;break
        case 'mixerOpen':n=5;value=mixer.invoke(s,b,a,arg(4),sound?.active);break
        case 'mixerClose':n=1;value=mixer.invoke(s,a);break
        case 'mixerGetDevCapsA':case 'mixerGetLineInfoA':case 'mixerGetLineControlsA':
        case 'mixerGetControlDetailsA':case 'mixerSetControlDetails':
            n=3;value=mixer.invoke(s,a,b,c,sound?.active);break
        case 'isalpha':case 'isalnum':case 'isupper':case 'islower':case 'isxdigit':{
            const flags={isalpha:3,isalnum:7,isupper:1,islower:2,isxdigit:128}
            value=a<128?view.getUint16(ctype+2*a,true)&flags[s]:0;break
        }

        case 'realloc':{
            if(a&&!live.get(a))throw Error('unknown realloc')
            if(b){
                value=crtAlloc(b)
                if(!value)break
                if(a)guest.copyWithin(value,a,a+Math.min(live.get(a),b))
            }
            release(a);break
        }
        case 'difftime':w.push_float((a|0)-(b|0));break
        case 'modf':{
            const [whole,fraction]=coreModf(view.getFloat64(sp+4,true))
            view.setFloat64(c,whole,true);w.push_float(fraction);break
        }
        case 'GetDesktopWindow':value=0x10001;break
        case 'GetFocus':case 'GetForegroundWindow':value=focus;break
        case 'LoadIconA':case 'LoadCursorA':n=2;value=kernelState.next();break
        case 'GlobalAlloc':case 'SetClipboardData':
            n=2;value=clipboard.invoke(s,a,b);break
        case 'GlobalLock':case 'GlobalUnlock':case 'GlobalFree':case 'OpenClipboard':
        case 'IsClipboardFormatAvailable':case 'GetClipboardData':
            n=1;value=clipboard.invoke(s,a);break
        case 'CloseClipboard':case 'EmptyClipboard':
            value=clipboard.invoke(s);break
        case 'RegisterClassExA':{
            const name=str(get(a+40))
            classes.set(name,get(a+8));n=1;value=classes.size;break
        }
        case 'CreateWindowExA':{
            const proc=b<65536?[...classes.values()][b-1]:classes.get(str(b))
            if(!proc)throw Error('unknown window class')
            n=12
            const end=c?guest.indexOf(0,c):0
            if(end<0){kernelState.setLastError(998);break}
            const title=guest.slice(c,end)
            const atom=b<65536?b:[...classes.keys()].indexOf(str(b))+1
            value=kernelState.next();handles.set(value,{proc,title,atom,style:d,exstyle:a,x:arg(4),y:arg(5),
                width:arg(6),height:arg(7),clientHeight:Math.max(0,arg(7)-((d&0xc00000)===0xc00000?24:0)),visible:!!(d&0x10000000)})
            focus=value;break
        }
        case 'ShowWindow':{
            const win=handles.get(a)
            n=2
            if(!win?.proc){kernelState.setLastError(1400);break}
            value=+win.visible;win.visible=!!b;break
        }
        case 'DestroyWindow':
            n=1
            if(!handles.get(a)?.proc){kernelState.setLastError(1400);break}
            value=+handles.delete(a)
            if(focus===a)focus=0
            break
        case 'SetFocus':
            n=1
            if(a&&!handles.get(a)?.proc){kernelState.setLastError(1400);break}
            value=focus;focus=a;break
        case 'SetForegroundWindow':
            n=1;value=+!!handles.get(a)?.proc
            if(value){focus=a;events.receive(a,{type:'focus'})}
            break
        case 'UpdateWindow':value=+!!handles.get(a)?.proc;n=1;break
        case '_exit':exitCode=a|0;break
        case '_assert':{
            const diagnostic=p=>{
                if(!p||p>=guest.length)return ''
                const bytes=guest.subarray(p,p+256),end=bytes.indexOf(0)
                return dec.decode(end<0?bytes:bytes.subarray(0,end))
            }
            trace.latest().push(diagnostic(a),diagnostic(b),c)
            exitCode=3;break
        }
        case '__security_error_handler':
            // Fatal VC71 report. The second argument is opaque guest data.
            trace.latest().push(a,b)
            exitCode=3;break
        case '_purecall':case '_amsg_exit':
            trace.latest().push(s==='_purecall'?25:a)
            exitCode=255;break
        case '?terminate@@YAXXZ':case 'abort':exitCode=3;break
        case '_c_exit':break // quick cleanup returns without callbacks or flushing
        case '_cexit':case 'exit':{
            const registered=dll.toLowerCase()==='msvcr71.dll'?callbacks:[]
            coreCrtExit(registered,callback,handles,flushFile,()=>{
                r[4]=sp+4;r[8]=ret
                if(s==='exit')exitCode=a|0
            })
            return
        }
        case 'PostQuitMessage':
            // Bound resources hold references back to their device.
            for(const obj of video.objects.values())obj.releaseBindings?.()
            n=1;events.post(0,18,a,0);break
        case 'PeekMessageA':{
            n=5
            if(!writable(a,28)){kernelState.setLastError(998);break}
            const m=events.peek(b,c,d,arg(4)&1)
            if(m){
                ;[m.hwnd,m.msg,m.w,m.l,m.time,m.x,m.y].forEach((v,i)=>put(a+i*4,v))
                translated.set(a,m.char);value=1
            }
            break
        }
        case 'TranslateMessage':{
            n=1
            if(!writable(a,28)){kernelState.setLastError(998);break}
            const char=translated.get(a)
            if(get(a+4)===256&&char)events.post(get(a),258,char,get(a+12))
            value=+[256,257,260,261].includes(get(a+4));break
        }
        case 'DispatchMessageA':{
            n=1
            if(!writable(a,28)){kernelState.setLastError(998);break}
            const hwnd=get(a),proc=handles.get(hwnd)?.proc
            if(!proc)break
            r[4]+=8;r[8]=ret
            callback(proc,[hwnd,get(a+4),get(a+8),get(a+12)],v=>{r[0]=v})
            return
        }
        case 'DefWindowProcA':{
            n=4
            const win=handles.get(a)
            if(!win?.proc)break
            // Keep ANSI bytes intact. The caller owns the original string.
            if(b===12){
                const end=d?guest.indexOf(0,d):0
                if(end<0){kernelState.setLastError(998);break}
                win.title=guest.slice(d,end);value=1
            }else if(b===14)value=win.title?.length??0
            else if(b===13&&c){
                if(!writable(d,c)){kernelState.setLastError(998);break}
                value=Math.min(c-1,win.title?.length??0)
                if(value)guest.set(win.title.subarray(0,value),d)
                guest[d+value]=0
            }
            break
        }
        case 'SetCursor':n=1;value=cursor;cursor=a;break
        case 'ShowCursor':
            n=1
            cursorHideRequested=!a
            cursorCount+=a?1:-1
            value=cursorCount
            break
        case 'GetAsyncKeyState':case 'GetKeyState':n=1;value=events.key(a,s==='GetAsyncKeyState');break
        case 'GetKeyboardState':
            n=1
            if(!writable(a,256)){kernelState.setLastError(998);break}
            guest.set(events.keys,a);value=1;break
        case 'MessageBoxA':{
            n=4
            const string=p=>!p||p<guest.length&&guest.subarray(p,p+65536).includes(0)
            if(!string(b)||!string(c)){kernelState.setLastError(998);break}
            value=coreMessageChoice(d)
            video.events.push({op:'MessageBoxA',owner:a,style:d,answer:value})
            options.onMessageBox?.({owner:a,style:d,answer:value,
                title:c?str(c).slice(0,256):'',text:b?str(b).slice(0,1024):''})
            break
        }
        case '_wcsicmp':case 'wcscmp':case '_wcsnicmp':case 'wcsncmp':{
            let x=wideStr(a),y=wideStr(b)
            if(s.includes('n')){x=x.slice(0,c);y=y.slice(0,c)}
            if(s.startsWith('_')){x=x.toLowerCase();y=y.toLowerCase()}
            value=x<y?-1:x>y?1:0;break
        }
        case 'fgetwc':case 'fputwc':case 'ungetwc':
            value=coreWideStream(s,fs,handles.get(s==='fgetwc'?a:b),guest,a,crtError);break
        case 'getc':case 'fgetc':value=coreGetByte(fs,handles.get(a),crtError);break
        case 'fgets':value=coreGetLine(fs,handles.get(c),guest,a,b,crtError);break
        case 'fopen':case '_wfopen':{
            const decode=s==='fopen'?str:wideStr,path=decode(a),mode=decode(b)
            trace.latest().push(path.slice(0,200),mode)
            const h=coreOpenStream(fs,path,mode,get(fmode),recordings,fileMappings,crtError,
                (file,access,share)=>coreShareAllowed(handles,file,access,share))
            if(h){value=alloc(32);handles.set(value,h)}
            break
        }
        case 'setvbuf':value=coreSetBuffer(fs,handles.get(a),guest,b,c,d,crtError);break
        case '_setmode':value=coreStreamMode(handles.get(a),b,crtError);break
        case 'fclose':{
            const ok=coreDrain(fs,handles.get(a),guest,crtError)
            if(closeHandle(a,s))release(a)
            else value=-1
            if(!ok)value=-1
            break
        }
        case '_get_osfhandle':
            if(handles.get(a)?.f)value=a
            else{value=-1;crtError(9)}
            break
        case 'fgetpos':case 'fsetpos':case 'ftell':case 'fseek':case 'rewind':
            value=coreStreamPosition(s,fs,handles.get(a),guest,view,b,c,crtError);break
        case '_lseek':case '_lseeki64':{
            const h=handles.get(a),narrow=s==='_lseek'
            if(!coreDrain(fs,h,guest,crtError)){value=-1;if(!narrow)r[2]=-1;break}
            const result=coreCrtPosition(h,narrow?BigInt(b|0):view.getBigInt64(sp+8,true),narrow?c:d,narrow,crtError)
            value=result>>>0
            if(!narrow)r[2]=Number(BigInt(result)>>32n)
            break
        }
        case 'feof':value=+!!handles.get(a)?.eof;break
        case 'fflush':{
            if(!a){
                for(const h of handles.values())if(h?.stream&&!flushFile(h))value=-1
            }else if(a!==data._iob&&a!==data._iob+32&&a!==data._iob+64){
                const h=handles.get(a)
                if(h?.stream){if(!flushFile(h))value=-1}
                else{crtError(9);value=-1}
            }
            break
        }
        case 'fwrite':{
            if(!b||!c)break
            const h=handles.get(d)
            if(d===data._iob+32||d===data._iob+64){
                if(globalThis.BF2_TRACE)console.error('stdio',dec.decode(guest.subarray(a,a+Math.min(b*c,384))))
                value=c
            }else if(!writable(a,b*c)){
                if(h?.stream)h.error=true
                crtError(22)
            }else if(coreStreamWrite(fs,h,guest.subarray(a,a+b*c),crtError,guest))value=c
            break
        }
        case '_errno':value=teb+0x400;break
        case 2:
            if(dll.toLowerCase()!=='dsound.dll')throw Error(key)
            if(!a){n=2;value=0x80070057;break}
            if(sound){
                const done=()=>{r[0]=0;r[4]=sp+12;r[8]=ret}
                callback(a,[0,device.primary,device.empty,b],more=>{
                    if(more)callback(a,[device.guid,device.name,device.driver,b],done)
                    else done()
                })
                return
            }
            // No device when the optional Web Audio endpoint is disabled.
            n=2;value=0x88780078;break
        case 'GetCurrentDirectoryW':case 'GetCurrentDirectoryA':{
            const wide=s.endsWith('W')
            n=2;value=corePathResult(view,wide?paths.cwd.replaceAll('/','\\'):paths.cwd,b,a,wide,0,kernelState.setLastError)
            break
        }
        case 'SHFileOperationW':case 'remove':case 'rename':
        case 'MoveFileA':case 'MoveFileW':case 'DeleteFileA':case 'DeleteFileW':case 'CopyFileW':{
            const change=(op,source,target,exclusive)=>coreFileChange(op,source,target,exclusive,{
                stat:fs.stat,
                dir:path=>fs.dir(path)||dirs.has(norm(path)),
                locked(file,reading){
                    if(recordings.has(file)||!reading&&fileMappings.active(file))return true
                    for(const h of handles.values())if(h?.f===file&&(!reading||!(h.share&1)))return true
                    return false
                },
                commit:(...args)=>fs.change(...args,entries=>{
                    if(options.profiles)saving=options.profiles.write(entries)
                })
            })
            if(s==='SHFileOperationW'){
                n=1
                value=coreShellFile(view,a,wideStr,(op,src,dst,exclusive)=>
                    change(op,fullPath(src),dst&&fullPath(dst),exclusive))
                break
            }
            const crt=s==='remove'||s==='rename'
            const op=s==='remove'||s.startsWith('Delete')?'delete':s==='rename'||s.startsWith('Move')?'move':'copy'
            if(!crt)n=op==='delete'?1:op==='move'?2:3
            const readPath=ptr=>{
                if(!ptr)return ''
                const path=s.endsWith('W')?wideStr(ptr):str(ptr)
                return path?fullPath(path):''
            }
            let source,target
            try{
                source=readPath(a)
                if(op!=='delete')target=readPath(b)
            }catch{
                if(crt){crtError(22);value=-1}else kernelState.setLastError(998)
                break
            }
            const error=change(op,source,target,c)
            if(crt){
                if(error){crtError(({2:2,3:2,5:13,32:13,183:17,112:28,123:22})[error]??5);value=-1}
            }else if(error)kernelState.setLastError(error)
            else value=1
            break
        }
        case 'CreateFileW':case 'CreateFileA':{
            const path=s.endsWith('W')?wideStr(a):str(a)
            trace.latest().push(path)
            n=7
            value=coreOpenFile(path,b,c,arg(4),arg(5),{fs,handles,next:kernelState.next,recordings,
                mappings:fileMappings,error:kernelState.setLastError})
            break
        }
        case 'GetFileType':value=handles.get(a)?.kind==='console'?2:handles.get(a)?.f?1:0;n=1;break
        case 'GetFileSize':case 'GetFileSizeEx':
            value=coreFileSize(handles.get(a),b,s==='GetFileSizeEx',view,kernelState.setLastError)
            n=2;break
        case 'GetOverlappedResult':
            n=4;value=coreOverlappedResult(handles.get(a),b,c,d,view,kernelState.setLastError);break
        case 'ReadFile':case 'WriteFile':{
            if(s==='WriteFile'&&handles.get(a)?.kind==='console'){
                n=5;value=terminal.write(a,b,c,d,arg(4));break
            }
            if(options.coreFileIO!==false){
                n=5
                value=coreTransfer(handles.get(a),b,c,d,arg(4),s==='WriteFile',
                    {fs,guest,view,handles,notify:h=>threads.notify(h),error:kernelState.setLastError})
                break
            }
            if(arg(4))throw Error('overlapped IO')
            const file=handles.get(a)
            if(!file?.f){n=5;if(d)put(d,0);kernelState.setLastError(6);break}
            if(s==='ReadFile'){
                const size=fs.readInto(file,c,guest,b);if(d)put(d,size)
            }else{fs.write(file,guest.subarray(b,b+c));if(d)put(d,c)}
            value=1;n=5;break
        }
        case 'SetFilePointer':{
            const file=handles.get(a)
            if(options.coreFileIO!==false){
                n=4
                value=coreSetFilePointer(file,b,c,d,view,kernelState.setLastError)
                break
            }
            const {pos,error}=coreSeek(file,b,c?get(c):null,d)
            n=4
            if(error){kernelState.setLastError(error);value=0xffffffff;break}
            if(c)put(c,Math.floor(pos/4294967296))
            file.pos=pos
            value=pos>>>0
            if(value===0xffffffff)kernelState.setLastError(0)
            break
        }
        case 'SetEndOfFile':
            n=1
            if(fileMappings.active(handles.get(a)?.f)){kernelState.setLastError(1224);break}
            value=coreSetEndOfFile(handles.get(a),fs,kernelState.setLastError);break
        case 'FlushFileBuffers':n=1;value=+!!handles.get(a)?.f;break

        case 'FindFirstFileW':case 'FindFirstFileA':case 'FindNextFileW':case 'FindNextFileA':{
            const wide=s.endsWith('W'),first=s.startsWith('FindFirst')
            const items=first?fs.find(wide?wideStr(a):str(a)):handles.get(a)
            n=2
            if(!first&&!Array.isArray(items)){kernelState.setLastError(6);break}
            if(!items?.length){kernelState.setLastError(first?2:18);value=first?-1:0;break}
            const error=coreFindData(view,b,wide,items[0])
            if(error){kernelState.setLastError(error);value=first?-1:0;break}
            items.shift()
            if(first){value=kernelState.next();handles.set(value,items)}else value=1
            break
        }
        case '__uncaught_exception':value=+(cleanupDepth>0);break
        case 'GetDriveTypeA':case 'GetDriveTypeW':value=3;n=1;break
        case 'GetLogicalDrives':value=12;break
        case 'GetDiskFreeSpaceExA':case 'GetDiskFreeSpaceExW':
            if(b)view.setBigUint64(b,2n**30n,true)
            if(c)view.setBigUint64(c,8n*2n**30n,true)
            if(d)view.setBigUint64(d,2n**30n,true)
            value=1;n=4;break
        case 'CryptProtectData':case 'CryptUnprotectData':
            n=7
            pendingProtection=protection.invoke(s,Array.from({length:n},(_,i)=>arg(i)))
            break
        case 'LocalFree':n=1;value=protection.free(a);break
        case 'FormatMessageA':
            // No system message table in the browser.
            n=7
            if(arg(4)&&arg(4)<=guest.length-4){
                if(a&256)put(arg(4),0)
                else if(arg(5))guest[arg(4)]=0
            }
            kernelState.setLastError(317);break
        case 'RegOpenKeyExW':value=2;n=5;break
        case 'GetProfileIntA':case 'GetProfileIntW':value=c;n=3;break
        case 'GetPrivateProfileIntA':case 'GetPrivateProfileIntW':value=c;n=4;break
        case 'localeconv':{
            if(!get(locale+72)){
                const fields=alloc(48);put(locale+72,fields)
                const empty=text('')
                for(let i=0;i<10;i++)put(fields+4*i,i===0?text('.'):empty)
                guest.fill(127,fields+40,fields+48)
            }
            value=get(locale+72);break
        }
        case 'strspn':case 'strcspn':value=coreStringSpan(guest,a,b,s==='strspn');break
        case 'GetThreadTimes':case 'GetProcessTimes':
            n=5;value=kernelHandles.times(s==='GetProcessTimes',a,b,c,d,arg(4));break
        case 'GetProcessTimesA':throw Error(s)
        case 'GetComputerNameA':case 'GetUserNameA':{
            n=2
            const user=s==='GetUserNameA',name=user?'Player':'WASM'
            if(!coreGuestRange(view,b,4)){kernelState.setLastError(998);break}
            if(get(b)<=name.length){put(b,name.length+1);kernelState.setLastError(user?122:111);break}
            if(!coreGuestRange(guest,a,name.length+1)){kernelState.setLastError(998);break}
            guest.set(new TextEncoder().encode(name+String.fromCharCode(0)),a)
            put(b,name.length+(user?1:0));value=1;break
        }
        case 'TlsAlloc':value=tls.alloc();break
        case 'TlsSetValue':value=tls.set(a,b);n=2;break
        case 'TlsGetValue':value=tls.get(a);n=1;break
        case 'TlsFree':value=tls.free(a);n=1;break
        case 'GlobalMemoryStatus':{
            const free=guest.length-pool.top-(pool.top<0x10000000?0x2000000:0)
            ;[32,Math.floor(100*(1-free/(guest.length-0xb000000))),guest.length,free,guest.length,free,guest.length,free].forEach((x,i)=>put(a+i*4,x))
            n=1;break
        }
        case 'GetSystemInfo':
            guest.fill(0,a,a+36)
            ;[0,4096,0x10000,guest.length-1,1,1,586,65536,6].forEach((x,i)=>put(a+4*i,x))
            n=1;break
        case 'GetProcessAffinityMask':
            n=3
            if(a!==0xffffffff){kernelState.setLastError(6);break}
            if(!writable(b,4)||!writable(c,4)){kernelState.setLastError(998);break}
            put(b,1);put(c,1);value=1;break
        case 'SetThreadAffinityMask':value=b===1?1:0;n=2;break
        case 'GetThreadPriority':n=1;value=kernelHandles.threadPriority(a);break
        case 'GetPriorityClass':n=1;value=kernelHandles.priority(a);break
        case 'SetPriorityClass':n=2;value=kernelHandles.priority(a,b);break
        case 'GetVersionExW':put(a+4,5);put(a+8,1);put(a+12,2600);put(a+16,2);value=1;n=1;break
        case '_CIcosh':case '_CIexp':case '_CIsqrt':case '_CItanh':
            w.push_float(coreUnaryMath(s.slice(3),w.pop_float(),code=>put(teb+0x400,code)));break
        case '_CIsinh':case '_CIasin':case '_CIacos':
            w.push_float(Math[s.slice(3)](w.pop_float()));break
        case '_CIpow':case '_CIfmod':{
            const y=w.pop_float(),x=w.pop_float()
            w.push_float(s==='_CIpow'?x**y:x%y);break
        }
        case '_hypot':case 'atan2':case 'pow':case 'fmod':
        case 'log10':case 'sinh':case 'cosh':case 'tanh':
        case 'acos':case 'asin':case 'atan':case 'cos':case 'sin':case 'tan':
        case 'exp':case 'log':case 'sqrt':case 'ceil':case 'fabs':{
            const x=view.getFloat64(sp+4,true)
            let y=0,result,code=0
            if(s==='_hypot'||s==='atan2'||s==='pow'||s==='fmod'){
                y=view.getFloat64(sp+12,true)
                result=s==='_hypot'?Math.hypot(x,y):s==='fmod'?x%y:Math[s](x,y)
                if((s==='_hypot'||dll.toLowerCase()==='msvcr71.dll')&&Number.isFinite(x)&&Number.isFinite(y)&&!Number.isFinite(result))code=Number.isNaN(result)?33:34
            }else result=coreUnaryMath(s,x,error=>code=error)
            const handler=code&&dll.toLowerCase()==='msvcr71.dll'&&handles.get('crt.matherr')
            if(handler){
                coreMathCallback(view,alloc,release,callback,handler,s,x,y,result,code,(v,error)=>{
                    if(error)crtError(error)
                    w.push_float(v);r[0]=0;r[4]=sp+4;r[8]=ret
                })
                return
            }
            if(code)crtError(code)
            w.push_float(result);break
        }
        case 'atof':{
            const x=parseFloat(str(a))
            w.push_float(Number.isNaN(x)?0:x);break
        }
        // The local single-player server constructs two 32-byte voice
        // objects even with voice disabled. Voice chat is unavailable offline.
        case '??0CBF2VoipServer@BF2VoipServer@@QAE@XZ':
            if(!coreGuestRange(guest,r[1],32))throw Error('invalid voice object')
            voiceObjects.set(r[1],'idle')
            guest.fill(0,r[1],r[1]+32);value=r[1];break
        case '??1CBF2VoipServer@BF2VoipServer@@QAE@XZ':
        case '?Shutdown@CBF2VoipServer@BF2VoipServer@@QAE?AW4VRESULT@VOIP@@XZ':
            voiceObject(r[1])
            if(s.startsWith('??1'))voiceObjects.delete(r[1])
            else voiceObjects.set(r[1],'idle')
            put(r[1],0);break
        case '?Initialize@CBF2VoipServer@BF2VoipServer@@QAE?AW4VRESULT@VOIP@@_N@Z':
            voiceObject(r[1])
            voiceObjects.set(r[1],'offline')
            put(r[1],0);n=1;value=-1;break
        case '?CreateInstance@CBF2VoipServer@BF2VoipServer@@QAE?AW4VRESULT@VOIP@@IV?$basic_string@DU?$char_traits@D@std@@V?$allocator@D@2@@std@@AAH@Z':
            voiceObject(r[1])
            // thiscall, port + by-value MSVC 7.1 string + output reference
            if(!coreGuestRange(guest,arg(8),4))throw Error('invalid voice output')
            if(arg(7)>=16)release(arg(2))
            put(arg(8),-1);n=9;value=-1;break
        case '?Update@CBF2VoipServer@BF2VoipServer@@QAE?AW4VRESULT@VOIP@@XZ':
            if(voiceObject(r[1])==='offline')put(r[1],0)
            value=-1;break
        case 7: // DirectSoundCaptureEnumerateA, no capture devices
            if(dll.toLowerCase()!=='dsound.dll')throw Error(key)
            n=2;if(!a)value=0x80070057;break
        case 9:{ // GetDeviceID
            if(dll.toLowerCase()!=='dsound.dll')throw Error(key)
            n=2
            if(!coreGuestRange(guest,a,16)||!coreGuestRange(guest,b,16)){value=0x80070057;break}
            const id=get(a)
            if(id===0xdef00001||id===0xdef00003||!sound){
                guest.fill(0,b,b+16);value=0x88780078;break
            }
            const source=id===0xdef00000||id===0xdef00002?device.guid:a
            guest.copyWithin(b,source,source+16);break
        }
        case 1:case 6: // No native DirectSound or capture driver
            if(dll.toLowerCase()!=='dsound.dll')throw Error(key)
            n=3;if(!coreGuestRange(guest,b,4)){value=0x80070057;break}
            put(b,0);value=0x88780078;break
        case '_fpclass':value=fpclass(a,b);break
        case '_finite':value=+Number.isFinite(view.getFloat64(sp+4,true));break
        case 'memchr':value=coreByteOperation(guest,s,a,b,c);break
        case '_strlwr':case '_strupr':value=coreStringCase(guest,a,s==='_strupr');break
        case '_ultoa':{
            if(c<2||c>36){put(teb+0x400,22);break}
            const bytes=new TextEncoder().encode(a.toString(c)+String.fromCharCode(0))
            if(!coreGuestRange(guest,b,bytes.length)){put(teb+0x400,22);break}
            guest.set(bytes,b);value=b;break
        }
        case '_itoa':{
            if(c<2||c>36)throw Error('radix '+c)
            guest.set(new TextEncoder().encode((c===10?a|0:a).toString(c)+String.fromCharCode(0)),b)
            value=b;break
        }
        case 'GetFullPathNameA':{
            n=4
            if(!a||!str(a)){kernelState.setLastError(87);break}
            value=corePathResult(view,fullPath(str(a)).replaceAll('/',String.fromCharCode(92)),
                c,b,false,d,kernelState.setLastError)
            break
        }
        case '_ftime':case '_strdate':case '_strtime':
            value=coreCrtClock(view,s,a,Date.now(),west,code=>put(teb+0x400,code));break
        case 'time':case 'clock':value=coreClock(view,s,a,start);break
        case 'srand':seed=a;break
        case 'rand':seed=(Math.imul(214013,seed)+2531011)>>>0;value=(seed>>>16)&32767;break
        case '_Gettnames':value=coreTimeNames(view,crtAlloc);break
        case '_Getdays':case '_Getmonths':value=text(coreCalendarNames(s==='_Getmonths'));break
        case 'strftime':case '_Strftime':
            if(!coreGuestRange(guest,d,36)||s==='_Strftime'&&arg(4)&&!coreIsTimeNames(view,arg(4),live.get(arg(4)))){crtError(22);break}
            value=coreStrftime(guest,a,b,c,Array.from({length:9},(_,i)=>get(d+4*i)|0),crtError)
            break
        case 'perror':{
            const message=coreCrtErrorText(get(teb+0x400))
            const prefix=a?str(a):''
            if(globalThis.BF2_TRACE)console.error('stdio',(prefix?prefix+': ':'')+message+'\n')
            break
        }
        case 'strerror':{
            const key='crt.strerror.'+threads.id
            value=handles.get(key)
            if(!value){value=alloc(64);handles.set(key,value)}
            guest.set(new TextEncoder().encode(coreCrtErrorText(a)+'\0'),value)
            break
        }
        case 'asctime':case 'ctime':case 'mktime':{
            const scalar=s==='ctime'
            if(!coreGuestRange(guest,a,scalar?4:36)||scalar&&(get(a)|0)<0){
                crtError(22);value=s==='mktime'?-1:0;break
            }
            const fields=scalar?coreLocalCalendar(get(a),west):Array.from({length:9},(_,i)=>get(a+4*i)|0)
            if(s==='mktime'){
                const result=coreMakeTime(fields,west)
                if(!result){crtError(22);value=-1;break}
                result.calendar.forEach((v,i)=>put(a+4*i,v))
                value=result.seconds;break
            }
            const formatted=coreAsciiTime(fields)
            if(!formatted){crtError(22);break}
            const key='crt.asctime.'+threads.id
            value=handles.get(key)
            if(!value){value=alloc(26);handles.set(key,value)}
            guest.set(new TextEncoder().encode(formatted+'\0'),value)
            break
        }
        case 'gmtime':case 'localtime':{
            if(!coreGuestRange(guest,a,4)||(get(a)|0)<0){put(teb+0x400,22);break}
            const key='crt.tm.'+threads.id
            value=handles.get(key)
            if(!value){value=alloc(36);handles.set(key,value)}
            coreLocalCalendar(get(a),s==='gmtime'?0:west).forEach((v,i)=>put(value+4*i,v))
            break
        }
        case 'FileTimeToSystemTime':case 'SystemTimeToFileTime':case 'CompareFileTime':
        case 'SystemTimeToTzSpecificLocalTime':
            n=s==='SystemTimeToTzSpecificLocalTime'?3:2
            value=coreTime(view,s,a,b,c,kernelState.setLastError);break
        case 'GetLocalTime':case 'GetSystemTime':{
            if(options.coreTime!==false){
                n=1;value=coreTime(view,s,a,b,c,kernelState.setLastError);break
            }
            const date=new Date(),field=k=>date['get'+(s==='GetLocalTime'?'':'UTC')+k]()
            ;['FullYear','Month','Day','Date','Hours','Minutes','Seconds','Milliseconds'].forEach((k,i)=>view.setUint16(a+2*i,field(k)+(i===1?1:0),true))
            n=1;break
        }
        case 'GetFileAttributesExW':case 'GetFileAttributesExA':{
            n=3
            if(options.coreFileIO===false){kernelState.setLastError(2);break}
            if(!a){kernelState.setLastError(87);break}
            const path=norm(s.endsWith('W')?wideStr(a):str(a))
            value=coreFileAttributes(view,c,b,fs.stat(path),dirs.has(path)||fs.dir(path),kernelState.setLastError)
            break
        }
        case 'SHGetFolderPathW':case 'SHGetFolderPathA':{
            const path='C:/Documents and Settings/Player/My Documents'
            if((b&255)!==5)throw Error('unknown folder '+b)
            if(s.endsWith('W'))for(let i=0;i<=path.length;i++)view.setUint16(arg(4)+2*i,path.charCodeAt(i)||0,true)
            else guest.set(new TextEncoder().encode(path+String.fromCharCode(0)),arg(4))
            n=5;break
        }
        case 'WideCharToMultiByte':case 'MultiByteToWideChar':{
            const toBytes=s==='WideCharToMultiByte'
            n=toBytes?8:6
            value=coreConvertText(view,toBytes,a,b,c,d,arg(4),arg(5),
                toBytes?arg(6):0,toBytes?arg(7):0,kernelState.setLastError)
            break
        }
        case '__crtCompareStringA':case '__crtCompareStringW':
            value=crtLocale.compare(s.endsWith('W')?2:1,a,b,c,d,arg(4),arg(5),arg(6));break
        case '__crtLCMapStringA':case '__crtLCMapStringW':
            value=crtLocale.map(s.endsWith('W')?2:1,a,b,c,d,arg(4),arg(5),arg(6));break
        case '__crtGetStringTypeW':case 'GetStringTypeW':
            n=s==='GetStringTypeW'?4:0
            value=crtLocale.type(a,b,c,d);break
        case 'wcstombs':case 'mbstowcs':
            value=coreLocaleConvert(view,a,b,c,s==='wcstombs',code=>put(teb+0x400,code));break
        case 'wcslen':value=coreWideLength(view,a);break
        case 'LoadLibraryA':case 'LoadLibraryExA':{
            const lib=str(a).split(String.fromCharCode(92)).pop().toLowerCase()
            trace.latest().push(lib)
            value=lookup.get(lib)
            if(value&&lib!=='bf2.exe'&&!attached.has(lib)){
                if(s==='LoadLibraryExA'&&c)throw Error('unsupported load flags '+hex(c))
                attach(lib,lib,s==='LoadLibraryA'?8:16);return
            }
            if(value&&references.has(lib))references.set(lib,references.get(lib)+1)
            if(!value&&exportLibraries.has(lib)){
                if(!libs.has(lib)){
                    const handle=0xe000000+libs.size*65536
                    libs.set(lib,handle)
                    librariesByHandle.set(handle,lib)
                }
                value=libs.get(lib)
            }
            if(!value){
                kernelState.setLastError(126)
                if(lib==='pbcl.dll')options.onMissingPunkBuster?.()
            }
            n=s==='LoadLibraryA'?1:3;break
        }
        case 'GetProcAddress':{
            const lib=librariesByHandle.get(a)
            const sym=b<65536?b:str(b)
            trace.latest().push(lib,sym)
            if(lib==='psapi.dll'&&['GetProcessMemoryInfo','GetPerformanceInfo'].includes(sym)&&!symbols.has(lib+'!'+sym)){
                bindPsapi(sym)
            }
            value=symbols.get(lib+'!'+sym)||0
            if(!value)kernelState.setLastError(127)
            if(lib)options.onResolve?.(lib,typeof sym==='number'?'#'+sym:sym,!!value)
            n=2;break
        }
        case 'FreeLibrary':{
            n=1
            const lib=[...lookup].find(([,base])=>base===a)?.[0]
            if(!lib||!attached.has(lib)){
                value=+[...libs.values()].includes(a)
                if(!value)kernelState.setLastError(6)
                break
            }
            const count=references.get(lib)
            if(count>1){references.set(lib,count-1);value=1;break}
            const image=unloadedImages.get(lib)
            if(!image)throw Error('unmodelled DLL unload '+lib)
            const m=Object.values(modules).find(x=>x.base===a)
            callback(a+m.entry,[a,0,0],()=>{
                attached.delete(lib);references.delete(lib)
                guest.set(image,a)
                moduleEvents.push(['detach',lib])
                if(lib==='aidll.dll')options.streaming?.cancel()
                r[0]=1;r[4]=sp+8;r[8]=ret
            })
            return
        }
        case 'EmptyWorkingSet':{
            n=1
            const code=coreProcessError(handles,a,0x500)
            if(code){kernelState.setLastError(code);break}
            // Release only regenerable file read windows, never overlay data,
            // mapped pages, or memory belonging to the browser or other VMs.
            for(const file of handles.values())if(file?.f&&!file.f.data&&file.cache){
                delete file.cache;delete file.start
            }
            value=1;break
        }
        case 'GetProcessMemoryInfo':case 'GetPerformanceInfo':{
            // Report committed guest address space, never host process data.
            const process=s==='GetProcessMemoryInfo',out=process?b:a
            n=process?3:2
            const size=process?40:56
            if(process&&a!==0xffffffff&&!handles.get(a)?.process){kernelState.setLastError(6);break}
            if((process?c:b)<size){kernelState.setLastError(122);break}
            if(!coreGuestRange(guest,out,size)){kernelState.setLastError(998);break}
            const committed=pool.top-(pool.top>=0x10000000?0x2000000:0)
            const pages=Math.ceil(committed/4096),limit=guest.length/4096
            const fields=process?[40,0,committed,committed,0,0,0,0,committed,committed]:
                [56,pages,limit,pages,limit,limit-pages,0,0,0,0,4096,handles.size,1,threads.count]
            fields.forEach((v,i)=>put(out+4*i,v))
            value=1;break
        }
        case 'GetModuleFileNameExA':throw Error('module enumeration')
        case 'OutputDebugStringA':{
            n=1
            const message=str(a)
            trace.latest().push(message.slice(0,200))
            guestDebugger.output(message,threads.id,r)
            break
        }
        case 'SystemParametersInfoA':
            n=4
            if(options.coreSystemParameters===true)value=parameters.invoke(a,b,c,d)
            else kernelState.setLastError(50)
            break
        case 'GetWindowsDirectoryA':case 'GetSystemDirectoryA':{
            const path=s==='GetWindowsDirectoryA'?'C:/WINDOWS':'C:/WINDOWS/system32'
            n=2;value=corePathResult(view,path,a,b,false,0,kernelState.setLastError)
            break
        }
        case 'CreateDirectoryW':case 'CreateDirectoryA':
        case 'GetFileAttributesW':case 'GetFileAttributesA':{
            const p=norm(s.endsWith('W')?wideStr(a):str(a))
            if(s.startsWith('Create')){
                n=2
                if(dirs.has(p)||fs.dir(p))kernelState.setLastError(183)
                else{dirs.add(p);changes.change(p,2|64);value=1}
            }else{
                n=1;value=dirs.has(p)||fs.dir(p)?16:fs.stat(p)?.readOnly?33:fs.stat(p)?32:-1
                if(value===-1)kernelState.setLastError(2)
            }
            break
        }
        case 'GetTempPathA':
            n=2;value=corePathResult(view,coreTempPath(variable),b,a,false,0,kernelState.setLastError);break
        case 'GetTempFileNameA':case 'GetTempFileNameW':{
            n=4
            const wide=s.endsWith('W')
            value=coreTempFile(view,coreGuestString(guest,a,wide),b?coreGuestString(guest,b,wide):'',c,d,wide,
                path=>dirs.has(norm(fullPath(path)))||fs.dir(fullPath(path)),
                path=>fs.open(fullPath(path),1),kernelState.setLastError)
            break
        }
        case 'ExpandEnvironmentStringsA':
            n=3;value=coreExpandEnvironment(view,coreGuestString(guest,a),b,c,variable,kernelState.setLastError);break
        case 'lstrcpyA':{
            n=2
            const end=b&&b<guest.length?guest.indexOf(0,b):-1
            if(end<0||!coreGuestRange(guest,a,end-b+1)){kernelState.setLastError(998);break}
            guest.copyWithin(a,b,end+1);value=a;break
        }
        case 'lstrcmpiA':{
            n=2
            const x=coreGuestString(guest,a)?.toLowerCase(),y=coreGuestString(guest,b)?.toLowerCase()
            if(x==null||y==null){kernelState.setLastError(998);break}
            value=x<y?-1:x>y?1:0;break
        }
        case 'GetEnvironmentVariableA':{
            n=3
            const source=a&&environment(str(a))
            if(!source){kernelState.setLastError(203);break}
            const size=str(source).length+1
            if(c<size){value=size;break}
            if(!coreGuestRange(guest,b,size)){kernelState.setLastError(998);break}
            guest.copyWithin(b,source,source+size);value=size-1;break
        }
        case 'RegCreateKeyExA':
            n=9;value=c||arg(4)>1||arg(6)?87:a===0x80000002||handles.get(a)?.installationPath?5:
                userRegistry.open(a,b,arg(5),arg(7),true,arg(8));break
        case 'RegSetValueExA':
            n=6;value=a===0x80000002||handles.get(a)?.installationPath?5:
                userRegistry.set(a,b,c,d,arg(4),arg(5));break
        case 'RegOpenKeyExA':case 'RegOpenKeyA':{
            n=s==='RegOpenKeyA'?3:5
            const out=n===3?c:arg(4)
            value=n===5&&c?87:userRegistry.owns(a)?userRegistry.open(a,b,n===3?0x20019:d,out):
                !joiningInternet?2:installation?.open(a,b,out)??2
            break
        }
        case 'RegQueryValueExA':
            n=6;value=userRegistry.owns(a)?userRegistry.query(a,b,c,d,arg(4),arg(5)):
                installation?.query(a,b,d,arg(4),arg(5))??6;break
        case 'RegCloseKey':
            n=1;value=userRegistry.owns(a)?userRegistry.close(a):installation?.close(a)??6;break
        case 'timeGetTime':value=coreClock(view,s,a,start);break
        case 'timeBeginPeriod':case 'timeEndPeriod':n=1;value=97;break
        case 'SetProcessWorkingSetSize':kernelState.setLastError(50);n=3;break
        case 'SetThreadPriority':n=2;value=kernelHandles.threadPriority(a,b);break
        case 'SetErrorMode':n=1;value=get(teb+0x200);put(teb+0x200,a);break
        case 'UnhandledExceptionFilter':
            seh.unhandled(a,result=>{r[0]=result;r[4]=sp+8;r[8]=ret})
            return
        case '__CppXcptFilter':case '_XcptFilter':
            if(s==='__CppXcptFilter'&&a!==0xe06d7363)break
            seh.unhandled(b,result=>{r[0]=result;r[4]=sp+4;r[8]=ret})
            return
        case '_local_unwind2':
            seh.local(a,b,r[5],()=>{r[4]=sp+4;r[8]=ret})
            return
        case '_except_handler3':
            seh.handler(a,b,c,result=>{r[0]=result;r[4]=sp+4;r[8]=ret})
            return
        case '__CxxFrameHandler':
            seh.cppFrame(a,b,r[0],result=>{r[0]=result;r[4]=sp+4;r[8]=ret})
            return
        case '_CxxThrowException':seh.raise(a,b);return
        case 'SetUnhandledExceptionFilter':n=1;value=seh.exchange(a);break
        case 'FindWindowA':n=2;break
        case 'IsDebuggerPresent':value=Number(guestDebugger.attached);break
        case 'GetSystemMetrics':{
            const v={0:1024,1:768,4:24,16:1024,17:744,80:1}
            value=v[a]||0;n=1;break
        }
        case '___unguarded_readlc_active_add_func':value=active;break
        case '___lc_handle_func':value=locale;break
        case '___lc_codepage_func':case '___lc_collate_cp_func':case '___setlc_active_func':break
        case '___mb_cur_max_func':value=1;break
        case '__pctype_func':value=ctype;break
        case 'CreateThread':n=6;value=kernelHandles.create(b,c,d,arg(4),arg(5));break
        case 'ResumeThread':n=1;value=kernelHandles.resume(a);break
        case 'ExitThread':
            if(threads.id===1)throw Error('main thread exit '+a)
            finishThread(a);n=1;break
        case 'TerminateThread':n=2;value=kernelHandles.terminate(a,b);break
        case 'GetExitCodeThread':n=2;value=kernelHandles.status(a,b);break
        case 'CreateMutexA':case 'CreateEventA':case 'CreateSemaphoreA':{
            const name=s==='CreateMutexA'?c:d
            n=s==='CreateMutexA'?3:4
            value=kernelHandles.sync(s,name?str(name):'',b,c)
            break
        }
        case 'SetEvent':case 'ResetEvent':case 'ReleaseMutex':case 'ReleaseSemaphore':{
            n=s==='ReleaseSemaphore'?3:1
            const error=coreSignalSync(s,handles.get(a),threads,b,c,view)
            if(error)kernelState.setLastError(error)
            else value=1
            break
        }
        case 'FindClose':case 'CloseHandle':value=+closeHandle(a,s);if(!value)kernelState.setLastError(6);n=1;break
        case 'WaitForSingleObject':n=2;value=kernelHandles.wait(a,b);break
        case 'WaitForMultipleObjects':n=4;value=kernelHandles.waitMany(a,b,c,d);break
        case 'setlocale':value=!b||str(b)==='C'?text('C'):0;break
        case '__iob_func':value=data._iob;break
        case 'isdigit':value=coreDigit(a);break
        case 'iswalpha':case 'iswdigit':case 'iswspace':case 'iswpunct':
            value=coreWideClass(s,a);break
        case 'isspace':value=coreSpace(a);break
        case 'atoi':case 'atol':
            value=Number(coreParseInteger(guest,a,10,true,32,code=>put(teb+0x400,code)).value);break
        case 'strchr':case 'strrchr':value=findByte(guest,a,b,s==='strrchr');break
        case 'strtok':value=strtok(threads.id,a,b);break
        case 'strstr':value=coreStringSearch(guest,a,b);break
        case 'GetACP':value=1252;break
        case 'GetOEMCP':value=437;break
        case 'GetLocaleInfoA':
            n=4;value=coreLocaleInfo(view,a,b,c,d,kernelState.setLastError);break
        case 'CompareStringA':
            n=6;value=coreCompareEnglish(guest,coreSingleBytePages[1252],a,b,c,d,arg(4),arg(5),kernelState.setLastError);break
        case 'GetUserDefaultLCID':case 'GetThreadLocale':value=1033;break
        case 'InterlockedIncrement':case 'InterlockedDecrement':
        case 'InterlockedExchange':case 'InterlockedCompareExchange':
            n=s==='InterlockedCompareExchange'?3:s==='InterlockedExchange'?2:1
            value=coreInterlocked(guest,s,a,b,c);break
        case 'strncpy':value=copyBounded(guest,a,b,c);break
        case 'strcpy':value=coreStringCopy(guest,a,b);break
        case '??_U@YAPAXI@Z':value=alloc(a);break
        case '??_V@YAXPAX@Z':release(a);break
        case '??0exception@@QAE@XZ':value=exceptions.construct(r[1],0,0,0);break
        case '??0exception@@QAE@ABQBD@Z':n=1;value=exceptions.indirect(r[1],a);break
        case '??0exception@@QAE@ABV0@@Z':n=1;value=exceptions.copy(r[1],0,a);break
        case '??0bad_cast@@QAE@PBD@Z':n=1;value=exceptions.construct(r[1],1,a,1);break
        case '??0bad_cast@@QAE@ABV0@@Z':n=1;value=exceptions.copy(r[1],1,a);break
        case '??1exception@@UAE@XZ':exceptions.destroy(r[1],0);break
        case '??1bad_cast@@UAE@XZ':exceptions.destroy(r[1],1);break
        case '??1type_info@@UAE@XZ':exceptions.destroy(r[1],2);break
        case '?what@exception@@UBEPBDXZ':value=exceptions.what(r[1]);break
        case '?_set_new_handler@@YAP6AHI@ZP6AHI@Z@Z':value=exceptions.exchange(a);break
        case '_callnewh':{
            const fn=exceptions.current()
            if(!fn)break
            callback(fn,[a],result=>{r[0]=+!!result;r[4]=sp+4;r[8]=ret},true)
            return
        }
        case '_beginthread':value=crtThreads.begin(false,a,b,c,0,0,0);break
        case '_beginthreadex':value=crtThreads.begin(true,c,b,d,arg(4),arg(5),a);break
        case '_endthread':
            if(threads.id===1)throw Error('main CRT thread exit')
            finishThread(0);break
        case '_lock':crtThreads.lock(a);break
        case '_unlock':crtThreads.unlock(a);break
        case 'GetSystemTimeAsFileTime':
            value=coreClock(view,s,a,start);n=1;break
        case 'GetVersion':value=0x0a280105;break
        case 'GetVersionExA':put(a+4,5);put(a+8,1);put(a+12,2600);put(a+16,2);value=1;n=1;break
        case 'GetCurrentProcess':value=-1;break
        case 'GetCurrentThread':value=-2;break
        case 'GetModuleFileNameA':{
            const file=Object.keys(modules).find(x=>modules[x].base===(a||0x400000))
            n=3
            if(!file){kernelState.setLastError(126);break}
            if(!c){kernelState.setLastError(122);break}
            if(!writable(b,c)){kernelState.setLastError(998);break}
            const path='D:/BF2/'+file
            // XP returns the capacity and omits the terminator on truncation.
            value=Math.min(path.length,c)
            guest.set(new TextEncoder().encode(path.slice(0,value)),b)
            if(value<c)guest[b+value]=0
            break
        }
        case '__dllonexit':
            value=coreDllOnExit(guest,a,b,c,{get,put,alloc:crtAlloc,live,retire:pool.retire});break
        case '_controlfp':{
            // MS CRT exception masks and precision use different bits from the x87 CW.
            const u=new Uint16Array(w.memory.buffer,w.control_addr(),1)
            const masks=[16,0x80000,8,4,2,1]
            let old=((u[0]>>2)&0x300)|([2,0,1,0][u[0]>>8&3]<<16)|((u[0]&4096)<<6)
            masks.forEach((mask,i)=>{if(u[0]&(1<<i))old|=mask})
            value=(old&~b)|(a&b)
            if(b){
                let cw=(u[0]&~0x1f3f)|((value&0x300)<<2)|([3,2,0,0][value>>16&3]<<8)|((value&0x40000)>>6)
                masks.forEach((mask,i)=>{if(value&mask)cw|=1<<i})
                u[0]=cw
            }
            break
        }
        case 'FindResourceA':case 'FindResourceW':case 'SizeofResource':
        case 'LoadResource':case 'LockResource':case 'FreeResource':
            n=s.startsWith('Find')?3:s==='LockResource'||s==='FreeResource'?1:2
            value=peResource(s,a,b,c);break
        case 'GetModuleHandleA':{
            const lib=a?str(a).split(String.fromCharCode(92)).pop().toLowerCase():'bf2.exe'
            value=lib==='bf2.exe'||attached.has(lib)||attaching.some(m=>m.lib===lib)?lookup.get(lib):libs.get(lib)
            if(!value)kernelState.setLastError(126)
            n=1;break
        }
        case 'GetCommandLineA':value=cmd;break
        case 'GetCurrentProcessId':value=pid;break
        case 'GetProcessHeap':value=processMemory.processHeap;break
        case 'DisableThreadLibraryCalls':{
            // The pinned images have no static TLS (resource_directories.py).
            // This loader already suppresses all DLL thread notifications.
            const lib=librariesByHandle.get(a)
            n=1
            value=+(!!a&&lookup.get(lib)===a&&(lib==='bf2.exe'||a===startupModule||
                attached.has(lib)||attaching.some(m=>m.base===a)))
            if(!value)kernelState.setLastError(6)
            break
        }
        case 'GetLastError':value=kernelState.getLastError();break
        case 'SetLastError':kernelState.setLastError(a);n=1;break
        case 'GetTickCount':value=coreClock(view,s,a,start);break
        case 'GetStartupInfoA':guest.fill(0,a,a+68);put(a,68);n=1;break
        case '__p__fmode':value=fmode;break
        case '__p__commode':value=commode;break
        case '__getmainargs':put(a,args.length);put(b,argv);put(c,envp);break
        case '__setusermatherr':
            if(a)handles.set('crt.matherr',a)
            else handles.delete('crt.matherr')
            break
        case '__set_app_type':case '_ismbblead':break
        case '_onexit':if(a)callbacks.push(a);value=a;break
        case '_aligned_malloc':{
            if(!b||(b&(b-1))){crtError(22);break}
            const align=Math.max(4,b)
            const base=crtAlloc(a+align-1+4)
            if(base){
                value=Math.ceil((base+4)/align)*align
                put(value-4,base)
            }
            break
        }
        case 'calloc':value=crtAlloc(a*b);if(value)guest.fill(0,value,value+a*b);break
        // x86 _JUMP_BUFFER, plain frames only. Never skip an SEH unwind.
        case '_setjmp3':{
            if(b!==0)throw Error('unsupported _setjmp3 unwind parameters')
            if(!a||a>guest.length-64)throw Error('invalid jump buffer')
            const saved=[r[5],r[3],r[7],r[6],sp,ret,get(teb),0xffffffff,0x56433230,0]
            saved.forEach((word,i)=>put(a+4*i,word))
            break
        }
        case 'longjmp':{
            if(!a||a>guest.length-64||get(a+32)!==0x56433230||get(a+36)||
                get(a+24)!==get(teb)||get(a+28)!==0xffffffff)
                throw Error('unsupported longjmp unwind')
            const target=get(a+16)
            if(target<sp||target<get(teb+8)||target>get(teb+4)-4)
                throw Error('invalid longjmp stack')
            r[5]=get(a);r[3]=get(a+4);r[7]=get(a+8);r[6]=get(a+12)
            r[4]=target+4;r[8]=get(a+20);r[0]=b||1
            return
        }
        case '_initterm':
            if(b<a||b-a>0x100000||(b-a)%4)throw Error('invalid init array')
            // Build a chain of real guest RET addresses for the void initializers.
            r[8]=ret;r[4]+=4
            for(let at=b;at>a;){
                const fn=get(at-=4)
                if(fn){put(r[4]-=4,r[8]);r[8]=fn}
            }
            return
        default:throw Error('unimplemented '+key+' args '+[a,b,c,d].map(hex).join(' '))
        }
        r[0]=value;r[4]+=4+4*n;r[8]=ret
    }
    // Keep the JS path for older modules, checkpoints and detailed traces.
    if(allowFast){
        const crt=new Map([['tolower',1],['toupper',2],['floor',3],['memset',4],
            ['memcpy',5],['memmove',5],['memcmp',6],['strcmp',7],['_strcmpi',8],
            ['_stricmp',8],['strncmp',9],['_strnicmp',10],['strlen',11]])
        const kernel=new Map([['GetCurrentThreadId',12],['EnterCriticalSection',13],
            ['TryEnterCriticalSection',13],['LeaveCriticalSection',14]])
        if(w.fast_crt?.()){
            crt.set('malloc',17);crt.set('??2@YAPAXI@Z',17)
            crt.set('free',18);crt.set('??3@YAXPAX@Z',18)
            crt.set('fread',19);crt.set('memchr',20)
        }
        if(w.fast_stream_math?.()){
            crt.set('_CIacos',34);crt.set('_CIasin',35)
            crt.set('_CIpow',36);crt.set('_CIsinh',37)
            crt.set('getc',38);crt.set('fgetc',38)
        }
        if(w.bind_crt_data?.(ctype,teb+0x400)){
            const names=['isalpha','isalnum','isupper','islower','isxdigit','isdigit',
                'isspace','_errno','__uncaught_exception','ceil','_finite']
            names.forEach((name,i)=>crt.set(name,21+i))
            kernel.set('InitializeCriticalSection',32)
            kernel.set('DeleteCriticalSection',33)
        }
        if(w.fast_clock?.()){
            kernel.set('QueryPerformanceCounter',15)
            kernel.set('QueryPerformanceFrequency',16)
        }
        for(const [pc,[dll,s]] of imports){
            const lib=dll.toLowerCase()
            const kind=lib==='kernel32.dll'?kernel.get(s):
                lib==='msvcr71.dll'||lib==='msvcrt.dll'?crt.get(s):undefined
            if(!kind)continue
            bindFast(pc,dll+'!'+s,kind)
        }
    }
    let delay=null,exitCode
    const histogram=options.profile&&new Map()
    let sampled=0,waitMs=0,frameMs=0,switchMs=0,switches=0
    // Wall-time profiling leaves production Wasm batching intact. Host
    // entries include synchronous D3D work. Inline services count as Wasm.
    const timed=options.profile?.time
    const hostTimes=new Map(),pendingTimes=new Map()
    function recordWait(name,ms){
        let item=pendingTimes.get(name)
        if(!item)pendingTimes.set(name,item={name,calls:0,ms:0})
        item.calls++
        item.ms+=ms
    }
    let callbackMs=0
    const transitions=histogram&&!timed?new Map():null
    let wasmMs=0,hostMs=0
    // Per-frame breakdown is opt-in with wall-time profiling. Measure
    // synchronous inline services as part of their calling guest thread.
    let frameThreads,frameStart,runStart,framePCs
    function profileFrame(number,draws){
        // Keep sample order within the benchmark only. Bin offline so
        // ranking or sorting cannot perturb the next guest time slice.
        if(!timed){
            const steps=w.count()
            if(framePCs){
                const [start,count]=frameStart
                ;(options.profile.cpuFrames??=[]).push({number,steps:steps-start,draws:draws-count,pcs:framePCs})
            }
            frameStart=[steps,draws]
            framePCs=[]
            return
        }
        const now=performance.now()
        if(frameThreads){
            const [start,host,switching,count]=frameStart
            ;(options.profile.frames??=[]).push({number,draws:draws-count,ms:now-start,
                host:hostMs-host,switching:switchMs-switching,threads:frameThreads})
        }
        frameStart=[now,hostMs,switchMs,draws]
        frameThreads={}
    }
    const stageStart=performance.now()
    function measure(label){
        if(!histogram)return
        const byPage=new Map()
        let count=0
        for(const [pc,n] of histogram){
            const base=pc>>>16
            byPage.set(base,(byPage.get(base)||0)+n)
            count+=n
        }
        const top=map=>[...map].sort((a,b)=>b[1]-a[1]).slice(0,64).map(([pc,n])=>[hex(pc),n])
        const {reads,bytes,readMs}=options.profile
        ;(options.profile.stages??=[]).push({label,elapsed:performance.now()-stageStart,
            steps:w.count(),reads,bytes,readMs,waitMs,frameMs,switchMs,switches,count,pcs:top(histogram),pages:top(byPage)})
        if(timed){
            const stage=options.profile.stages.at(-1)
            stage.schedule={...scheduleStats}
            if(dispatches)stage.dispatchEdges=dispatches.take()
            stage.wasmMs=wasmMs
            stage.inline=[...inlineTimes.values()].sort((a,b)=>b.ms-a.ms)
            inlineTimes.clear()
            stage.hostMs=hostMs
            stage.host=[...hostTimes.values()].sort((a,b)=>b.ms-a.ms).slice(0,32)
            hostTimes.clear()
            if(costs){
                const rows=[...costs.values()]
                const sum=key=>rows.reduce((n,row)=>n+row[key],0)
                stage.dispatch={samples:w.take_cost_samples(),crossings:sum('crossings'),
                    lookupMs:sum('lookup'),bodyMs:sum('body'),
                    top:rows.sort((a,b)=>b.body-a.body).slice(0,100)}
                costs.clear()
            }
            stage.frameCallbackMs=callbackMs
            stage.pending=[...pendingTimes.values()]
            pendingTimes.clear()
        }
        if(transitions){
            // Keep numeric PCs only. Never snapshot RAM or guest arguments.
            const topEdges=[...transitions].sort((a,b)=>b[1]-a[1]).slice(0,40000)
            options.profile.stages.at(-1).edges=topEdges.map(([pair,n])=>[...pair.split(':').map(Number),n])
            transitions.clear()
        }
        histogram.clear()
    }
    function runSlice(){
        // Retain the same 10k scheduler boundary when sampling. Vary the
        // spacing to avoid locking onto the period of a hot loop.
        let remaining=10000
        while(remaining){
            if(sampled<=0)sampled=1024+Math.floor(Math.random()*2048)
            const n=Math.min(sampled,remaining),before=w.count()
            const status=w.run(n,threads.id)
            sampled-=w.count()-before
            if(sampled<=0){
                const pc=w.last()
                histogram.set(pc,(histogram.get(pc)||0)+1)
                framePCs?.push(pc)
                if(status===0&&r[8]!==0){
                    const pair=pc+':'+r[8]
                    transitions.set(pair,(transitions.get(pair)||0)+1)
                }
                if(pc===0x83a368||pc===0x83a38e||pc===0x83a620||pc===0x83a62b){
                    const edges=options.profile.fileTargets??={}
                    const key=hex(pc)+'->'+hex(r[8])
                    edges[key]=(edges[key]||0)+1
                }
            }
            if(status)return status
            remaining-=n
        }
        return 0
    }
    async function execute(name,resumed=false){
        const m=modules[name],sp=0xeffff00
        if(!resumed){
            put(sp,0xfdfff00);put(sp+4,m.base);put(sp+8,1);put(sp+12,0)
            w.enter(m.base+m.entry,sp)
        }
        let reason,wasmStack
        startupModule=m.base
        let checkpoint=1000000
        try{
            const limit=executionLimit(name,options)
            const networkTurn=networkTurns()
            let networkCheck=w.count()+50000
            const batch=!globalThis.BF2_TRACE&&!options.save&&!options.resume&&w.run_quantum
            while(w.count()<limit){
                if(frameThreads)runStart=w.count()
                const startRun=timed&&performance.now()
                const status=histogram&&!timed?runSlice():batch?
                    batch(10000,threads.id,Math.min(limit,threads.count>1?quantum:limit,options.lan||options.online?networkCheck:limit)):
                    w.run(10000,threads.id)
                if(timed){
                    const ms=performance.now()-startRun
                    wasmMs+=ms
                    if(frameThreads){
                        const row=frameThreads[threads.id]??={ms:0,steps:0,runs:0}
                        row.ms+=ms
                        row.steps+=w.count()-runStart
                        row.runs++
                    }
                }
                if(globalThis.BF2_TRACE && w.count()>=checkpoint){console.error(w.count(),hex(w.last()),recent().at(-1),[...fs.used].at(-1));checkpoint+=1000000}
                if(status===1){
                    // Last single-threaded boundary before the menu. Never
                    // restore a partially decoded stream or a running thread.
                    if(tape&&imports.get(r[8])?.[1]==='CreateThread'){
                        try{
                            if(threads.count===1&&!attaching.length&&!continuations.length&&
                               !options.codec?.busy()&&sound?.active&&!sound.stats.uploads&&
                               video.events.some(e=>e.op==='DeviceCreated')&&
                               video.events.some(e=>e.op==='MediaUnavailable'&&e.path.toLowerCase().endsWith('menu.bik'))){
                                saveRoot()
                            }
                        }finally{tape.stop();tape=null}
                    }
                    // Threaded responses are published individually. Keep
                    // the original full drain for non-threaded rendering.
                    if(r[8]===video.queryPC&&options.gpu?.inFlight){
                        const start=timed&&performance.now()
                        const pendingResult=options.gpu.waitQuery?
                            options.gpu.waitQuery(video.objects.get(get(r[4]+4))):options.gpu.drain()
                        if(pendingResult)await pendingResult
                        if(timed){
                            const elapsed=performance.now()-start
                            recordWait(pendingResult?'GetData':'GetDataReady',elapsed)
                            frameMs+=elapsed
                        }
                    }
                    if(timed){
                        const pc=r[8],startHost=performance.now()
                        host()
                        const ms=performance.now()-startHost
                        hostMs+=ms
                        let entry=hostTimes.get(pc)
                        if(!entry)hostTimes.set(pc,entry={name:binding(pc)?.key??hex(pc),calls:0,ms:0})
                        entry.calls++
                        entry.ms+=ms
                    }else host()
                    // Complete the import on this stack before any guest switch.
                    if(pendingProtection){
                        r[0]=await pendingProtection
                        pendingProtection=null
                    }
                    if(exitCode!==undefined){
                        if(saving){await saving;saving=null}
                        reason='exit';break
                    }
                    if(emptyReceives>=32||rebind.needsYield()){
                        emptyReceives=0
                        await new Promise(resolve=>setTimeout(resolve,1))
                    }
                    if(saving){await saving;saving=null}
                    const pending=options.gpu?.takePending?.()
                    if(pending){
                        emptyReceives=0
                        rebind.present()
                        const begin=histogram&&performance.now()
                        await pending
                        const resumedAt=timed&&performance.now()
                        if(timed)recordWait(options.gpu.pendingName,resumedAt-begin)
                        if(options.frame&&await options.frame(options.gpu.executor)){
                            reason='frame limit';break
                        }
                        if(histogram){
                            const now=performance.now()
                            frameMs+=now-begin
                            if(timed)callbackMs+=now-resumedAt
                        }
                    }
                    if(delay!==null&&threads.count>1){
                        threads.sleep(delay);delay=null
                    }
                    if(delay!==null){
                        const begin=histogram&&performance.now()
                        await new Promise(resolve=>setTimeout(resolve,delay))
                        if(histogram)waitMs+=performance.now()-begin
                        delay=null
                    }
                }
                else if(status===10){
                    if(threads.id===1){reason='returned';break}
                    finishThread(r[0])
                }
                else if(status)throw Error('guest fault '+status)
                if((options.lan||options.online)&&w.count()>=networkCheck){
                    networkCheck=w.count()+50000
                    const turn=networkTurn()
                    if(turn)await turn
                }
                if(threads.blocked||threads.count>1&&w.count()>=quantum&&!attaching.length&&!continuations.length){
                    if(attaching.length||continuations.length)throw Error('blocked guest callback')
                    const begin=histogram&&performance.now()
                    while(!threads.schedule()){
                        const since=histogram&&performance.now()
                        await new Promise(done=>setTimeout(done,1))
                        if(histogram)waitMs+=performance.now()-since
                    }
                    if(histogram){switchMs+=performance.now()-begin;switches++}
                    quantum=w.count()+50000
                }
            }
        }catch(e){
            reason=e.message
            if(e instanceof WebAssembly.RuntimeError){
                // Keep only Wasm function indices and offsets, never local launcher URLs.
                wasmStack=(String(e.stack).match(/wasm-function\[\d+\]:0x[\da-f]+/gi)??[]).slice(0,16)
            }
        }finally{startupModule=0}
        const rec={name,reason:reason||'budget',steps:w.count()+restoredSteps,last:hex(w.last()),regs:Array.from(r,hex),tail:recent()}
        if(wasmStack){
            rec.wasmStack=wasmStack
            const pc=w.last()>>>0
            const owner=Object.entries(modules).find(([,m])=>pc>=m.base&&pc<m.base+m.size)
            if(owner)rec.lastBlock=owner[0]+'+'+hex(pc-owner[1].base)
        }
        if(reason==='exit')rec.exitCode=exitCode
        if(reason==='guest fault 6'){
            const target=r[8]>>>0
            const owner=Object.entries(modules).find(([,m])=>target>=m.base&&target<m.base+m.size)
            rec.missingBlock=owner?owner[0]+'+'+hex(target-owner[1].base)+' ('+hex(target)+')':
                target===0?'null':'outside translated modules'
        }
        if(reason==='guest fault 6'||(options.entryDiagnostics&&!['returned','exit','frame limit'].includes(rec.reason))){
            rec.seed=initialSeed
            // Keep only bounded candidate return addresses, never raw guest data.
            rec.callers=[]
            for(let i=0;i<64&&rec.callers.length<16&&r[4]+4*i+4<=guest.length;i++){
                const addr=get(r[4]+4*i)
                if(Object.values(modules).some(m=>addr>=m.base&&addr<m.base+m.size))
                    rec.callers.push([i,hex(addr)])
            }
        }
        if(reason==='returned'&&r[0])attached.add(name.toLowerCase())
        for(const [item,bytes] of sources){
            const hash=await crypto.subtle.digest('SHA-256',bytes)
            item.sha256=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
        }
        if(sound)rec.audio={...sound.stats}
        rec.input=structuredClone(input.stats)
        rec.wasmBytes=w.memory.buffer.byteLength
        rec.moduleEvents=moduleEvents.slice()
        rec.thread=threads.id;rec.threadCount=threads.count
        rec.profileAccess=[...fs.profileAccess]
        rec.profiles=[...fs.used].filter(k=>k.includes('/battlefield 2/profiles/'))
        rec.omanFiles=[...fs.used].filter(k=>k.startsWith('d:/bf2/mods/bf2/levels/gulf_of_oman/'))
        rec.effects=effects.slice()
        rec.constantWrites={...video.constantWrites}
        rec.stateSkips={...video.stateSkips}
        rec.graphics=video.events.slice();rec.heapBytes=pool.used();rec.files=[...fs.used].slice(-12);rec.attached=[...attached]
        if(histogram){
            options.profile.samples=[...histogram.values()].reduce((a,b)=>a+b,0)
            options.profile.top=[...histogram].sort((a,b)=>b[1]-a[1]).slice(0,128).map(([pc,n])=>[hex(pc),n])
        }
        for(const [key,counter] of fastCounters){
            if(counter[0])calls[key]=(calls[key]||0)+counter[0]
            counter[0]=0
        }
        records.push(rec)
        return reason==='returned'&&r[0]!==0
    }
    function receive(e){
        const win=handles.get(focus)
        if(win&&Number.isFinite(e.x)&&Number.isFinite(e.y)){
            win.xpos=e.x;win.ypos=e.y
        }
        if(!rebind.consumes(e)){
            events.receive(focus,e)
            if(e.type==='keydown'||e.type==='keyup')terminal.key(e,keyScan(e.code))
        }
        input.receive(e)
    }
    function dispatchStats(start){
        if(!w.dispatch_reuses||!w.dispatch_misses)return
        return {reuses:w.dispatch_reuses()-(start?.reuses??0),misses:w.dispatch_misses()-(start?.misses??0)}
    }
    return {receive,resume,execute,records,calls,attachGuestDebugger:guestDebugger.attach,measure,profileFrame,frameCap,clockReads,dispatchStats,
        initialSeed,
        mapDetached:()=>moduleEvents.some(([op,dll])=>op==="detach"&&dll==="aidll.dll"),
        // Extra menu ShowCursor(TRUE) calls can leave a positive count on
        // deployment. BF2 also signals relative mode by hiding and clearing it.
        wantsPointerLock:()=>!cursor&&(cursorHideRequested||cursorCount<0),
        caseStats:()=>w.folded_bytes&&w.hashed_bytes?{folded:w.folded_bytes(),hashed:w.hashed_bytes(),nodes:w.compared_nodes?.()??0}:null,
        batchedCharacters:()=>w.batched_characters?.()??0,steps:()=>w.count(),heapBytes:()=>pool.used(),imports:imports.size,elapsed:()=>Math.round(performance.now()-start)}
}

// BF2 base game manual repair format, not a Windows DPAPI blob.
// https://forums.ea.com/discussions/battlefield-franchise-discussion-en/battlefield-2-invalid-cd-key/6002912
export function bf2Registration(serial){
    if(!(serial instanceof Uint8Array)||serial.length!==20||
        !serial.every(b=>b>=48&&b<=57||b>=65&&b<=90))throw Error('Invalid BF2 serial format')
    const record=new TextEncoder().encode('x9392XXXX-XXXX-XXXX-XXXX-XXXX')
    for(let i=0;i<5;i++)record.set(serial.subarray(i*4,i*4+4),5+i*5)
    serial.fill(0)
    return record
}

// Read-only HKLM view for the original client. No access to host registry.
export function installationRegistry(bytes,{handles,next,str,put,get,guest,onRead}){
    const root='software\\electronic arts\\ea games\\battlefield 2'
    const leaf=root+'\\ergc'
    return {
        open(parent,path,out){
            const base=parent===0x80000002?'':handles.get(parent)?.installationPath
            if(base===undefined)return 2
            const name=(base&&path?base+'\\':base)+(path?str(path).toLowerCase():'')
            if(name!==root&&name!==leaf)return 2
            if(!out)return 87
            if(!coreGuestRange(guest,out,4))return 998
            const id=next()
            handles.set(id,{installationPath:name})
            put(out,id)
            return 0
        },
        query(id,name,type,data,size){
            const path=handles.get(id)?.installationPath
            if(!path)return 6
            if(path!==leaf||name&&str(name))return 2
            const result=coreRegString(bytes,type,data,size,{get,put,guest})
            if(result)return result
            if(data){
                onRead?.()
                onRead=undefined
            }
            return 0
        },
        close(id){
            if(!handles.get(id)?.installationPath)return 6
            handles.delete(id)
            return 0
        }
    }
}

export {sessionProtection}
