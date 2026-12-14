import {buildCity,plotCatalog,applyPlotBuilding,USES} from './city.js';
import {buildPopulation,packAgents,lifestyleNames,formatClock} from './people.js';
import {layoutSeed,figureVertices,weatherFigureVertices} from './world.js';
import {towerGeometry} from './geometry.js';
import {agents,architecture} from './shaders.js';

const el = id => document.getElementById(id);
const city = buildCity(layoutSeed);
const people = buildPopulation(city,1500,layoutSeed);
const venues = new Map(city.floors.flatMap(f=>f.venues.map(v=>[v.id,v])));
const destination = (person,key) => {
  const v = venues.get(person[key+'Venue']);
  return city.floors[v.floor].lots.find(l=>l.id===v.lotId);
};
const label = lot => plotCatalog.find(c=>c.kind===lot.kind)?.label ?? lot.kind.replace(/^./,s=>s.toUpperCase());
const shift = p => formatClock(p.leaveHome)+' – '+formatClock(p.workUntil);
const workers = people.filter(p=>!p.remote && !p.noShift && venues.has(p.leisureVenue));
const cast = ['bakery','office','clinic','police','salon','cafe','textiles','bar'].map(kind=>
  workers.find(p=>destination(p,'work').kind===kind && (kind!=='police'||p.police))).filter(Boolean);

