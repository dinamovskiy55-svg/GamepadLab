const assert=require('node:assert/strict');
const {analyze}=require('../anomaly.js');
function trace(dt=1000/60){
  const samples=[];
  for(let t=0;t<60000;t+=dt){
    let x=0,y=0;
    if(t>=10000&&t<25000)x=.32*Math.sin((t-10000)/1500);
    if(t>=25000&&t<40000)y=.32*Math.sin((t-25000)/1500);
    if(t>=40000&&t<50000)x=.3;
    samples.push([t,x,y]);
  }
  return samples;
}
const nearest=(s,t)=>s.reduce((best,row,i)=>Math.abs(row[0]-t)<Math.abs(s[best][0]-t)?i:best,0);
function mutate(t,fn,dt){let s=trace(dt);fn(s,nearest(s,t));return analyze(s)}
assert.equal(analyze(trace()).events.length,0,'smooth guided motion');
assert.equal(analyze(trace(1000/30)).events.length,0,'smooth 30 Hz');
assert.equal(analyze(trace(1000/120)).events.length,0,'smooth 120 Hz');
let a=mutate(15000,(s,i)=>s[i][2]=.12);
assert.equal(a.events.length,1);assert.equal(a.events[0].kind,'pulse');assert(a.events[0].dy>.11);
a=mutate(35000,(s,i)=>{for(let k=i;k<i+3;k++)s[k][1]=-.18});
assert.equal(a.events.length,1);assert(a.events[0].dx<-.17);
a=mutate(15000,(s,i)=>{for(let k=i;k<s.length&&s[k][0]<25000;k++)s[k][2]=.09});
assert.equal(a.events.length,1);assert.equal(a.events[0].kind,'side');
a=mutate(6000,(s,i)=>s[i][1]=.08);assert.equal(a.events.length,1);assert.equal(a.events[0].phase,0);
a=mutate(45000,(s,i)=>s[i][1]=0);assert.equal(a.events.length,1);assert(a.events[0].dx<-.25);
a=mutate(25000,(s,i)=>s[i][1]=.7);assert.equal(a.events.length,0,'transition excluded');
a=mutate(16000,(s,i)=>{s.splice(i,12);});assert.equal(a.events.length,0);assert.equal(a.gaps,1);
a=mutate(16000,(s,i)=>{s[i][1]=null;s[i][2]=null});assert.equal(a.events.length,0);
a=analyze(trace().filter(s=>s[0]<9000));assert(a.coverage.slice(1).every(p=>!p.sufficient));
a=analyze(trace().map(s=>[s[0],.004*Math.sin(s[0]),.004*Math.cos(s[0])]));assert.equal(a.events.length,0);assert(!a.coverage[1].sufficient&&!a.coverage[2].sufficient);
console.log('13 synthetic scenario checks passed');
a=mutate(14000,(s,i)=>{for(let k=i;k<i+15;k++)s[k][1]=s[i-1][1]});
assert(a.events.some(e=>e.kind==='stall'),'plateau followed by jump');
a=analyze(trace().map(s=>s[0]>51000?[s[0],.06,.02]:s));
assert(a.centerChange>.06);assert(a.phaseStats[4].offset>.06);
a=analyze(trace().map(s=>s[0]>41000&&s[0]<49000?[s[0],.3+.04*Math.sin(s[0]/100),0]:s));
assert(a.phaseStats[3].scatter95>.03);
console.log('Additional plateau, recentering and steady-hold checks passed');
