import {kits} from './sculta-kits.js';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {agents,architecture,impactShader} from './shaders.js';
import {buildCity,buildDogPark,plotCatalog,applyPlotBuilding,residentCapacity,dogParkCost} from './city.js';
import {buildPopulation,packAgents,lifestyleNames} from './people.js';
import {cityEventMesh,towerGeometry,elevatorGeometry,elevatorState,packImpacts} from './geometry.js';
import {layoutSeed,floorHeight,pathMaterial,wallMaterial,cityLight,cityWeather,cityForecast,elevators,elevatorDwell,elevatorPoint,elevatorSize,elevatorIndicator} from './world.js';
import {createShopLedger,recordPurchases,productMenu,beginFire,fireLifetime,petReward,dogWalkingRate} from './city-life.js';

const dir=resolve(process.argv[2]),assets=resolve(dir,'assets');
mkdirSync(assets,{recursive:true});
const template=readFileSync(new URL('./folio-scene.html',import.meta.url),'utf8');
const city=buildCity(layoutSeed),people=buildPopulation(city,1500,layoutSeed);
const floor=city.floors[0],lots=floor.lots;
const get=id=>lots.find(l=>l.id===id);
const cards=[],groups=[];
let group;
function section(id,title,body){
 group={id:'story-'+id,title,body,items:[]};groups.push(group);
}
function card(id,title,tag,scene,caption){
 const idx=group.items.length;
 const chapter=String(groups.length).padStart(2,'0')+'  /  '+group.title.toUpperCase()+'   +   '+(idx+1)+' OF 4';
 const c={title,tag,chapter,arch:architecture,angle:.48,pitch:.32,focus:0,span:1,...scene};
 if(c.sim)c.agents=agents;
 if(c.marks)c.impact=impactShader;
 if(c.events)c.capacity=Math.max(...c.events.flat().map(frame=>frame.length),12);
 if(c.light?.[0]<.5)c.background='radial-gradient(ellipse at bottom,#485070,#11192c)';
 if(c.mesh&&!c.lift&&!c.mesh.length)throw Error(id);
 const source=c.lift?template.replace('/*LIFT*/',()=>liftRuntime()):template;
 const html=source.replace('/*SCENE*/',()=>JSON.stringify(c,(k,v)=>{
   if(typeof v!=='number')return v;
   if(!Number.isFinite(v))throw Error(id+' invalid number '+k);
   return +v.toFixed(5);
 }));
 new Function(html.split('<script>')[1].split('</script>')[0]);
 const key=createHash('sha256').update(html).digest('hex').slice(0,32);
 writeFileSync(resolve(assets,key+'.html'),html);
 const node={id:'scene-'+id,title:caption,type:'media',file:key+'.html',orbitFile:key+'.html',
   poster:key+'-preview.png',w:500,h:320};
 if(c.loop)node.motionPreview={file:key+'-motion.png',fps:12/c.loop,rect:[0,28,500,211],width:500};
 if(c.lift){
   const frames=c.lift==='ride'?84:48;
   node.motionPreview={file:key+'-motion.png',fps:frames/c.loop,frames,
     rect:c.lift==='ride'?[157,22,186,224]:[48,23,404,222],width:500};
 }
 group.items.push(node.id);cards.push(node);
}
function light(minute,forecast='Sunny'){
 const l=cityLight(minute),w=cityWeather(minute,forecast);
 return [l.daylight,l.twilight,l.electric,w.rain,w.snow,w.fog,minute];
}
const box=(x,y,z,w,h,d,rgb,m=0)=>[x,y,z,0,w,h,d,m,...rgb,1];
function center(raw,origin,filter=()=>true){
 const result=[];
 for(let i=0;i<raw.length;i+=12){
   const part=Array.from(raw.slice(i,i+12));
   part[0]-=origin.x;part[1]-=origin.floor*floorHeight;part[2]-=origin.z;
   if(filter(part))result.push(...part);
 }
 return result;
}
function plot(lot,options={},origin=lot){
 const floors=city.floors.slice(),base=floors[lot.floor];
 floors[lot.floor]={...base,lots:[lot],venues:base.venues.filter(v=>v.lotId===lot.id).map(v=>({...v,kind:lot.kind,use:lot.use}))};
 const raw=towerGeometry({...city,floors},{onlyLot:lot,includeSkyline:false,...options});
 return {mesh:center(raw,origin),angle:Math.PI-lot.face*Math.PI/2+.48,pitch:.36,focus:1.08,span:5.6};
}
function choice(kind){
 const l={...get(33)};
 applyPlotBuilding({floors:[{...floor,venues:floor.venues.map(v=>({...v}))}]},l,plotCatalog.find(c=>c.kind===kind));
 return l;
}
function sim(id,x=0,z=0,dx=1,dz=0,mode='walk'){
 const p=packAgents([people[id]],city);
 p.set([x,0,z]);p.set([dx,dz,0,0,0,Number(mode==='idle'),-1,-1,0],6);p[16]=0;
 p[23]=mode==='run'?2:0;
 return Array.from(p);
}
const crowd=(...bodies)=>[...Array(28).fill(0),...bodies.flat()];
const gait=id=>Math.PI*2/(7+people[id].speed);
function animation(loop,...sources){
 return {loop,events:sources.map(source=>Array.from({length:36},(_,i)=>Array.from(source(loop*i/36))))};
}
const pet=(kind='dog',loose=false)=>({kind,loose,id:kind==='cat'?0:10,dx:1,dz:0,x:0,y:0,z:0,floor:0});
function animal(kind,loose=false){
 const p=pet(kind,loose);
 return {focus:.19,span:.67,angle:.62,pitch:.18,...animation(Math.PI*2/(loose?19:10),t=>cityEventMesh([p],null,[],t))};
}
const walk=(kind,id)=>{
 const p={...pet(kind),owner:{x:.125,y:0,z:-.14},x:-.125,z:.14};
 return {sim:crowd(sim(id,.125,-.14)),span:1.21,focus:.34,angle:.52,pitch:.19,
   ...animation(gait(id),t=>cityEventMesh([p],null,[],t))};
};
section('pets','Pets on the promenade','Compare ears, collar and gait at close range, then follow the leash back to the owner. The pet walks behind and to one side.');
card('dog','Dog','TEAL COLLAR',animal('dog'),'A short tail swings behind the walking dog.');
card('cat','Cat','77% SCALE',animal('cat'),'Upright ears and a raised tail distinguish the cat.');
card('walk-dog','Out with the dog','SIM 10',walk('dog',10),'The dog follows its owner along the promenade.');
card('walk-cat','A cat on a lead','SIM 0',walk('cat',0),'The same leash follows the smaller companion.');

