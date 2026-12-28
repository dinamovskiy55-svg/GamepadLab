/* Guided, browser-visible stick diagnostics. No hardware diagnosis or smoothing. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.StickAnomalies=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const phases=[
    {from:0,to:10,key:'rest',label:'Покой: отпусти оба стика'},
    {from:10,to:25,key:'horizontal',label:'Медленно двигай выбранный стик влево и вправо (до 40%)'},
    {from:25,to:40,key:'vertical',label:'Медленно двигай выбранный стик вверх и вниз (до 40%)'},
    {from:40,to:50,key:'hold',label:'Удерживай стик в одном положении примерно на 25–40%'},
    {from:50,to:60,key:'rest',label:'Покой: отпусти оба стика'}
  ];
  const phaseAt=t=>phases.findIndex(p=>t>=p.from*1000&&t<p.to*1000);
  const median=a=>{if(!a.length)return 0;const b=a.slice().sort((x,y)=>x-y),i=b.length>>1;return b.length%2?b[i]:(b[i-1]+b[i])/2};
  const valid=s=>s&&s.length>=3&&s.slice(0,3).every(Number.isFinite)&&Math.abs(s[1])<=1&&Math.abs(s[2])<=1;
  const settled=(s,i)=>valid(s)&&i>=0&&s[0]>=phases[i].from*1000+1000&&s[0]<phases[i].to*1000-500;
  const diff=(a,b)=>[a[1]-b[1],a[2]-b[2]];
  const norm=v=>Math.hypot(v[0],v[1]);
  const gap=(a,b)=>valid(a)&&valid(b)&&b[0]>a[0]&&b[0]-a[0]<=50;
  const quant=(a,p)=>{if(!a.length)return 0;const b=a.slice().sort((x,y)=>x-y);return b[Math.floor((b.length-1)*p)]};
  function analyze(samples){
    const ps=samples.map(s=>valid(s)?phaseAt(s[0]):-1);
    const rest=samples.filter((s,i)=>settled(s,ps[i])&&phases[ps[i]].key==='rest');
    const restSteps=[];
    for(let i=1;i<samples.length;i++){
      const a=samples[i-1],b=samples[i];
      if(ps[i]===ps[i-1]&&settled(a,ps[i])&&settled(b,ps[i])&&phases[ps[i]].key==='rest'&&gap(a,b))restSteps.push(norm(diff(b,a)));
    }
    const noise=quant(restSteps,.75),floor=Math.max(.015,Math.min(.04,noise*6));
    const baselines=phases.map((p,j)=>{
      const rows=samples.filter((s,i)=>ps[i]===j&&settled(s,j));
      return [median(rows.map(s=>s[1])),median(rows.map(s=>s[2]))];
    });
    let groups=[],maxGap=0,gaps=0,usable=0,validCount=0,peakStep=0,flat=null;
    const counts=phases.map(()=>0), covered=phases.map(()=>0), ranges=phases.map(()=>[Infinity,-Infinity,Infinity,-Infinity]);
    function emit(t,j,kind,vector,span){
      const size=norm(vector);const last=groups[groups.length-1];
      const e={ms:t,phase:j,kind,dx:vector[0],dy:vector[1],size,spanMs:span};
      // Merge adjacent detections of the same episode, never across phases.
      if(last&&last.phase===j&&t-last.endMs<=100){
        last.endMs=t;last.events++;
        if((kind==='pulse'&&last.kind!=='pulse')||(kind===last.kind&&size>last.size)||(kind!=='pulse'&&last.kind!=='pulse'&&size>last.size)){const {endMs,events,startMs}=last;Object.assign(last,e,{endMs,events,startMs})}
      }else groups.push({...e,startMs:t,endMs:t,events:1});
    }
    for(let i=0;i<samples.length;i++){
      const b=samples[i],j=ps[i];if(valid(b))validCount++;
      if(i){
        const dt=b[0]-samples[i-1][0];if(Number.isFinite(dt)&&dt>0){maxGap=Math.max(maxGap,dt);if(dt>50)gaps++}
      }
      if(!settled(b,j))continue;
      usable++;counts[j]++;const range=ranges[j];range[0]=Math.min(range[0],b[1]);range[1]=Math.max(range[1],b[1]);range[2]=Math.min(range[2],b[2]);range[3]=Math.max(range[3],b[2]);
      const a=samples[i-1],p=phases[j],prior=ps[i-1]===j&&settled(a,j)&&gap(a,b);
      if(!prior){flat=null;continue}
      covered[j]+=b[0]-a[0];
      const d=diff(b,a),dt=b[0]-a[0],step=norm(d);
      peakStep=Math.max(peakStep,step);
      // A repeated pair of coordinates while sweeping, followed by a large step
      // in the same direction as prior motion. A deliberate pause is possible.
      if(p.key==='horizontal'||p.key==='vertical'){
        const axis=p.key==='horizontal'?1:2;
        if(step<=.00025){
          if(!flat||flat.phase!==j){
            let h=i-2;while(h>0&&a[0]-samples[h][0]<100&&ps[h-1]===j&&gap(samples[h-1],samples[h]))h--;
            const before=samples[h];
            flat={phase:j,start:a[0],motion:settled(before,j)?a[axis]-before[axis]:0};
          }
        }else if(flat){
          const pause=a[0]-flat.start;
          if(flat.phase===j&&pause>=120&&Math.abs(flat.motion)>=.012&&Math.sign(d[axis-1])===Math.sign(flat.motion)&&Math.abs(d[axis-1])>=Math.max(.035,floor*2,dt*.002)&&Math.abs(a[axis])<.7){
            emit(b[0],j,'stall',d,pause+dt);flat=null;continue;
          }
          flat=null;
        }
      }else flat=null;
      // A point that departs from its neighbours then returns. Search short multi-frame pulses too.
      let pulse=null;
      for(let k=i+1;k<samples.length;k++){
        const f=samples[k];
        if(ps[k]!==j||!settled(f,j)||!gap(samples[k-1],f)||f[0]-b[0]>90)break;
        const alpha=dt/(f[0]-a[0]),ex=[b[1]-(a[1]+(f[1]-a[1])*alpha),b[2]-(a[2]+(f[2]-a[2])*alpha)];
        if(norm(ex)>=Math.max(floor*2,.03)&&norm(diff(f,a))<=Math.max(floor*2,norm(ex)*.45)&&step>=Math.max(floor,.02)){
          pulse={v:ex,span:f[0]-a[0]};break;
        }
      }
      if(pulse){emit(b[0],j,'pulse',pulse.v,pulse.span);continue}
      if(p.key==='rest'){
        const v=[b[1]-baselines[j][0],b[2]-baselines[j][1]];
        if(norm(v)>=Math.max(.025,floor*2)&&step>=Math.max(.012,floor*.7))emit(b[0],j,'rest',v,dt);
      }else{
        const cross=p.key==='horizontal'?Math.abs(d[1]):p.key==='vertical'?Math.abs(d[0]):0;
        if(cross>=Math.max(.025,floor*1.5,dt*.0014))emit(b[0],j,'side',d,dt);
        else if(step>=Math.max(.045,floor*2,dt*.0032))emit(b[0],j,'jump',d,dt);
      }
    }
    const coverage=phases.map((p,j)=>{
      const r=ranges[j],spanX=counts[j]?r[1]-r[0]:0,spanY=counts[j]?r[3]-r[2]:0;
      const sufficient=counts[j]>=25&&covered[j]>=(p.to-p.from-1.5)*1000*.8&&(p.key==='horizontal'?spanX>=.15:p.key==='vertical'?spanY>=.15:p.key==='hold'?norm(baselines[j])>=.10:true);
      return {phase:j,samples:counts[j],coveredMs:covered[j],spanX,spanY,sufficient};
    });
    const phaseStats=phases.map((p,j)=>{
      const rows=samples.filter((s,i)=>ps[i]===j&&settled(s,j)),base=baselines[j];
      if(!rows.length)return null;
      const deviations=rows.map(s=>Math.hypot(s[1]-base[0],s[2]-base[1]));
      return {meanPosition:base,offset:norm(base),scatter95:quant(deviations,.95),
        cross95:p.key==='horizontal'?quant(rows.map(s=>Math.abs(s[2]-base[1])),.95):p.key==='vertical'?quant(rows.map(s=>Math.abs(s[1]-base[0])),.95):null,
        minNonzero:rows.reduce((m,s)=>{const r=Math.hypot(s[1],s[2]);return r>0&&(m===null||r<m)?r:m},null)};
    });
    const centerChange=phaseStats[0]&&phaseStats[4]?norm([baselines[4][0]-baselines[0][0],baselines[4][1]-baselines[0][1]]):null;
    return {events:groups,noise,floor,peakStep,restMax:rest.length?rest.reduce((m,s)=>Math.max(m,Math.hypot(s[1],s[2])),0):null,validCount,usable,maxGap,gaps,coverage,phaseStats,centerChange};
  }
  return {phases,phaseAt,analyze};
});
