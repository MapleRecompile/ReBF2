#include "x86.h"
#ifdef BF2_STATIC_RUNTIME
#include "adjacent_float.h"
#endif

using Block = void(*)(X86*);
Block bf2_lookup(unsigned);
Block stl_lookup(unsigned);
#if BF2_D3DX_ENABLED
Block d3dx_lookup(unsigned);
Block d3dx_extra_lookup(unsigned);
#endif
#if BF2_FX24
Block d3dx24_lookup(unsigned);
Block d3dx24_extra_lookup(unsigned);
#endif
Block extra_lookup(unsigned);
static X86 cpu;
#if RECOMP_STATIC_GUEST_ARENA
#define arena recomp_guest_arena
#endif
alignas(16) uint8_t arena[GUEST_SIZE + (BF2_FX24 ? 0x30000000u : BF2_D3DX_ENABLED ? 0x10000000u : 0u)];
uint8_t *g_mem = arena;
uint32_t g_watch_base;
#ifndef BF2_STATIC_RUNTIME
uint32_t g_watch_len, g_dirty_count, recomp_frame_watch;
const int recomp_resumable_stacks = 1;
#endif
RecompDirty g_dirty[RECOMP_DIRTY_SLOTS];
#ifndef BF2_DIRECT_CALLS
static unsigned pending;
static bool called;
#endif
#ifdef BF2_CHAIN
// Scheduler scalars never have guest addresses. Use actual Wasm globals
// so guest stores cannot alias the budget or the diagnostic PC.
#if defined(__wasm__) && defined(__clang__)
unsigned __attribute__((address_space(1))) bf2_left, fault, last_pc;
#else
unsigned bf2_left, fault, last_pc;
#endif
uint64_t steps;
// During a slice, only the remaining budget changes on each branch.
// Reconcile on every exit, including faults, shims and guest returns.
static unsigned sliceBudget;
struct Slice {
    explicit Slice(unsigned n){sliceBudget=bf2_left=n;}
    ~Slice(){steps+=sliceBudget-bf2_left;sliceBudget=bf2_left=0;}
};
#ifdef BF2_DEFER_FLAGS
// Keep the packed representation across inline imports and fast batches.
// Every public return (including faults) exposes the original CPU layout.
struct FlagScope {
    FlagScope(){cpu.beginFlags();}
    ~FlagScope(){cpu.endFlags();}
};
#endif
static inline uint64_t executed(){return steps+(sliceBudget-bf2_left);}
#else
static unsigned fault, last_pc;
static uint64_t steps;
static inline uint64_t executed(){return steps;}
#endif