section('rescue','Lost and found','The Net tool returns a loose animal to its owner. The orange collar and faster steps distinguish a runaway. An uncaught pet returns after 22 seconds.');
card('escape','Off the lead','22 SEC',{...animal('dog',true),light:light(1060)},'A loose dog runs along the outer path.');
const runner=pet('cat',true);
card('lost-cat','Loose cat','ORANGE COLLAR',{...animal('cat',true),light:light(1060)},'Cats can escape as well.');
const puff=(t,net,y=.18)=>[{x:0,z:0,floor:0,y,net,start:t-(t+.24)%.72}];
card('net','Net rescue','+$'+petReward,{focus:.25,light:light(1070),span:1.12,angle:.48,
 states:[{variant:0,tag:'+$'+petReward,button:'Replay'},{variant:1,tag:'LOOSE',button:'Net'}],
 ...animation(.72,t=>cityEventMesh([runner],null,puff(t,true),t),t=>cityEventMesh([runner],null,[],t))},
 'A sand-colored burst marks a successful rescue.');
card('return','Reunited','+$'+petReward,walk('dog',10),'The pet returns to its owner and the city earns the reward.');

section('fire','A building catches fire','The same café appears in all four panels. Open the first scene and press Water three times. The flame count and intensity follow the game’s fire state.');
const cafe=get(33),building={...plot(cafe),focus:1.43,span:5.85,light:light(1080)};
const fireFrame=(hits,splash=false)=>(t)=>center(cityEventMesh([],hits<3?{...beginFire(cafe,0),hits}:null,
 splash?[{x:cafe.x,y:1.74,z:cafe.z+.68,floor:0,start:t-(t+.20)%.7}]:[],t),cafe);
