const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
const noop=()=>{},ctx=new Proxy({}, {get:(o,k)=>k in o?o[k]:noop});
class Element{
  constructor(){this.children=[];this.style={};this.dataset={};this.classList={toggle:noop,add:noop,remove:noop,contains:()=>false};this.textContent='';this.value='';this.disabled=false;this.hidden=false}
  replaceChildren(){this.children=[]} append(...c){this.children.push(...c)} get lastChild(){return this.children.at(-1)} getContext(){return ctx}
  setAttribute(){} scrollIntoView(){} focus(){env.document.activeElement=this} click(){if(!this.disabled)this.onclick?.()} getClientRects(){return [1]} closest(){return null}
}
const els=Object.fromEntries(ids.map(i=>[i,new Element()]));
Object.assign(els.dz,{value:'3'});els.outer.value='100';els.power.value='1.5';els.shape.value='power';els.anomalyStick.value='right';els.recDuration.value='30';
const pad={id:'GameSir mock',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
let now=100,next,download,visibility;
const env={console,document:{getElementById:i=>els[i],querySelectorAll:()=>[els.padNav,els.anomalyQuick,els.anomalyStart,els.anomalyArm,els.anomalyStop,els.anomalySave],createElement:()=>new Element(),body:new Element(),hasFocus:()=>true,addEventListener:(name,f)=>{if(name==='visibilitychange')visibility=f}},
 navigator:{getGamepads:()=>[pad],userAgent:'Xbox',clipboard:{writeText:async()=>{}}},window:{isSecureContext:true,addEventListener:noop},localStorage:{getItem:()=>null,setItem:noop},performance:{now:()=>now},requestAnimationFrame:f=>{next=f},StickAnomalies:require('../anomaly.js'),URL:{createObjectURL:blob=>{download=blob;return 'blob:test'},revokeObjectURL:noop},Blob,setTimeout:noop};
vm.createContext(env);vm.runInContext(html.split('<script>\n')[1].split('</script>')[0],env);
function tick(t,x=0,y=0){now=t;pad.axes=[0,0,x,y];next(t)}
tick(100);els.anomalyStart.click();assert(els.anomalyStart.disabled);
for(let i=1;i<=3600;i++){const t=i*1000/60;let x=0,y=0;if(t>=10000&&t<25000)x=.32*Math.sin((t-10000)/1500);if(t>=25000&&t<40000)y=.32*Math.sin((t-25000)/1500);if(t>=40000&&t<50000)x=.3;if(i===900)y=.15;tick(100+t,x,y)}
assert.equal(els.anomalyCount.textContent,'1');assert(els.anomalySummary.textContent.includes('скачок с возвратом'));assert(!els.anomalySave.disabled);els.anomalySave.click();assert(download instanceof Blob);
els.anomalyStart.click();tick(60200);pad.connected=false;tick(60220);assert(els.anomalyStatus.textContent.includes('Прервано'));
pad.connected=true;tick(60240);els.anomalyStart.click();env.document.hidden=true;visibility();assert(els.anomalyStatus.textContent.includes('вкладка скрыта'));env.document.hidden=false;
els.demo.click();tick(60300);els.anomalyStart.click();assert(els.anomalyStatus.textContent.includes('Выйди из демо'));
els.demo.click();tick(60320);els.recStart.click();assert(els.recStart.disabled);tick(60360);els.recStop.click();assert(!els.recSave.disabled);
console.log('UI mock: guided recording, graph, JSON, disconnect, hidden tab, demo, existing recorder passed');

// Test Xbox Edge: prepare in ordinary browser mode, API unavailable until game mode.
pad.connected=false;tick(60400);els.anomalyQuick.click();
assert(els.anomalyStart.disabled&&els.anomalyStatus.textContent.includes('Включи'));
tick(60420);assert(els.anomalyStatus.textContent.includes('Ожидаю'));
pad.connected=true;pad.buttons[0].pressed=true;tick(60440);
assert(els.anomalyStatus.textContent.includes('Отпусти'));
pad.buttons[0].pressed=false;tick(60460);
pad.buttons[0].pressed=true;tick(60480);assert(els.anomalyStatus.textContent.includes('Старт через'));
pad.buttons[0].pressed=false;tick(60500);
tick(63500);assert(els.anomalyStop.disabled===false);
tick(64500);pad.buttons[0].pressed=true;tick(64520);assert(els.anomalyStatus.textContent.includes('Остановлено кнопкой A'));
pad.buttons[0].pressed=false;tick(64540);
// Native navigation with D-pad selection and a fresh A press.
els.padNav.focus();pad.buttons[13].pressed=true;tick(64560);
assert.equal(env.document.activeElement,els.anomalyQuick);
pad.buttons[13].pressed=false;tick(64580);pad.buttons[0].pressed=true;tick(64600);
assert(els.anomalyStart.disabled);pad.buttons[0].pressed=false;tick(64620);
els.anomalyArm.click();assert(!els.anomalyStart.disabled);
console.log('Xbox navigation mock: API unavailable, arm, gamepad detection, A countdown, stop, D-pad focus and A activation passed');
