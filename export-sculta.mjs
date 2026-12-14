import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {cityEventMesh,elevatorState,elevatorGeometry,towerGeometry} from './geometry.js';
import {elevators,layoutSeed} from './world.js';
import {buildCity} from './city.js';

const output=resolve(process.argv[2]||'art/sculta/review');
mkdirSync(output,{recursive:true});
const template=readFileSync('sculta-review.html','utf8');
const cards=[];
const options={
 dog:{labels:['Promenade dog','Copper · terrier'],angle:.74,pitch:.21,span:.61,diameter:.68,center:.187},
 bakery:{labels:['Corner bakery','Hearth · tiled roof'],angle:.59,pitch:.31,span:4.62,diameter:4.86,center:1.05},
 elevator:{labels:['Glass elevator','Meridian · brass lift'],angle:.47,pitch:.22,span:3.37,diameter:2.95,center:1.02}
};
function geometry(){
 const solid=[],glass=[];
 function point(p,n,color,motion){
  (color[3]<1?glass:solid).push(...p,...n,...color,...motion);
 }
 function finish(){
  const values=new Float32Array([...solid,...glass]);
  if(!values.every(Number.isFinite))throw Error('Non-finite geometry');
  return {bytes:Buffer.from(values.buffer).toString('base64'),opaque:solid.length/13};
 }
 return {point,finish};
}
function current(name){
 const result=geometry();
 function boxes(raw,origin,alpha=1,open){
  for(let i=0;i<raw.length;i+=12){
   const [x,y,z,,w,h,d,m,r,g,b]=raw.slice(i,i+11);
   if([8,9,10,20].includes(m))continue;
   const xyz=[x-origin.x,y,z-origin.z],dims=[w,h,d],part=i/12;
   if(name==='elevator'){
    if(Math.abs(xyz[0])>1||Math.abs(xyz[2])>1||y>2.31)continue;
    xyz[0]*=-1;xyz[2]*=-1;
   }
   const leg=name==='dog'&&[5,6,8,9].includes(part),swing=leg?([5,9].includes(part)?1:-1)*.039:0;
   if(leg){xyz[0]=[5,8].includes(part)?-.093:.093;xyz[1]=.066}
   const motion=[open?x-open[i]:0,swing,name==='dog'&&part===10?.021:0];
   if(motion[2])xyz[2]=0;
   for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
    const normal=[0,0,0];normal[axis]=sign;
    for(const k of [0,1,3,0,3,2]){
     const v=xyz.map((a,j)=>a+dims[j]*.5*(j===axis?sign:(k&(j===(axis+1)%3?1:2))?1:-1));
     result.point(v,normal,[r,g,b,alpha],motion);
    }
   }
  }
 }
 if(name==='dog')boxes(cityEventMesh([{kind:'dog',id:10,x:0,y:0,z:0,dx:1,dz:0,floor:0}],null,[],0),{x:0,z:0});
 if(name==='bakery'){
  const city=buildCity(layoutSeed),lot=city.floors[0].lots.find(l=>l.id===35);
  boxes(towerGeometry(city,{onlyLot:lot,includeSkyline:false}),lot);
 }
 if(name==='elevator'){
  const sample=t=>elevatorGeometry(elevators.map((_,i)=>elevatorState(t,i,2)),2);
  const closed=sample(0),open=sample(.8);
  boxes(closed.solid,elevators[0],1,open.solid);boxes(closed.glass,elevators[0],.21,open.glass);
 }
 return result.finish();
}
function sculta(name){
 const result=geometry();
 const file=readFileSync('art/sculta/'+name+'.glb'),size=file.readUInt32LE(12);
 const doc=JSON.parse(file.subarray(20,20+size));
 function read(i){
  const a=doc.accessors[i],v=doc.bufferViews[a.bufferView];
  const T={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
  return new T(file.buffer,file.byteOffset+28+size+(v.byteOffset||0)+(a.byteOffset||0),a.count*(a.type==='VEC3'?3:1));
 }
 for(const node of doc.nodes){
  if(node.matrix)throw Error('Unexpected transform');
  function rotate(v){
   if(!node.rotation)return v;
   const [x,y,z,w]=node.rotation;
   const cross=([a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
   const t=cross(v),r=cross(t);
   return v.map((a,j)=>a+2*(t[j]*w+r[j]));
  }
  for(const prim of doc.meshes[node.mesh].primitives){
   const p=read(prim.attributes.POSITION),n=read(prim.attributes.NORMAL),indices=read(prim.indices);
   const rgb=doc.materials[prim.material].pbrMetallicRoughness.baseColorFactor.slice(0,3).map(x=>x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055);
   const label=node.name,door=label.match(/^door([RL])([012])/);
   const step=label.startsWith('pawA')?.039:label.startsWith('pawB')?-.039:0;
   const motion=[door?(door[1]==='R'?1:-1)*(.45-.216*Number(door[2])):0,step,label.startsWith('tail')?.021:0];
   for(const i of indices){
    const xyz=rotate([0,1,2].map(k=>p[3*i+k]*(node.scale?.[k]??1))).map((a,k)=>a+(node.translation?.[k]||0));
    const normal=rotate([0,1,2].map(k=>n[3*i+k]/(node.scale?.[k]??1)));
    result.point(xyz,normal.map(x=>x/Math.hypot(...normal)),[...rgb,label.startsWith('glassSide')?.23:1],motion);
   }
  }
 }
 return result.finish();
}
for(const [name,settings] of Object.entries(options)){
 const data={name,...settings,buffers:[current(name),sculta(name)]};
 const html=template.replace('/*DATA*/',()=>JSON.stringify(data));
 new Function(html.split('<script>')[1].split('</script>')[0]);
 const key=createHash('sha256').update(html).digest('hex').slice(0,32);
 writeFileSync(resolve(output,key+'.html'),html);
 const card={id:'sculta-'+name,poster:key+'-preview.png',file:key+'.html',orbitFile:key+'.html',type:'media',w:1040,h:480};
 cards.push(card);
 console.log(name,data.buffers.map(b=>Buffer.from(b.bytes,'base64').length/156));
}
writeFileSync(resolve(output,'pairs.json'),JSON.stringify(cards));