const burn={...building,...animation(1/.59,fireFrame(0),fireFrame(1,true),fireFrame(2,true),fireFrame(3,true)),
 states:[0,1,2,3].map(variant=>({variant,tag:variant===3?'SAVED':variant+' / 3 WATER',button:variant===3?'Replay':'Water'}))};
card('blaze','Café on fire','0 / 3 WATER',burn,'Fire starts a '+fireLifetime+'-second countdown. Try Water in 3D.');
card('spray','First splash','1 / 3 WATER',{...building,...animation(1.4,fireFrame(1,true))},'Blue droplets mark the splash. The flames shrink.');
card('embers','Almost out','2 / 3 WATER',{...building,...animation(1.4,fireFrame(2,true))},'Only a few flames remain above the roof.');
card('saved','Café saved','3 / 3 WATER',{...building,...animation(.7,fireFrame(3,true))},'The third splash puts the fire out. The café stays open.');

section('recovery','Rain or wreckage','Rain also contributes to extinguishing a fire. If time runs out, the lot becomes wreckage and its shop unlocks reset. The Hand tool clears the pad for reconstruction.');
const rubble={...cafe,built:false,wrecked:true,tier:0};
const pad={...cafe,built:false,wrecked:false,tier:0};
const low=lot=>({...plot(lot),focus:.16,pitch:.68,span:5.45});
card('soaked','Rain helps','POURING',{...building,light:light(740,'Pouring'),...animation(1/.59,fireFrame(2))},'Heavy rain adds water even without a manual splash.');
card('ruins','Time runs out','WRECKAGE',low(rubble),'A damaged lot stops generating shop sales.');
card('clear','Clear the wreckage','HAND',low(pad),'Clearing leaves an empty building pad.');
card('reopen','Start again','CAFE',plot(cafe),'Rebuild the café and start with the first product.');

const stone=[.56,.51,.45],brick=[.69,.375,.255],metal=[.37,.51,.57];
function surface(mat,tint=stone){
 return {mesh:box(0,-.1,0,3.5,.20,2.6,tint,mat),angle:.44,pitch:.74,span:3.83,focus:0};
}
section('flooring','Floor finishes','These samples use the actual pavement shaders on equal-size slabs. Cobble lines the promenade. Paving covers inner streets and flagstone appears on open patios. Gravel and chevron are material studies.');
for(const [key,title,location,tint] of [
 ['cobble','Cobblestone','PROMENADE',[.50,.42,.37]],['paving','Paving','INNER STREET',stone],
 ['flagstone','Flagstone','PATIO',[.52,.37,.29]],['gravel','Gravel','MATERIAL SAMPLE',[.61,.53,.39]]]){
 card(key,title,location,surface(pathMaterial[key],tint),title+' · '+location.toLowerCase());
}
section('surface','Ground and weather','Compare the dry chevron pattern with saturated and snow-covered cobbles. Sports surfaces carry painted boundaries and switch to floodlighting at night.');
card('chevron','Chevron','MATERIAL SAMPLE',surface(pathMaterial.chevron,[.63,.41,.28]),'Alternating courses form a zigzag pattern.');
const deck=surface(pathMaterial.cobble,[.50,.42,.37]);
const rainBoxes=[];
for(let i=0;i<20;i++)rainBoxes.push(...box((i*7%19-9)*.16,.01,(i*11%17-8)*.13,.17,.09,.17,[.52,.72,.86],10));
card('wet','Wet cobbles','RAIN',{...deck,mesh:[...deck.mesh,...rainBoxes],light:light(730,'Heavy rain'),loop:1.4},'Water darkens the paving and raindrops splash.');
card('snow','Snow cover','SNOW', {...deck,light:light(730,'Snowing')},'Accumulation softens the joints between stones.');
card('court','Court surface','NIGHT',{...surface(28,[.21,.47,.3]),light:light(1230)},'Floodlights brighten the playing surface.');

