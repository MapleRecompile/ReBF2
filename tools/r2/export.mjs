// Only copy versioned runtime files and the three tested web modules.
import {dirname} from 'node:path'
import {constants as fsConstants,cpSync,copyFileSync,mkdirSync,readdirSync,readFileSync,statSync,writeFileSync} from 'node:fs'
import {brotliCompressSync,constants} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readIndex,assetPath} from './pack.mjs'
import {scripts} from '../../web/gpu.mjs'
const packRoot=process.env.BF2_PACK_ROOT||'build/r2'
const root=process.argv[2]||packRoot+'/site'
const client=root+'/client'
mkdirSync(client+'/gpu',{recursive:true})
for(const name of ['index.html','loader.mjs','isolate.js','launch.css'])copyFileSync('tools/r2/'+name,root+'/'+name)
copyFileSync(process.env.BF2_COVER||'../retro-gaming-site/images/bf2.png',root+'/bf2.png')
for(const name of readdirSync('web').filter(n=>n.endsWith('.mjs')))copyFileSync('web/'+name,client+'/'+name)
for(const name of scripts)copyFileSync('web/gpu/'+name+'.js',client+'/gpu/'+name+'.js')
for(const name of ['menu_input','play_failure'])copyFileSync('tools/'+name+'.mjs',client+'/'+name+'.mjs')
cpSync('licenses',root+'/licenses',{recursive:true})
copyFileSync('LICENSE',root+'/licenses/AGPL-3.0-only.txt')
for(const name of ['bf2fx','vertex','codec']){
    const path=name+'.wasm'
    copyFileSync('build/web/'+path,client+'/'+path)
    if(name!=='vertex'){
        const options=name==='codec'?{}:{params:{[constants.BROTLI_PARAM_QUALITY]:5}}
        writeFileSync(client+'/'+path+'.br',brotliCompressSync(readFileSync(client+'/'+path),options))
    }
}
const decoder=process.env.ZSTD_CLIENT||'../retro-gaming-site/remaple/client'
for(const name of ['zstd.mjs','zstd.wasm','ZSTD-LICENSE'])copyFileSync(decoder+'/'+name,client+'/'+name)
for(const name of ['io','index','packed','scheduler','page_cache'])copyFileSync('tools/r2/'+name+'.mjs',client+'/'+name+'.mjs')
const {meta,index}=readIndex(packRoot)
for(const {url,size,hash} of [meta,...index.objects]){
    const source=assetPath(packRoot,url),dest=assetPath(root,url)
    if(statSync(source).size!==size||createHash('sha256').update(readFileSync(source)).digest('hex')!==hash)
        throw Error('invalid asset '+url)
    mkdirSync(dirname(dest),{recursive:true})
    copyFileSync(source,dest,fsConstants.COPYFILE_FICLONE)
}
copyFileSync(packRoot+'/pack-v2.json',client+'/pack-v2.json')

// Preserve M5's immutable R2 prefix for the original four binaries.
const wasm=createHash('sha256')
for(const name of ['bf2fx','codec','vertex','zstd'])wasm.update(readFileSync(client+'/'+name+'.wasm'))
const digest=wasm.digest('hex')
const wasmVersion=digest==='2f96a30d04ba3ec96999a778b70155a597eef794cf483b46ae94d0f2a802dbd1'?
    '571d4ddb5090505a':digest.slice(0,16)
const build=createHash('sha256').update(readFileSync(root+'/loader.mjs'))
for(const file of readdirSync(client,{recursive:true}).sort()){
    if(file==='build.mjs'||!file.match(/\.(mjs|js|wasm|json)$/))continue
    build.update(file).update(createHash('sha256').update(readFileSync(client+'/'+file)).digest())
}
const engineSize=statSync(client+'/bf2fx.wasm').size
writeFileSync(client+'/build.mjs',"export const buildId='"+build.digest('hex')+"'\nexport const engineSize="+engineSize+"\n"+
    "export const wasmVersion='"+wasmVersion+"'\n"+
    "export const moduleURL=path=>new URL(path,import.meta.url).href\n")