// Multiplication by an odd constant permutes the 32-bit PC space.
// The upper half selects the slot. The lower half is a complete tag.
// A Wasm function pointer is a table index. Skip caching indices too
// large to store rather than truncating them into another valid target.
struct CachedBlock {
    unsigned packed;
    Block find(unsigned hash) const {
        if ((packed>>16)!=(hash&65535u)) return nullptr;
        return reinterpret_cast<Block>(uintptr_t(packed&65535u));
    }
    void remember(unsigned hash,Block fn,CachedBlock &other) {
        uintptr_t index=reinterpret_cast<uintptr_t>(fn);
        if(index && index<=65535u){
            other.packed=packed;
            packed=(hash<<16)|unsigned(index);
        }
    }
};
// Separate arrays keep the primary working set and hit path unchanged.
// Each alternate has the same bucket, so the same complete tag applies.
static CachedBlock cache[65536],alternate[65536];
static uint64_t alternateHits,slowLookups;
extern "C" __attribute__((export_name("dispatch_reuses"))) double dispatch_reuses(){return alternateHits;}
extern "C" __attribute__((export_name("dispatch_misses"))) double dispatch_misses(){return slowLookups;}
#ifdef BF2_HOT
Block hot_lookup(unsigned);
#endif
static __attribute__((noinline)) Block lookup_miss(unsigned pc,unsigned hash) {
    CachedBlock &e=cache[hash>>16];
    CachedBlock &other=alternate[hash>>16];
    if(Block hit=other.find(hash)){
        unsigned saved=other.packed;
        other.packed=e.packed;
        e.packed=saved;
        ++alternateHits;
        return hit;
    }
    ++slowLookups;
#ifdef BF2_HOT
    if(Block hot=hot_lookup(pc)){
        e.remember(hash,hot,other);
        return hot;
    }
#endif
    Block fn;
#if BF2_FX24
    if(pc>=0x08800000 && pc<0x08a38000){
        fn=d3dx24_lookup(pc);
        if(!fn)fn=d3dx24_extra_lookup(pc);
    } else
#endif
#if BF2_D3DX_ENABLED
    if(pc>=0x08400000 && pc<0x08653000) {
        fn=d3dx_lookup(pc);
        if(!fn)fn=d3dx_extra_lookup(pc);
    } else
#endif
    {
        fn=(pc>=0xc00000 && pc<0xd00000)?stl_lookup(pc):bf2_lookup(pc);
        if(!fn)fn=extra_lookup(pc);
    }
    e.remember(hash,fn,other);
    return fn;
}
#ifdef BF2_DIRECT_CALLS
// All CALL tails have been verified and lowered to EIP assignments.
// Only a standalone unknown transfer is still a fault.
void recomp_unknown_call(X86*,unsigned){fault=2;}
#else
// Each shard ends at CALL. Defer the callee to the outer loop and ignore
// the synthetic continuation jump. RET already pops the guest return PC.
void recomp_call(X86*, unsigned t) { called=true; pending=t; }
void recomp_shim_call(X86*c,unsigned t){recomp_call(c,t);}
#ifndef BF2_STATIC_RUNTIME
void recomp_jump(X86*c,unsigned t){if(!called)c->eip=t;}
#endif
void recomp_unknown_call(X86*,unsigned){if(!called)fault=2;}
#endif
#ifndef BF2_STATIC_RUNTIME
void recomp_callback_return(X86*){}
#endif
int recomp_is_call_return(unsigned){__builtin_trap();}
int recomp_module_is_call_return(unsigned){__builtin_trap();}
int recomp_index_of(unsigned){__builtin_trap();}
int recomp_module_lookup(unsigned){__builtin_trap();}
void recomp_int(X86*,unsigned v){fault=0x100+v;}
void recomp_div_error(X86*,unsigned){fault=3;}
extern "C" double ticks();
void recomp_rdtsc(X86*c){
    uint64_t t=(uint64_t)ticks();
    c->r[R_EAX]=(uint32_t)t;
    c->r[R_EDX]=(uint32_t)(t>>32);
}
// Single logical x86 processor. CPUID also serializes the renderer clock
// calibration loop. Do not report AVX or host-specific features.
void recomp_cpuid(X86*c){
    unsigned leaf=c->r[R_EAX];
    c->r[R_EAX]=c->r[R_EBX]=c->r[R_ECX]=c->r[R_EDX]=0;
    switch(leaf){
    case 0:
        c->r[R_EAX]=1; c->r[R_EBX]=0x756e6547;
        c->r[R_EDX]=0x49656e69; c->r[R_ECX]=0x6c65746e; break;
    case 1:
        c->r[R_EAX]=0x6d8; c->r[R_EBX]=0x10800;
        c->r[R_EDX]=0x07808111; break; // x87, TSC, CX8, CMOV, MMX, FXSR, SSE, SSE2
    case 0x80000000: c->r[R_EAX]=leaf; break;
    }
}
// JS owns the session budget (unlimited for interactive play). A translated
// loop can run without returning to the dispatcher, so guard only the current
// slice. Each poll accounts for 4096 backedges across the current thread.
static unsigned slicePolls;
void recomp_backedge_poll(){
    ++steps;
    if(++slicePolls > (1u << 20))__builtin_trap(); // over 2^32 backedges in one slice
}
// REP has no intermediate scheduler boundary. Use bulk memory only when
// every element lies in the arena and the copy observes the same source
// bytes as the directional x86 loop. Otherwise let x86.h run that loop.
int recomp_rep_bulk(X86* c,unsigned width,int stos){
#ifdef BF2_CHAIN
    const unsigned count=c->r[R_ECX];
    if(!count || (width!=1 && width!=2 && width!=4) || count>sizeof(arena)/width)return 0;
    const unsigned bytes=count*width;
    const bool reverse=c->eflags_df!=0;
    const unsigned offset=reverse?bytes-width:0;
    const unsigned dst=c->r[R_EDI]-offset;
    if(dst<4096 || dst>sizeof(arena)-bytes)return 0;
    const unsigned delta=reverse?0u-bytes:bytes;
    if(stos){
        const unsigned value=c->r[R_EAX];
        const unsigned pattern=(value&255u)*0x01010101u;
        if(width==4 ? value!=pattern : width==2 && uint16_t(value)!=uint16_t(pattern))return 0;
        memset(arena+dst,value&255u,bytes);
    }else{
        const unsigned src=c->r[R_ESI]-offset;
        if(src<4096 || src>sizeof(arena)-bytes)return 0;
        // In the other direction overlapping copies propagate new data.
        if(reverse ? src>dst && src-dst<bytes : dst>src && dst-src<bytes)return 0;
        memmove(arena+dst,arena+src,bytes);
        c->r[R_ESI]+=delta;
    }
    c->r[R_EDI]+=delta;
    c->r[R_ECX]=0;
    return 1;
#else
    return 0;
#endif
}
void recomp_watch_hit(unsigned,unsigned,uint64_t){__builtin_trap();}