function report(e){el('error').textContent=e.message}
async function start(){
  const adapter = await navigator.gpu?.requestAdapter();
  if(!adapter) throw Error('Open this storyboard in Chrome or Edge with WebGPU and graphics acceleration enabled.');
  const device = await adapter.requestDevice();
  device.onuncapturederror = event=>report(event.error);
  const format = navigator.gpu.getPreferredCanvasFormat();
  const depthStencil = {format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'};
  const pipeline = (code,buffers,entryPoint)=> {
    const module = device.createShaderModule({code});
    return device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'draw',buffers},
      fragment:{module,entryPoint,targets:[{format}]},depthStencil});
  };
  const body = await pipeline(agents,[],'fragment');
  const building = await pipeline(architecture,[{arrayStride:48,stepMode:'instance',
    attributes:[0,1,2].map(shaderLocation=>({shaderLocation,offset:16*shaderLocation,format:'float32x4'}))}],'facadeColor');
  const width=512,height=420;
  const depth = device.createTexture({size:[width,height],format:depthStencil.format,usage:GPUTextureUsage.RENDER_ATTACHMENT}).createView();
  const shots = new Map();
  const observer = new IntersectionObserver(entries=>{
    for(const e of entries){
      const shot=shots.get(e.target);
      if(shot) shot.visible=e.isIntersecting;
    }
    dirty=true;
  });
  function frame(parent,tag,title,copy){
    const fig=document.createElement('figure');
    fig.innerHTML='<div class="stage"><span></span></div><figcaption><h3></h3><p></p></figcaption>';
    fig.querySelector('span').textContent=tag;
    fig.querySelector('h3').textContent=title;
    fig.querySelector('p').textContent=copy;
    el(parent).append(fig);
    return fig.firstChild;
  }
  function clear(parent){
    for(const canvas of el(parent).querySelectorAll('canvas')){
      observer.unobserve(canvas);
      shots.get(canvas).dispose();
      shots.delete(canvas);
    }
    el(parent).replaceChildren();
  }
  function shot(stage,{person,lot,mode='walk',minutes=720,portrait=false,previewFloor}){
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    if(portrait) canvas.className='portrait';
    stage.prepend(canvas);
    const context=canvas.getContext('webgpu');
    context.configure({device,format,alphaMode:'premultiplied'});
    const buffers=[];
    function buffer(data,usage=GPUBufferUsage.STORAGE){
      const b=device.createBuffer({size:data.byteLength,usage:usage|GPUBufferUsage.COPY_DST});
      buffers.push(b);
      device.queue.writeBuffer(b,0,data);
      return b;
    }
    const uniform=buffer(new Float32Array(28),GPUBufferUsage.UNIFORM);
    const entries=[{binding:0,resource:{buffer:uniform}}];
    const pipe=lot?building:body;
    let angle=.65,pitch=.18,focus=.37,span=1.02,mesh,count;
    const rain=mode==='rain',snow=mode==='snow';
    if(lot){
      const floors=city.floors.slice(); if(previewFloor) floors[lot.floor]=previewFloor; const floor=floors[lot.floor];
      const data=towerGeometry({...city,floors},{onlyLot:lot,includeSkyline:false});
      angle=Math.PI-lot.face*Math.PI/2+.57;
      pitch=lot.field ? .78 : .43;
      let top=0;
      for(let i=0;i<data.length;i+=12){
        data[i]-=lot.x;data[i+1]-=floor.y;data[i+2]-=lot.z;
        top=Math.max(top,data[i+1]+data[i+5]/2);
      }
      focus=top/2;
      const x=Math.abs(Math.sin(angle)),z=Math.abs(Math.cos(angle));
      span=1.18*Math.max((lot.width*z+lot.depth*x)*height/width,
        top*Math.cos(pitch)+(lot.width*x+lot.depth*z)*Math.sin(pitch));
      mesh=buffer(data,GPUBufferUsage.VERTEX);
      count=data.length/12;
    }else{
      // Instance zero opts out of umbrellas in the game's weather lottery.
      const data=packAgents([person],city);
      data.fill(0,0,3);
      data.set([.12,1,0,0,0,Number(['sit','play','idle'].includes(mode)),-1,-1,0],6);
      data[16]=0;
      data[23]=mode==='run'?2:0;
      const node=new Float32Array([0,0,mode==='sit'?7:mode==='play'?10:0,1]);
      const crowd=rain ? new Float32Array([...data,...data]) : data;
      for(const [binding,values] of [[2,crowd],[4,node],[8,new Uint32Array(4096)]]){
        entries.push({binding,resource:{buffer:buffer(values)}});
      }
      if(rain){focus=.46;span=1.19}
      if(mode==='sit'||mode==='turn') angle=1.36;
    }
    const group=device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries});
    const night=minutes<360||minutes>=1200;
    function draw(encoder,t){
      device.queue.writeBuffer(uniform,0,new Float32Array([
        Math.sin(angle),Math.cos(angle),Math.sin(pitch),Math.cos(pitch),
        2*height/width/span,2/span,focus,-1,1,minutes,rain?2:1,t,
        0,night ? .23 : 1,0,night?1:0,.8,.3,0,.65,+rain,+snow,0,1,+snow,+rain,city.floorCount,1]));
      const pass=encoder.beginRenderPass({colorAttachments:[{view:context.getCurrentTexture().createView(),
        loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}],
        depthStencilAttachment:{view:depth,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}});
      pass.setPipeline(pipe);pass.setBindGroup(0,group);
      if(mesh){pass.setVertexBuffer(0,mesh);pass.draw(36,count)}
      else pass.draw(figureVertices+weatherFigureVertices,1,0,rain?1:0);
      pass.end();
    }
    shots.set(canvas,{draw,dispose(){buffers.forEach(b=>b.destroy());context.unconfigure()}});
    observer.observe(canvas);
  }
  cast.forEach(p=>{
    const lot=destination(p,'work');
    el('lead').add(new Option('#'+p.id+' / '+label(lot),p.id));
    const stage=frame('cast','#'+p.id+' · '+lifestyleNames[p.lifestyle],label(lot),shift(p)+' · Floor '+(lot.floor+1));
    shot(stage,{lot});shot(stage,{person:p,portrait:true});
  });
  function story(){
    clear('story');
    const p=people.find(p=>p.id===Number(el('lead').value));
    const home=destination(p,'home'),work=destination(p,'work'),out=destination(p,'leisure');
    const beats=[
      [p.leaveHome,home,'Leave home','Head to '+label(work)+' on floor '+(work.floor+1)+'.'],
      [p.leaveHome,work,'Start the shift','Work until '+formatClock(p.workUntil)+'.'],
      [p.workUntil,out,'Clock out','Stop at '+label(out)+' on floor '+(out.floor+1)+'.'],
      [p.leisureUntil,home,'Head back','Return to floor '+(home.floor+1)+' to rest.']
    ];
    for(const [minutes,lot,title,copy] of beats){
      const stage=frame('story',formatClock(minutes)+' / '+label(lot),title,copy);
      shot(stage,{lot,minutes});shot(stage,{person:p,portrait:true,mode:title==='Start the shift'?'idle':'walk'});
    }
    clear('motion');
    for(const [mode,title,copy] of [
      ['idle','Standing','Neutral stance'],['walk','Walk cycle','Alternating arm and leg swing'],
      ['run','Sprint','Faster stride and vertical lift'],['sit','Seated','Bent knees and lowered hips'],
      ['play','Sports','Active gait at a sports venue'],['rain','Rain','Raised arm and umbrella'],
      ['snow','Snow',p.police?'Police keep their uniform':'Winter layers and hat'],['turn','Side view','Walk cycle in profile']
    ]){
      shot(frame('motion','#'+p.id,title,copy),{person:p,mode});
    }
  }
  el('lead').onchange=story;
  story();
  const sample=city.floors[0].lots.find(l=>l.face===2&&!l.publicGround&&!l.field);
  for(const use of USES) el('filter').add(new Option(use,use));
  function directory(){
    clear('plots');
    for(const item of plotCatalog){
      if(el('filter').value && item.use!==el('filter').value) continue;
      const lot={...sample};
      const floor={...city.floors[0],lots:[lot],venues:city.floors[0].venues.map(v=>({...v}))};
      applyPlotBuilding({floors:[floor]},lot,item);
      shot(frame('plots',item.use,item.label,item.blurb+' · $'+item.cost.toLocaleString()),{lot,previewFloor:floor});
    }
  }
  el('filter').onchange=directory;
  directory();
  let running=!matchMedia('(prefers-reduced-motion: reduce)').matches,dirty=true,time=0,last=performance.now();
  function playback(on){running=on;el('toggle').textContent=on?'Pause':'Play'}
  playback(running);
  el('toggle').onclick=()=>playback(!running);
  function seek(t){playback(false);time=t;dirty=true}
  el('step').onclick=()=>seek((time+1/24)%12);
  el('seek').oninput=e=>seek(+e.target.value);
  function tick(now){
    if(now-last>=40 && (running||dirty)){
      if(running) time=(time+Math.min(now-last,100)*.001*Number(el('rate').value))%12;
      last=now;dirty=false;el('seek').value=time;
      const encoder=device.createCommandEncoder();
      for(const s of shots.values()) if(s.visible) s.draw(encoder,time);
      device.queue.submit([encoder.finish()]);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
start().catch(report);
