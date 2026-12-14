import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {buildCity,plotCatalog,applyPlotBuilding} from './city.js';
import {buildPopulation,packAgents,lifestyleNames,formatClock} from './people.js';
import {layoutSeed} from './world.js';
import {towerGeometry} from './geometry.js';
import {agents,architecture} from './shaders.js';

const dir=resolve(process.argv[2]);
mkdirSync(dir,{recursive:true});
const template=readFileSync(new URL('./folio-panel.html',import.meta.url),'utf8');
const city=buildCity(layoutSeed);
const people=buildPopulation(city,1500,layoutSeed);
const venues=new Map(city.floors.flatMap(f=>f.venues.map(v=>[v.id,v])));
const lotFor=(p,key)=>{
  const venue=venues.get(p[key+'Venue']);
  return city.floors[venue.floor].lots.find(l=>l.id===venue.lotId);
};
const name=kind=>plotCatalog.find(c=>c.kind===kind)?.label??kind;
function sim(p,role,mode){
  const body=packAgents([p],city);
  body.fill(0,0,3);
  body.set([.12,1,0,0,0,Number(['sit','play','idle'].includes(mode)),-1,-1,0],6);
  body[16]=0;
  body[23]=mode==='run'?2:0;
  const life=lifestyleNames[p.lifestyle];
  const job=p.noShift?'No shift':p.remote?'Remote':name(venues.get(p.workVenue)?.kind);
  return {id:p.id,life,job,role,shift:formatClock(p.leaveHome)+' – '+formatClock(p.workUntil),variant:p.police?6:Math.floor(p.color*6),
    title:role+' '+p.id+' · '+life,body:Array.from(body)};
}
function links(kind){
  const matches=[];
  for(const [key,role] of [['work','Staff'],['home','Home'],['leisure','Visitor']]){
    for(const p of people){
      if(key==='work'&&(p.remote||p.noShift))continue;
      if(venues.get(p[key+'Venue'])?.kind===kind)matches.push([p,role]);
    }
  }
  return matches;
}
function building(lot,floor=city.floors[lot.floor]){
  const floors=city.floors.slice();
  floors[lot.floor]=floor;
  const mesh=towerGeometry({...city,floors},{onlyLot:lot,includeSkyline:false});
  let top=0,diameter=0;
  for(let i=0;i<mesh.length;i+=12){
    mesh[i]-=lot.x;mesh[i+1]-=floor.y;mesh[i+2]-=lot.z;
    if([8,9,10,20].includes(mesh[i+7]))continue;
    top=Math.max(top,mesh[i+1]+mesh[i+5]/2);
    diameter=Math.max(diameter,Math.hypot(2*Math.abs(mesh[i])+mesh[i+4],2*Math.abs(mesh[i+2])+mesh[i+6]));
  }
  if(!mesh.length||!mesh.every(Number.isFinite))throw Error(lot.kind);
  return {mesh:Array.from(mesh,x=>+x.toFixed(5)),angle:Math.PI-lot.face*Math.PI/2+.54,
    pitch:lot.field ? .79 : .39,top,diameter,arch:architecture};
}
const cards=[];
function emit(id,title,links,scene={},mode='walk'){
  const config={...scene,mode,people:links.map(([p,role])=>sim(p,role,mode)),agents:links.length?agents:null};
  const file=resolve(dir,id+'.html');
  writeFileSync(file,template.replace('/*DATA*/',()=>JSON.stringify(config)));
  cards.push({id,title,import:file,type:'media'});
}
const cast=['bakery','office','clinic','police','salon','cafe','textiles','bar'].map(kind=>
  links(kind).find(([p,role])=>role==='Staff'&&venues.has(p.leisureVenue)&&(kind!=='police'||p.police))[0]);
const lead=cast[0];
for(const [i,key] of ['home','work','leisure','home'].entries()){
  const lot=lotFor(lead,key);
  const time=[lead.leaveHome,lead.leaveHome,lead.workUntil,lead.leisureUntil][i];
  emit('day-'+i,formatClock(time)+'  /  '+['Leave home','Bakery shift','Tea after work','Head home'][i],[[lead,'Sim']],building(lot),i===1?'idle':'walk');
}
for(const p of cast){
  const lot=lotFor(p,'work');
  emit('job-'+lot.kind,name(lot.kind)+'  /  '+formatClock(p.leaveHome)+' – '+formatClock(p.workUntil),[[p,'Staff']],building(lot));
}
for(const [i,mode] of ['idle','walk','run','sit','play','rain','snow','turn'].entries()){
  emit('pose-'+mode,['Standing','Walk cycle','Sprint','Seated','Sports','Rain','Snow','Profile'][i],[[lead,'Sim']],{},mode);
}
const keys={Staff:'workVenue',Home:'homeVenue',Visitor:'leisureVenue'};
function pair(item){
  const related=links(item.kind);
  let floor,lot,occupants,seed=layoutSeed;
  if(related.length){
    const [first,role]=related[0];
    const venue=venues.get(first[keys[role]]);
    floor=city.floors[venue.floor];
    lot=floor.lots.find(l=>l.id===venue.lotId);
    occupants=related.filter(([p,r])=>p[keys[r]]===venue.id);
  }else{
    // For unoccupied or unbuilt venues, let the game assign a sample population.
    const demo=structuredClone(city);
    floor=demo.floors.find(f=>f.venues.some(v=>v.kind===item.kind))??demo.floors[0];
    lot=floor.lots.find(l=>l.kind===item.kind)??floor.lots.find(l=>l.face===2&&!l.publicGround&&!l.field);
    if(lot.kind!==item.kind)applyPlotBuilding(demo,lot,item);
    const venue=floor.venues.find(v=>v.lotId===lot.id);
    if(lot.field){
      for(const other of floor.lots){
        if(other!==lot&&['leisure','retail'].includes(other.use))other.built=false;
      }
    }
    for(seed=plotCatalog.indexOf(item)+2;seed<=150;seed++){
      const residents=buildPopulation(demo,1500,seed,floor.index+1);
      occupants=Object.entries(keys).flatMap(([role,key])=>residents
        .filter(p=>p[key]===venue.id&&(role!=='Staff'||(!p.noShift&&!p.remote)))
        .map(p=>[p,role]));
      if(occupants.length)break;
    }
  }
  if(!occupants.length)throw Error('No match for '+item.kind);
  const scene={...building(lot,floor),pair:{name:item.label,floor:floor.index+1,
    lot:lot.id,preview:!related.length,seed}};
  const [p,role]=occupants[0];
  emit('plot-'+item.kind,item.label+'  /  '+(role==='Home'?'Resident':role)+' #'+p.id+(related.length?'':' · Sample'),occupants,scene);
}
for(const item of plotCatalog){
  pair(item);
}
const roster=people.map(p=>[p,'Sim']);
const variants=people.map(p=>p.police?6:Math.floor(p.color*6));
const groups=[['All seven looks',Array.from({length:7},(_,i)=>variants.indexOf(i))],
  ['All residents',people.map(p=>p.id)]];
for(const item of plotCatalog){
  for(const role of ['Home','Staff','Visitor']){
    const ids=links(item.kind).filter(pair=>pair[1]===role).map(([p])=>p.id);
    if(ids.length)groups.push([item.label+' · '+role+' ('+ids.length+')',ids]);
  }
}
emit('lineup','All Sims  /  '+people.length+' residents',roster,{roster:true,groups});
writeFileSync(resolve(dir,'cards.json'),JSON.stringify(cards));