section('impacts','Impact effects','Close-ups of the game’s surface decals. Solid surfaces share a chipped mark. Elevator glass uses a separate fracture pattern. Toggle the mark in 3D to compare the original surface.');
for(const [key,title,material,tint,floorSample,glass] of [
 ['brick','Brick wall',wallMaterial.brick,brick],['concrete','Concrete',wallMaterial.concrete,stone],
 ['pavement','Pavement',pathMaterial.paving,[.51,.46,.41],true],['glass','Elevator glass',0,[.30,.50,.57],false,true]]){
 const r=glass ? .34 : .095,s=glass?1.44:.59;
 const mesh=floorSample?box(0,-.04,0,s,.08,s*.68,tint,material):box(0,0,-.04,s,s*.64,.08,tint,material);
 if(glass)for(const sign of [-1,1])mesh.push(...box(sign*.65,0,.012,.06,.94,.055,[.59,.43,.27]));
 const mark={point:[0,0,0],floor:0,radius:r,face:floorSample?1:2,normal:1,glass:!!glass,bounds:[-1,1,-1,1]};
 card('mark-'+key,title,glass?'GLASS':'SOLID',{mesh,marks:Array.from(packImpacts([mark],[],floorHeight)),impact:impactShader,
   angle:floorSample ? .3 : .14,pitch:floorSample?1.09:.12,span:s*1.05,
   states:[{tag:glass?'GLASS':'SOLID',button:'Clear mark'},{tag:'CLEAN',button:'Show mark',hide:true}]},
   glass?'Pale radial cracks on a glass sample.':'A dark center and a lighter chipped edge on '+title.toLowerCase()+'.');
}


section('park','Dog park','A dog park joins four neighboring parcels. It has a fence, seats and three moving dogs. Each completed park raises the dog-walking rate for residents without a specified pet.');
const parkFloor=structuredClone(floor),parkLot=parkFloor.lots[0],park=buildDogPark(parkFloor,parkLot);
const parkPlot={...plot(parkLot,{},park),angle:Math.PI+.46,pitch:.59,span:8.15,focus:.39};
const parkLive=animation(7.95,t=>center(cityEventMesh([],null,[],t,[park]),park));
card('park-site','Four lots',' $'+dogParkCost,{...parkPlot,mesh:parkFloor.lots.filter(l=>l.parkOwner===parkLot.id)
 .flatMap(l=>plot({...l,dogPark:null,parkOwner:null,built:false},{},park).mesh)},'Choose a site that fits the four parcels.');
card('fence','Enclosed park','FENCE + GATE',parkPlot,'The gate faces the promenade.');
card('playdogs','Inside the park','3 DOGS',{...parkPlot,...parkLive},'Three dogs circle the field between the spectators.');
card('park-rate','More dog walks',Math.round(dogWalkingRate(0)*100)+'% → '+Math.round(dogWalkingRate(1)*100)+'%',
 walk('dog',10),'One park adds 15 percentage points to the base rate.');

