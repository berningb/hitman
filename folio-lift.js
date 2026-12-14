// Embedded by export-scenes in the isolated Folio viewer.
function liftFrame(seconds){
 const ride=c.lift==='ride',depart=c.lift==='exit',close=c.lift==='doors';
 const period=elevatorDwell+1.2;
 const progress=(seconds%c.loop)/c.loop;
 scrub.value=seconds%c.loop;
 const clock=ride?progress*period*2:close?
    // Slow down both moving phases in the detail view.
    (progress<.36?progress/.36*.34:progress<.55?.34+(progress-.36)/.19*(elevatorDwell-.67):
       elevatorDwell-.33+Math.min(1,(progress-.55)/.36)*.33):
    Math.min(elevatorDwell,progress*(elevatorDwell+.26));
 const state=elevatorState(clock,0);
 const y=state.height*floorHeight;
 const {solid,glass}=elevatorGeometry([state],2);
 const mesh=c.base.slice(),panes=[];
 function add(data,out){
   for(let i=0;i<data.length;i+=12){
     if(ride||data[i+3]===0)out.push(...data.subarray(i,i+12));
   }
 }
 add(solid,mesh);add(glass,panes);
 const rider=c.sim?.slice();
 const smooth=f=>{const x=Math.max(0,Math.min(1,f));return x*x*(3-2*x)};
 if(rider){
   const p=28;
   rider[p+1]=y+.026;
   if(!ride){
     const walk=depart?smooth((clock-.30)/.79):1-smooth((clock-1.17)/.70);
     const lane=depart?smooth((clock-1.09)/1.10):1-smooth(clock/1.17);
     rider[p]=(depart?-1:1)*lane*1.6;
     rider[p+2]=-walk*1.22;
     const moving=depart?clock>.30&&clock<2.19:clock<1.87;
     rider[p+11]=moving?0:1;
     const turn=depart?smooth((clock-.96)/.25):1-smooth((clock-.96)/.25);
     rider[p+6]=-Math.sin(turn*Math.PI/2);
     rider[p+7]=(depart||clock>1.87?-1:1)*Math.cos(turn*Math.PI/2);
   }
 }
 const motion=state.stop>elevatorDwell?(state.direction>0?'Going up':'Going down'):
   state.doors>.98?'Doors open':state.stop<.34?'Opening':state.doors<.02?'Closed':'Closing';
 $('small').textContent='F'+String((depart?5:1)+Math.round(state.height)).padStart(2,'0')+' · '+motion;
 return {mesh,glass:panes,sim:rider,speed:ride?1:(elevatorDwell+.26)/c.loop};
}
const scrub=document.createElement('input');
scrub.type='range';scrub.min=0;scrub.max=c.loop;scrub.step=.01;
scrub.setAttribute('aria-label','Elevator timeline');
scrub.style.cssText='width:145px;accent-color:#ffc383';
$('#pause').before(scrub);
scrub.oninput=()=>{
 playing=false;$('#pause').textContent='Play';elapsed=+scrub.value;dirty=true;
};