#ifdef BF2_FAST_IMPORTS
// Only immutable import slots are bound. Unsupported arguments,
// contended locks and diagnostics return to the normal host shim.
extern "C" __attribute__((export_name("fast_clock"))) unsigned fast_clock(){return 1;}
// These calls share the Worker allocator and VFS. Keep their ownership
// there while bypassing dynamic symbol lookup and generic COM dispatch.
extern "C" unsigned crt_service(unsigned,unsigned,unsigned,unsigned,unsigned);
extern "C" __attribute__((export_name("fast_crt"))) unsigned fast_crt(){return 1;}
extern "C" __attribute__((export_name("fast_stream_math"))) unsigned fast_stream_math(){return 1;}
extern "C" __attribute__((export_name("fast_graphics"))) unsigned fast_graphics(){return 1;}
static constexpr unsigned slots=4096;
static uint8_t intrinsic[slots];
static uint32_t hits[slots];
extern "C" unsigned bind_fast(unsigned slot,unsigned kind){
    if(slot>=slots)return 0;
    intrinsic[slot]=kind;
    return (unsigned)&hits[slot];
}
static inline bool valid(unsigned a,unsigned n){
    return a<=sizeof(arena) && n<=sizeof(arena)-a;
}
// Use the actual guest CRT table and per-thread errno address. The
// scheduler swaps the TEB bytes at the same virtual address on a switch.
static unsigned ctypeTable,errnoAddress;
extern "C" __attribute__((export_name("bind_crt_data"))) unsigned bind_crt_data(unsigned table,unsigned err){
    if(!table||!err||!valid(table,256)||!valid(err,4))return 0;
    ctypeTable=table;errnoAddress=err;
    return 1;
}
// A set high bit signals a zero lane. Locate matches bytewise in that
// word because borrows can also mark later lanes. Never cross the arena.
static inline bool has_zero(uint64_t v){
    return (v-0x0101010101010101ull)&~v&0x8080808080808080ull;
}
static inline unsigned scan_byte(unsigned a,unsigned length,uint8_t needle){
    unsigned i=0;
    const uint64_t pattern=uint64_t(needle)*0x0101010101010101ull;
    while(length-i>=8&&!has_zero(rd64(a+i)^pattern))i+=8;
    while(i<length&&arena[a+i]!=needle)++i;
    return i;
}
static bool fast_import(unsigned pc,unsigned thread){
    const unsigned index=(pc-GUEST_SHIM_BASE)/16;
    if(index>=slots || (pc&15) || !intrinsic[index])return false;
    const unsigned sp=cpu.r[R_ESP];
    if(!valid(sp,16))return false;
    const unsigned ret=rd32(sp),a=rd32(sp+4),b=rd32(sp+8),c=rd32(sp+12);
    const unsigned kind=intrinsic[index];
    unsigned value=0,pop=4;
    switch(kind){
    case 1:value=a>='A'&&a<='Z'?a+32:a;break;
    case 2:value=a>='a'&&a<='z'?a-32:a;break;
    case 3:fpush(&cpu,__builtin_floor(rdf64(sp+4)));break;
    case 4:
        if(!valid(a,c))return false;
        memset(arena+a,b,c);value=a;break;
    case 5:
        if(!valid(a,c)||!valid(b,c))return false;
        memmove(arena+a,arena+b,c);value=a;break;
    case 6:{
        if(!valid(a,c)||!valid(b,c))return false;
        unsigned i=0;
        while(c-i>=8&&rd64(a+i)==rd64(b+i))i+=8;
        for(;i<c&&!value;i++)value=arena[a+i]-arena[b+i];
        break;
    }
    case 7:case 8:case 9:case 10:{
        const unsigned n=kind>=9?c:UINT32_MAX;
        if(a>=sizeof(arena)||b>=sizeof(arena))return false;
        const unsigned avail=sizeof(arena)-(a>b?a:b);
        const unsigned limit=n<avail?n:avail;
        unsigned i=0;
        while(limit-i>=8){
            const uint64_t word=rd64(a+i);
            if(word!=rd64(b+i)||has_zero(word))break;
            i+=8;
        }
        for(;i<n;i++){
            if(i>=avail)return false;
            unsigned x=arena[a+i],y=arena[b+i];
            if(kind==8||kind==10){
                if(x>='A'&&x<='Z')x+=32;
                if(y>='A'&&y<='Z')y+=32;
            }
            if(x!=y){value=x<y?-1:1;break;}
            if(!x)break;
        }
        break;
    }
    case 11:
        if(a>=sizeof(arena))return false;
        value=scan_byte(a,sizeof(arena)-a,0);
        if(value==sizeof(arena)-a)return false;
        break;
    case 12:value=thread;break;
    case 15:case 16:{
        if(!valid(a,8))return false;
        // ticks() is the existing 2 GHz RDTSC source. QPC uses 1 MHz.
        uint64_t us=kind==15?(uint64_t)(ticks()/2000.0):1000000u;
        wr32(a,(unsigned)us);wr32(a+4,(unsigned)(us>>32));
        value=1;pop=8;break;
    }
    case 17:case 18:case 19:
        if(kind==19&&!valid(sp,20))return false;
        value=crt_service(kind,a,b,c,kind==19?rd32(sp+16):0);
        break;
    case 20:{
        if(!valid(a,c))return false;
        const unsigned i=scan_byte(a,c,(uint8_t)b);
        if(i<c)value=a+i;
        break;
    }
    case 21:case 22:case 23:case 24:case 25:{
        if(!ctypeTable)return false;
        constexpr unsigned masks[]={3,7,1,2,128};
        if(a<128)value=rd16(ctypeTable+2*a)&masks[kind-21];
        break;
    }
    case 26:value=a>=48&&a<=57;break;
    case 27:value=a==32||(a>=9&&a<=13);break;
    case 28:if(!errnoAddress)return false;value=errnoAddress;break;
    case 29:break; // __uncaught_exception
    case 30:fpush(&cpu,__builtin_ceil(rdf64(sp+4)));break;
    case 31:value=(b&0x7ff00000u)!=0x7ff00000u;break;
    case 32:
        if(!valid(a,24))return false;
        memset(arena+a,0,24);
        wr32(a+4,0xffffffffu);
        pop=8;break;
    case 33:pop=8;break;
    // The _CI intrinsics take their arguments from ST, not ESP.
    // Use the same host Math imports and stack operations as boot.mjs.
    case 34:case 35:case 36:case 37:{
        double x=ST(&cpu,0);
        fdrop(&cpu);
        if(kind==36){
            double base=ST(&cpu,0);
            fdrop(&cpu);
            fpush(&cpu,__builtin_pow(base,x));
        }else fpush(&cpu,kind==34?__builtin_acos(x):kind==35?__builtin_asin(x):__builtin_sinh(x));
        break;
    }
    case 38:value=crt_service(kind,a,0,0,0);break;
    // Synchronous render-queue methods use stdcall, including the receiver.
    // Keep the original service import so older module fixtures still link.
    case 41:case 42:case 43:case 44:case 45:case 46:case 47:
        pop=4u*(kind-39u);
        if(!valid(sp,pop))return false;
        value=crt_service(kind,pc,sp,0,0);
        break;
    case 13:case 14:{
        if(!valid(a,16))return false;
        const unsigned depth=rd32(a+8);
        if((depth&&rd32(a+12)!=thread)||(!depth&&kind==14))return false;
        const unsigned delta=kind==13?1:-1;
        wr32(a+4,rd32(a+4)+delta);wr32(a+8,depth+delta);
        wr32(a+12,depth+delta?thread:0);
        value=kind==13;pop=8;break;
    }
    default:return false;
    }
    ++hits[index];
    cpu.r[R_EAX]=value;cpu.r[R_ESP]=sp+pop;cpu.eip=ret;
    return true;
}
#endif