section('build','Build and upgrade','The Hand tool opens a plot. Build on a vacant pad, upgrade to tier three or replace the current building. Demolishing an occupied property changes housing and job assignments.');
const home=choice('flats');
card('choose','Select a vacant lot','HAND',{...low(pad),...plot(pad,{selectedLot:pad}),focus:.14,pitch:.71},'A gold edge identifies the selected plot.');
for(const tier of [1,2,3]){
 const lot={...home,tier};
 card('tier-'+tier,'Apartment · tier '+tier,residentCapacity(lot)+' BEDS',plot(lot),tier===1?
   'Build an apartment for $'+plotCatalog.find(c=>c.kind==='flats').cost+'.':'A $700 upgrade adds one bed.');
}

section('trade','Sales and unlocks','A shop starts with one item. Visits generate purchases based on the visitor’s budget. Use the product button in 3D to read prices. The last panel shows a simulated batch of ten visits.');
const bakery=get(35),ledger=createShopLedger('bakery'),menu=productMenu(bakery);
const priceStates=menu.map(([label,price],i)=>({tag:label+' · $'+price,button:i===menu.length-1?'First item':'Next item'}));
card('open','Bakery opens','BREAD', {...plot(bakery),states:priceStates},'Bread is available first. Browse the menu in 3D.');
card('add-item','Unlock a sweet roll','$'+menu[1][2],{...plot(bakery),loop:1/.59},'Customers can buy the new item for $'+menu[1][1]+'.');
const ad=plot(get(32),{posters:true});
card('advertising','Street ads','$1,500',{...ad,light:light(1090),loop:1.6},'The city upgrade adds posters and illuminated signs.');
ledger.unlocked.add(1);
const sales=recordPurchases(bakery,ledger,1,10);
card('ledger','Ten visits','+$'+sales,{...plot(bakery),states:[
 {tag:'+$'+sales+' EARNED',button:'Sales mix'},{tag:ledger.days.get(1)[0]+' BREAD · '+ledger.days.get(1)[1]+' ROLLS',button:'Income'}]},'Sample ledger with bread and sweet rolls unlocked.');

section('daylight','The city clock','The clock drives shop signs, lamps, activity schedules and the changing light. Compare the same bar at four times of day. Use Next time to cycle the lighting on any panel.');
const clock=[['Dawn','06:00',360],['Lunch','12:00',720],['Dusk','18:00',1080],['Night shift','22:00',1320]];
for(const [i,[title,time,minute]] of clock.entries()){
 const states=clock.map((_,j)=>{const [,tag,m]=clock[(i+j)%4];return {tag,light:light(m),button:'Next time'}});
 card('clock-'+i,title,time,{...plot(get(42),{posters:true}),states,light:light(minute)},'Same street corner at '+time+'.');
}

section('forecast','Weather and clothing','The forecast changes the clothing shader, visibility and the amount of outdoor activity. Use the weather control on a model to compare rain and snow on the same Sim.');
const climates=['Sunny','Heavy rain','Snowing','Overcast'];
for(const [i,type] of climates.entries()){
 const states=climates.map((_,j)=>{const tag=climates[(i+j)%4];return {tag,light:light(800,tag),button:'Weather'}});
 card('weather-'+i,['Clear skies','Umbrella','Winter layers','Cloud cover'][i],type,
 {focus:.435,span:1.32,pitch:.16,angle:.67,sim:crowd(sim(6,0,0,0,1)),loop:gait(6),states},
 ['The ordinary walking outfit.','The raised arm holds an umbrella.','A knit cap and scarf appear in snow.','Haze reduces contrast on the same resident.'][i]);
}

