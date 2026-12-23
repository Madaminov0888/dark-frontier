// Dark Frontier sound: music and effects. No dependencies.
// Sound.init({base:'sound/'}) once, then Sound.music('town') and Sound.fx('shot').
// Browsers allow sound only after a tap. Music asked for before that starts on the first tap; effects are skipped.
(()=>{
const KEY='df-sound',DEF={music:.35,effects:.55,muted:false};
const LEN={town:2171076/44100,table:2565818/44100};
let base='sound/',ctx,bus={},buf={},want=null,playing=null,set={...DEF},wake=[];
try{Object.assign(set,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch{}
const load=n=>buf[n]??=fetch(base+n+'.mp3').then(r=>{if(!r.ok)throw new Error(n);return r.arrayBuffer()}).then(b=>new Promise((y,x)=>ctx.decodeAudioData(b,y,x))).catch(e=>{delete buf[n];throw e});
const ramp=(p,v,s=.15)=>{const t=ctx.currentTime;p.cancelScheduledValues(t);p.setTargetAtTime(v,t,s/3)};
function levels(){if(!ctx)return;ramp(bus.all.gain,set.muted?0:1);for(const k of['music','effects'])ramp(bus[k].gain,set[k])}
function open(){
 if(ctx){if(ctx.state!=='running'&&!document.hidden)ctx.resume();return}
 const C=window.AudioContext||window.webkitAudioContext;if(!C)return;ctx=new C();
 const gain=(to,v)=>{const n=ctx.createGain();n.gain.value=v;n.connect(to);return n};
 // A soft limiter, so sounds that land together never jump out.
 const lim=ctx.createDynamicsCompressor();lim.threshold.value=-16;lim.knee.value=8;lim.ratio.value=8;lim.attack.value=.003;lim.release.value=.2;
 // Browsers add about 8 dB of make-up gain to this node, so it is taken off again here.
 bus.out=gain(ctx.destination,.4);lim.connect(bus.out);
 bus.all=gain(lim,set.muted?0:1);bus.music=gain(bus.all,set.music);bus.effects=gain(bus.all,set.effects);
 ctx.resume();if(want)start(want);wake.splice(0).forEach(f=>f())}
function fade(p){if(p?.g){ramp(p.g.gain,0,1.2);p.s.stop(ctx.currentTime+2)}}
function start(n){
 if(playing?.n===n)return;fade(playing);const me=playing={n};
 load('music-'+n).then(b=>{if(playing!==me)return;const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;s.loop=true;
  // The file repeats its own start and end, so any window of exactly one loop length joins without a click.
  s.loopStart=.3;s.loopEnd=.3+LEN[n];g.gain.value=0;s.connect(g);g.connect(bus.music);s.start(0,.3);ramp(g.gain,1,2);me.s=s;me.g=g}).catch(()=>{if(playing===me)playing=null})}
// An effect that took over 1.2 s to arrive is dropped rather than played late.
async function play(n,delay){
 const asked=ctx.currentTime,b=await load(n);if(ctx.currentTime-asked>1.2)return;
 const s=ctx.createBufferSource();s.buffer=b;s.connect(bus.effects);s.start(Math.max(ctx.currentTime,asked+delay))}
const on=()=>ctx&&ctx.state==='running'&&!set.muted;
window.Sound={
 init(o={}){if(o.base)base=o.base;for(const e of['pointerup','touchend','click','keydown'])document.addEventListener(e,open,{capture:true,passive:true});
  document.addEventListener('visibilitychange',()=>{if(ctx)document.hidden?ctx.suspend():ctx.resume()})},
 // 'town' for menu, lobby and results. 'table' for the match. null fades out.
 music(n){want=n;if(!ctx)return;if(n)start(n);else{fade(playing);playing=null}},
 fx(n,delay=0){if(on()&&set.effects>0)play('fx-'+n,delay).catch(()=>{})},
 // Fetch what a match needs before it starts, so the first shot is on time.
 warm(){const go=()=>{for(const n of['shot','miss','hit','dodge','card','draw','gear','heal','tick','turn','out','heart','bell'])load('fx-'+n).catch(()=>{})};ctx?go():wake.push(go)},
 set(o){Object.assign(set,o);try{localStorage.setItem(KEY,JSON.stringify(set))}catch{}levels()},
 get settings(){return{...set}},defaults:{...DEF},get ready(){return!!ctx&&ctx.state==='running'},get context(){return ctx},get bus(){return bus}};
})();