extern "C" {
unsigned fx24(){
#if BF2_FX24
    return 1;
#else
    return 0;
#endif
}
unsigned capacity(){return sizeof(arena);}
unsigned guest(){return (unsigned)arena;}
unsigned regs(){return (unsigned)&cpu;}
unsigned cpu_bytes(){return sizeof(cpu);}
unsigned control_addr(){return (unsigned)&cpu.fpu_cw;}
unsigned last(){return last_pc;}
double count(){return executed();}
void enter(unsigned pc,unsigned sp) {
    cpu={}; fault=steps=last_pc=0;
#ifdef BF2_CHAIN
    sliceBudget=bf2_left=0;
#endif
    cpu.eip=pc; cpu.r[R_ESP]=sp; cpu.fs_base=GUEST_TEB_BASE;
    cpu.fpu_cw=0x37f; cpu.fpu_tag=0xffff; cpu.eflags_misc=0x202;
}
#if defined(BF2_COST_PROFILE) && defined(BF2_CHAIN)
// Sample a varying dispatch interval without shortening any guest slice.
// Report clock crossings only. The JS profiler keeps aggregate data per PC.
void dispatch_cost(unsigned,unsigned,double,double);
static unsigned delayCost=1,costSeed=0x99f44311u,costSamples;
__attribute__((export_name("take_cost_samples"))) unsigned take_cost_samples(){
    unsigned n=costSamples;
    costSamples=0;
    return n;
}
#endif

#ifdef BF2_SAMPLE_DISPATCH
// Sample complete group invocations, including those whose elapsed time
// is below clock resolution. Do not split guest slices or change batching.
void dispatch_edge(unsigned entry,unsigned last,unsigned next,unsigned count);
static unsigned edgeDelay=1,edgeSeed=0x58a3b71du;
#endif

// 0 slice completed, 1 import, 10 returned, other values are explicit errors
static unsigned run_slice(unsigned budget,unsigned thread) {
    slicePolls=0;
#ifdef BF2_CHAIN
    Slice slice(budget);
    while(bf2_left && !fault) {
#else
    while(budget-- && !fault) {
#endif
        unsigned pc=cpu.eip;
#if defined(BF2_COST_PROFILE) && defined(BF2_CHAIN)
        // Keep control transfers out of the sampling schedule.
        const bool sample=pc!=GUEST_RETURN_SENTINEL &&
            (pc<GUEST_SHIM_BASE || pc>=GUEST_SHIM_END) && !--delayCost;
        const double begin=sample?ticks():0;
#endif
        // A hit proves the full PC was resolved earlier. Only translated
        // blocks can populate either way, never imports or return sentinels.
        const unsigned hash=pc*2654435761u;
        Block fn=cache[hash>>16].find(hash);
        if(!fn){
            if(pc==GUEST_RETURN_SENTINEL)return 10;
            if(pc>=GUEST_SHIM_BASE && pc<GUEST_SHIM_END){
#ifdef BF2_FAST_IMPORTS
                // End this slice even for an inline import. The scheduler still
                // checks exactly the same thread and quantum boundaries.
                if(thread && fast_import(pc,thread))return 0;
#endif
                return 1;
            }
            fn=lookup_miss(pc,hash);
            if(!fn)return 6;
        }
#ifdef BF2_CHAIN
        --bf2_left;
#else
        ++steps;
#endif
#ifndef BF2_DIRECT_CALLS
        called=false;
#endif
        last_pc=pc;
#if defined(BF2_COST_PROFILE) && defined(BF2_CHAIN)
        const double resolved=sample?ticks():0;
        const unsigned left=bf2_left;
#endif
#ifdef BF2_SAMPLE_DISPATCH
        const unsigned edgeLeft=bf2_left;
#endif
        fn(&cpu);
#ifdef BF2_SAMPLE_DISPATCH
        if(!--edgeDelay){
            edgeSeed=edgeSeed*1664525u+1013904223u;
            edgeDelay=512+(edgeSeed>>22);
            dispatch_edge(pc,last_pc,cpu.eip,edgeLeft-bf2_left+1);
        }
#endif
#if defined(BF2_COST_PROFILE) && defined(BF2_CHAIN)
        if(sample){
            const double end=ticks();
            costSeed=costSeed*1664525u+1013904223u;
            delayCost=32+(costSeed>>26);
            ++costSamples;
            if(end>begin)dispatch_cost(pc,left-bf2_left+1,resolved-begin,end-resolved);
        }
#endif
#ifndef BF2_DIRECT_CALLS
        if(called)cpu.eip=pending;
#endif
        if(cpu.r[R_ESP]<GUEST_STACK_TOP-GUEST_STACK_SIZE || cpu.r[R_ESP]>GUEST_STACK_TOP)return 7;
    }
    return fault;
}

unsigned run(unsigned budget,unsigned thread) {
#ifdef BF2_DEFER_FLAGS
    FlagScope flags;
#endif
    return run_slice(budget,thread);
}

#ifdef BF2_FAST_IMPORTS
#if defined(BF2_TOKEN_BATCH) && !defined(BF2_COST_PROFILE)
#include "token_batch.h"
#include "case_batch.h"
#include "tree_batch.h"
#endif
// Only status 0 can restart here. A real host call, a fault or a task
// return must reach the scheduler immediately. Keep run() unchanged for
// diagnostics, with exactly the same budget reset after each inline import.
__attribute__((export_name("run_quantum")))
unsigned run_quantum(unsigned budget,unsigned thread,double stop) {
#ifdef BF2_DEFER_FLAGS
    FlagScope flags;
#endif
    for(unsigned i=0;i<256;i++){
        unsigned status=run_slice(budget,thread);
        if(status || !(steps<stop))return status;
#if defined(BF2_TOKEN_BATCH) && !defined(BF2_COST_PROFILE)
        if(thread && budget>36 && i<255 && last_pc==0xc2d6fe && cpu.eip==0xc03431){
            i+=token_batch(255-i,stop);
            if(!(steps<stop))return 0;
        }else if(thread && i<255 &&
                ((budget>22 && ((last_pc==0x4313e3 && cpu.eip==0x4313ee) ||
                                (last_pc==0x3074e13 && cpu.eip==0x3074e1e))) ||
                 (budget>2 && last_pc==0x6008d41 && cpu.eip==0x6008d50))){
            i+=case_batch(255-i,stop);
            if(!(steps<stop))return 0;
        }else if(thread && budget>8 && i<255 &&
                 ((last_pc==0x4ece10 && cpu.eip==0x4ece18) ||
                  (last_pc==0x7fbc70 && cpu.eip==0x7fbc78))){
            i+=tree_batch(255-i,stop);
            if(!(steps<stop))return 0;
        }
#endif
    }
    return 0;
}
#endif
}
extern "C" double pop_float(){double v=ST(&cpu,0);fdrop(&cpu);return v;}
extern "C" void push_float(double v){fpush(&cpu,v);}