section('lift','Elevators and transfers','Drag to rotate or open a panel and scrub the timeline. Amber means closed or moving. Green means the doorway is clear. Six cabs serve three bands with transfers on floors 5 and 9.');
function liftRuntime(){
 const source=readFileSync(new URL('./geometry.js',import.meta.url),'utf8');
 const helper=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
 const one={...elevators[0],x:0,z:0,bottom:0,top:1};
 return [
   'const kits='+JSON.stringify({elevator:kits.elevator})+';',
   'const elevators='+JSON.stringify([one])+',floorCount=2,floorHeight='+floorHeight+
    ',elevatorDwell='+elevatorDwell+',elevatorSize='+elevatorSize+',elevatorIndicator='+elevatorIndicator+';',
   helper('function mix(a, b, t)', 'export function cityEventMesh'),
   elevatorPoint.toString(), elevatorState.toString(), elevatorGeometry.toString(),
   helper('function elevatorBoxes(', 'const MARK_LIMIT'),
   readFileSync(new URL('./folio-lift.js',import.meta.url),'utf8')
 ].join('\n');
}
function cab(lift){
 const ride=lift==='ride',close=lift==='doors',exit=lift==='exit';
 const base=[],steel=[.24,.32,.39],edge=[.76,.49,.25];
 for(const level of ride?[0,1]:[0]){
   const y=level*floorHeight;
   const width=close||ride?2.1:4.05;
   base.push(...box(0,y-.085,-1.27,width,.17,1.07,[.46,.43,.4],pathMaterial.paving));
   base.push(...box(0,y-.083,-1.815,width,.045,.022,edge));
   base.push(...box(0,y+2.22,-.775,1.65,.1,.13,steel));
   for(const side of [-1,1]){
     base.push(...box(side*.77,y+1.08,.76,.065,2.29,.07,steel));
     base.push(...box(side*.77,y+2.17,0,.075,.09,1.61,steel));
     if(ride)for(const depth of [-.775,.775])
       base.push(...box(side*.775,y+floorHeight/2,depth,.074,floorHeight,.074,steel));
   }
 }
 return {lift,base,loop:ride?2*(elevatorDwell+1.2):close?3.8:4.1,
   mesh:true,glass:true,capacity:base.length+3000,
   angle:Math.PI+(ride?1.02:close ? .18:exit?-.78:.78),pitch:ride ? .17:close ? .12:.29,
   focus:ride?2.86:close?1.07:.96,span:ride?8.95:close?3.21:4.00,
   ...(close?{}:{sim:crowd(sim(10,0,0,0,-1,'idle'))})};
}
card('cab-closed','Sliding doors','DETAIL',cab('doors'),'The sliding glass doors and landing gates open together, hold and close.');
card('cab-open','Boarding','FLOOR 01',cab('board'),'The passenger approaches, crosses the threshold and turns toward the doors.');
card('cab-rider','Up and down','01 ↔ 02',cab('ride'),'The cab leaves with the doors closed and slows to a stop before opening.');
card('cab-transfer','Stepping out','FLOOR 05',cab('exit'),'The passenger clears the doorway and walks toward the next elevator.');
section('sports','Outdoor games','Sports grounds run from 09:40 through 23:20 in dry weather. The ball disappears during rain or snow. Compare the active and closed court in 3D.');
const field=lot=>({...plot(lot),span:9.4,pitch:.75,focus:.45});
const courtStates=[{tag:'DRY',button:'Rain',light:light(800)},{tag:'WET · PAUSED',button:'Clear',light:light(800,'Heavy rain')}];
card('tennis','Tennis','DRY',{...field(get(2)),loop:4*Math.PI/2.4,states:courtStates},'A high bounce carries the ball over the net.');
card('soccer','Soccer','DRY',{...field(get(38)),loop:4*Math.PI/1.2,states:courtStates},'The ball moves close to the pitch.');
card('baseball','Baseball','INFIELD',{...field(choice('baseball')),span:5.65},'The infield and bases mark the practice diamond.');
card('floodlights','Evening game','20:30',{...field(get(2)),light:light(1230),loop:4*Math.PI/2.4},'Corner lamps brighten the court after dark.');

