import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const cache=join(tmpdir(),'sculta-loom');
await mkdir(cache,{recursive:true});
async function kernel(file,hash){
 const path=join(cache,file);
 let bytes;
 try{bytes=await readFile(path)}catch(error){
  if(error.code!=='ENOENT')throw error;
  const result=await fetch('https://sculta.org/assets/'+file);
  if(!result.ok)throw Error(result.statusText);
  bytes=Buffer.from(await result.arrayBuffer());
 }
 if(createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('Review the changed Sculta release before using '+file);
 await writeFile(path,bytes);
 return bytes;
}
await kernel('sculta-edge.mjs','4c73b5e9549e013d5504ea6e3fe70de6c7cf0b5a159bd4196a613e59f2d7ee1f');
const wasm=await kernel('sculta.wasm','ecc2059dc9b40a2a5a0be4de0147a12227dbd45405714ecfccac6bb23f4513d3');
const {exportMesh}=await import(pathToFileURL(join(cache,'sculta-edge.mjs')));
for(const file of await readdir('art/sculta')){
 if(!file.endsWith('.pipe'))continue;
 const name=file.slice(0,-5);
 const path='art/sculta/'+name;
 const code=await readFile(path+'.pipe','utf8');
 const bytes=Buffer.from(await exportMesh(code,'glb',{wasm,scene:true}));
 const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
 if(!gltf.nodes?.length || !gltf.meshes?.length)throw Error('Empty Sculta model '+name);
 console.log(name,gltf.asset.generator,gltf.nodes.length,'parts',bytes.length,'bytes');
 await writeFile(path+'.glb',bytes);
}


// Compile the movable Sculta assemblies to the city's instance format.
// Reuse one bevel topology across sizes instead of uploading a mesh per part.
const kits={},fronts={};
let corners;
for(const file of await readdir('art/sculta')){
 if(!file.endsWith('.glb'))continue;
 const name=file.slice(0,-4),bytes=await readFile('art/sculta/'+file);
 const end=20+bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,end));
 const parts={};
 for(const node of doc.nodes){
  if(name==='bakery'&&!/^(shelf|loaf)/.test(node.name))continue;
  const p=doc.meshes[node.mesh].primitives[0];
  const a=doc.accessors[p.attributes.POSITION];
  const mid=a.min.map((v,i)=>(v+a.max[i])/2);
  const size=a.min.map((v,i)=>a.max[i]-v);
  const rgb=doc.materials[p.material].pbrMetallicRoughness.baseColorFactor.slice(0,3)
    .map(v=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055);
  if(node.matrix||node.rotation)throw Error('Check rotation of '+node.name);
  const center=mid.map((x,i)=>x*(node.scale?.[i]??1)+(node.translation?.[i]??0));
  const dims=size.map((x,i)=>x*Math.abs(node.scale?.[i]??1));
  parts[node.name]=[...center,...dims,...rgb].map(v=>+v.toFixed(5));
  if(name==='dog'&&node.name==='body'){
   function view(i,T,n){
    const v=doc.accessors[i],b=doc.bufferViews[v.bufferView];
    return new T(bytes.buffer,bytes.byteOffset+end+8+(v.byteOffset||0)+(b.byteOffset||0),v.count*n);
   }
   const xyz=view(p.attributes.POSITION,Float32Array,3);
   corners=Array.from(view(p.indices,Uint16Array,1),i=>mid.reduce((code,m,j)=>{
    const d=(xyz[3*i+j]-m)/size[j];
    return code+((d>0?2:0)+(Math.abs(d)<.49?1:0))*(1<<(2*j));
   },0));
   if(corners.length!==132)throw Error('Check Sculta bevel topology');
  }
 }
 if(name.startsWith('front-'))fronts[name.slice(6)]=parts;
 else kits[name]=parts;
}
await writeFile('sculta-kits.js','// Generated from art/sculta by build-sculta.mjs\nexport const kits='+JSON.stringify(kits)+';\nexport const fronts='+JSON.stringify(fronts)+';\nexport const bevel='+JSON.stringify(corners)+';\n');