section('response','Crowd response','A disturbance interrupts routines. Residents may sprint, take shelter or use a cab to leave. The hospital tracks cases and the city records recoveries and losses.');
card('normal','On the promenade','NORMAL',{span:1.32,focus:.35,sim:crowd(sim(6,-.43,0),sim(16,0,0),sim(10,.43,0)),loop:gait(6)},'Residents walk at their individual pace.');
card('sprint','Break into a run','SPRINT',{span:1.35,focus:.35,sim:crowd(sim(6,-.48,0,1,0,'run'),sim(16,0,0,1,0,'run'),sim(10,.48,0,1,0,'run')),loop:gait(6)/1.66},'Longer strides and faster steps show the change.');
card('shelter','Take shelter','INDOORS',plot(get(21)),'Residents disappear from the street while indoors.');
card('hospital','Hospital intake','CASE REVIEW',plot(get(19)),'An admitted resident may return after recovery.');

section('tower','Growing the tower','Open the second floor to unlock the elevator purchase. Upper floors add homes, workplaces and terraces. These wide shots use the game meshes with fine details omitted at tower scale.');
function tower(count,only=-1){
 const raw=towerGeometry(city,{openFloors:count,includeSkyline:false,elevators:count>1});
 const height=only>=0?1:count;
 const mesh=center(raw,{floor:Math.max(0,only),x:0,z:0},p=>{
  if(only>=0&&p[3]!==only)return false;
  return p[7]!==3&&p[7]!==8&&p[7]!==9&&p[7]!==10&&p[7]!==20&&
    (Math.max(p[4],p[6])>1.1||p[5]>.9||p[7]===1&&p[4]+p[6]>.26);
 });
 const pitch=height>4 ? .24 : .52;
 return {mesh,focus:height*floorHeight*.47,angle:.52,pitch,span:height>4?height*floorHeight+16:31};
}
card('ground-floor','Civic Gate','FLOOR 01',tower(1),'The first district wraps around two central streets.');
card('second-floor','Market Street','$3,600 COST',tower(2),'The second district unlocks the $2,800 elevator upgrade.');
card('terrace','Garden Terrace','FLOOR 05',tower(5,4),'Isolate a setback floor to inspect its layout.');
card('complete','The Loom','12 FLOORS',{...tower(12),light:light(1060)},'All twelve districts stack into three tiers.');


function graphDebugGeometry(floor) {
  const data = [];
  if (floor < 0) return new Float32Array(data);
  const plan = city.floors[floor];
  const y = plan.y + 0.2;
  const push = (x, yy, z, w, h, d, color) => {
    data.push(x, yy, z, floor, w, h, d, 0, color[0], color[1], color[2], 1);
  };
  const colors = {
    corner: [0.95, 0.85, 0.35],
    promenade: [0.95, 0.85, 0.35],
    plaza: [0.4, 0.75, 1.0],
    junction: [0.4, 0.75, 1.0],
    spur: [0.55, 0.8, 0.95],
    queue: [1.0, 0.7, 0.3],
    landing: [1.0, 0.45, 0.2],
    entrance: [0.35, 0.95, 0.55],
  };
  for (const edge of plan.edges) {
    const a = plan.nodes[edge.a];
    const b = plan.nodes[edge.b];
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 0.01;
    push(mx, y + 0.04, mz, Math.abs(dx) > Math.abs(dz) ? len : 0.08, 0.05, Math.abs(dz) >= Math.abs(dx) ? len : 0.08, [0.25, 0.7, 0.95]);
  }
  for (const node of plan.nodes) {
    const tint = colors[node.kind] || [0.9, 0.9, 0.9];
    const size = node.kind === 'entrance' || node.kind === 'landing' ? 0.28 : 0.16;
    push(node.x, y + 0.12, node.z, size, 0.22, size, tint);
  }
  return new Float32Array(data);
}
section('inspect','Hand and inspection','The Hand tool opens a resident or plot. This sequence follows Sim 6, labeled Resident 7 in the game because the HUD counts from one. The facts come from the same generated schedule as the cast cards.');
const person=people[6];
const destination=key=>city.floors.flatMap(f=>f.venues).find(v=>v.id===person[key+'Venue']);
const info=['home','work','leisure'].map(key=>destination(key));
card('identity','Resident 7',lifestyleNames[person.lifestyle],{sim:crowd(sim(6,0,0,0,1)),loop:gait(6),focus:.36,span:1.15,
 states:[{tag:lifestyleNames[person.lifestyle],button:'Show job'},{tag:'Baker · F'+(person.workFloor+1),button:'Show pet'},{tag:person.pet||'No pet',button:'Lifestyle'}]},
 'The resident card lists lifestyle, job, home, outing and pets.');
for(const [i,v] of info.entries()){
 const lot=city.floors[v.floor].lots.find(l=>l.id===v.lotId);
 card('inspect-'+i,['Home','Workplace','Usual outing'][i],'F'+(v.floor+1)+' · LOT '+lot.id,
 {...plot(lot,{selectedLot:lot}),focus:1.06},['Housing details include the dwelling level.','The bakery is this resident’s employer.','Tea is the scheduled stop after work.'][i]);
}
section('routes','Floor view and routes','Isolate a floor, switch on the walk graph and check the routes to doors and elevator landings. The route drawings use the very same node and edge arrays as the simulation.');
for(const index of [0,4]){
 const f=city.floors[index];
 card('district-'+index,f.district.name,'FLOOR '+(index+1),{...tower(index+1,index),pitch:1.15,angle:.09,span:31},'Floor view · '+f.district.description+'.');
 card('graph-'+index,'Walk graph',f.nodes.length+' NODES',{mesh:center(graphDebugGeometry(index),{floor:index,x:0,z:0}),span:31,pitch:1.15,angle:.09,focus:.2},'Green entrances and orange landings connect to the blue paths.');
}
section('admin','City controls','Use the 3D controls here to compare time presets and the seven-day weather cycle. The game also supports manual day, time and floor changes, pausing, changing speed and resetting the city.');
const week=cityForecast(1).map(w=>({tag:'Day '+w.day+' · '+w.name,button:'Next day',light:light(780,w.name)}));
card('week','Forecast','7 DAYS',{...plot(get(31)),states:week},'Step through seven forecast days in the 3D view.');
card('time','Time presets','06:00',{...plot(get(26),{posters:true}),states:[360,720,1080,0].map(m=>({tag:String(m/60).padStart(2,'0')+':00',button:'Next time',light:light(m)}))},'Compare dawn, noon, dusk and midnight.');
card('speed','Simulation speed','PLAYBACK',{sim:crowd(sim(10)),loop:gait(10),focus:.34,span:1.2,
 states:[1,.25,.5,2,3].map(speed=>({tag:speed+'×',button:'Speed',speed}))},'Change speed or pause to check the walk cycle.');
card('population','City stats',people.length+' SIMS',{...tower(12),states:[{tag:people.length+' SIMS',button:'Transit'},{tag:'6 ELEVATORS',button:'Districts'},{tag:'12 FLOORS',button:'Population'}]},'A fully populated sample city. Live stats also track income, riders and care.');
section('finishes','Façade materials','Rotate each sample to compare joints, grain and ridges. The other two wall finishes, brick and concrete, appear in the impact section.');
for(const [key,title,tint] of [['stone','Cut stone',[.71,.64,.53]],['timber','Timber',[.60,.34,.20]],['metal','Corrugated metal',metal],['tile','Tile',[.31,.69,.66]]]){
 card('wall-'+key,title,'WALL FINISH',{mesh:box(0,0,0,3,1.72,.32,tint,wallMaterial[key]),angle:.3,pitch:.19,span:2.92},title+' · game material on a sample wall.');
}
writeFileSync(resolve(dir,'catalog.json'),JSON.stringify({cards,groups}));
