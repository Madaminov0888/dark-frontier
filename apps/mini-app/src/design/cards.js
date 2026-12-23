// Draws every whole card on one shared frame (600x840, 5:7): playing cards, character cards and the card back.
// Art and frame come from assets-manifest.json and names from the edition in use, so both can be swapped without touching this file.
window.Cards=(()=>{
const W=600,H=840,INK='#140d0d',BONE='#F0DDC0',RED='#8C3029',DUST='#D1A477',BLUE='#2C5C8C',NAVY='#17324f',SKY='#4F8FC4',MOSS='#4E6B2F',PINE='#26381C',LEAF='#8DB255',TITLE='"Rye","Rockwell",Georgia,serif',BODY='"Alegreya Sans","Gill Sans","Trebuchet MS",sans-serif';
const RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K'],SUITS='SHDC';
let art={},all,frame,blueFrame,greenFrame,backUrl,path,cache=new Map();
const make=(w=W,h=H)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
function ink(g,p,w,color){g.strokeStyle=color;g.lineJoin='round';g.lineWidth=w;g.stroke(p);g.save();g.translate(2,-1);g.lineWidth=w*.45;g.globalAlpha*=.6;g.stroke(p);g.restore()}
const box=(x,y,w,h,r)=>{const p=new Path2D();p.roundRect(x,y,w,h,r);return p};
const torn=(x,y,w,h)=>{const p=new Path2D();[[0,.1],[.3,0],[.62,.07],[.985,0],[1,.55],[.98,.95],[.6,1],[.28,.94],[.01,1]].forEach(([a,b],i)=>p[i?'lineTo':'moveTo'](x+a*w,y+b*h));p.closePath();return p};
const SHAPE={H:'M0 9C-3 3-10-1-10-6C-10-11-3-12 0-6C3-12 10-11 10-6C10-1 3 3 0 9Z',D:'M0-11L8 0L0 11L-8 0Z',S:'M0-11C3-5 10-2 10 4C10 9 4 9 1.500 5.500L4 11H-4L-1.500 5.500C-4 9-10 9-10 4C-10-2-3-5 0-11Z',C:'M-2 4C-5 8-11 6-11 1C-11-3-7-5-4.500-3.500C-7-7-4-11 0-11C4-11 7-7 4.500-3.500C7-5 11-3 11 1C11 6 5 8 2 4L4 11H-4Z'};
function suit(g,s,x,y,k,color){g.save();g.translate(x,y);g.scale(k,k);g.fillStyle=color;g.fill(new Path2D(SHAPE[s]));g.restore()}
// Beta only: a picture that did not load leaves its place empty instead of stopping the game.
const cover=(g,im,x,y,w,h,fy=.5)=>{if(!im)return;const k=Math.max(w/im.width,h/im.height);g.drawImage(im,x+(w-im.width*k)/2,y+(h-im.height*k)*fy,im.width*k,im.height*k)};
// The ribbon is redrawn over the frame's own, so its lines hug the edges and leave the middle clear for the name
function ribbon(g,name,gear){const p=new Path2D('M70 480Q300 464 530 480L526 572Q300 556 74 572Z'),f=g.createLinearGradient(70,0,530,0);for(const[a,c]of gear===2?[[0,PINE],[.25,MOSS],[.75,MOSS],[1,PINE]]:gear?[[0,NAVY],[.25,BLUE],[.75,BLUE],[1,NAVY]]:[[0,'#5a211e'],[.25,RED],[.75,'#93342c'],[1,'#5a211e']])f.addColorStop(a,c);g.fillStyle=f;g.fill(p);ink(g,p,6,INK);
 g.globalAlpha=.8;g.strokeStyle=DUST;g.lineWidth=2.5;for(const y of[489,563]){g.beginPath();g.moveTo(84,y);g.quadraticCurveTo(300,y-16,516,y);g.stroke()}g.globalAlpha=1;
 let s=64;do g.font=`${s}px ${TITLE}`;while(g.measureText(name).width>424&&(s-=2)>36);g.textAlign='center';g.textBaseline='alphabetic';const y=517+g.measureText('Hx').actualBoundingBoxAscent/2;g.fillStyle=INK;g.fillText(name,302,y+3);g.fillStyle=BONE;g.fillText(name,300,y)}
function seal(g,rank,s,ring='#C65B35'){const x=92,y=s?104:94,a=s?64:50,b=s?80:50;g.beginPath();for(let i=0;i<=72;i++){const t=i/72*Math.PI*2,q=1+.06*Math.cos(t*14);g.lineTo(x+Math.cos(t)*(a+9)*q,y+Math.sin(t)*(b+9)*q)}g.closePath();g.fillStyle=ring;g.fill();g.lineWidth=5;g.strokeStyle=INK;g.stroke();g.beginPath();g.ellipse(x,y,a-4,b-4,0,0,7);g.fillStyle='#1d1313';g.fill();
 const c=s==='H'||s==='D'?'#F0874E':BONE;g.fillStyle=c;g.textAlign='center';g.textBaseline='middle';g.font=`${s?(rank==='10'?60:70):58}px ${TITLE}`;g.fillText(rank,x,s?y-24:y+4,94);if(s)suit(g,s,x,y+38,2.5,c)}
function words(g,text,x,y,w,size,lead,weight=500){let s=size,l;for(;;){g.font=`${weight} ${s}px ${BODY}`;l=[''];for(const t of text.split(' ')){const n=l.at(-1)?l.at(-1)+' '+t:t;if(g.measureText(n).width>w&&l.at(-1))l.push(t);else l[l.length-1]=n}if(l.length*s*lead<=(weight>500?196:160)||s<24)break;s-=2}g.fillStyle=INK;g.textAlign='center';g.textBaseline='middle';l.forEach((t,i)=>g.fillText(t,x,y+(i-(l.length-1)/2)*s*lead))}
// Gear (weapons and passives) uses the same frame with every red line turned blue, plus a blue line around each corner
// Gear that waits for a later turn is green instead
function gearFrame(line,[kr,kg,kb]){const[c,g]=make();g.drawImage(frame,0,0,W,H);const d=g.getImageData(0,0,W,H),p=d.data;for(let i=0;i<p.length;i+=4){const r=p[i],k=Math.min(1,Math.max(0,((r+8)/(p[i+1]+8)-1.45)/.5));if(k){p[i]+=(r*kr-r)*k;p[i+1]+=(r*kg-p[i+1])*k;p[i+2]+=(r*kb-p[i+2])*k}}g.putImageData(d,0,0);
 for(const[a,b]of[[1,1],[-1,1],[1,-1],[-1,-1]]){g.save();g.translate(W/2,H/2);g.scale(a,b);const q=new Path2D('M116-388L254-389L271-372L270-226');ink(g,q,17,INK);ink(g,q,10,line);g.restore()}
 return c}
function base(im,fy,gear){const[c,g]=make();g.save();g.beginPath();g.rect(66,66,468,424);g.clip();cover(g,im,66,66,468,424,fy);g.restore();g.drawImage(gear===2?greenFrame:gear?blueFrame:frame,0,0);
 // Plain paper over the frame's middle divider, so words have the whole panel
 g.save();g.translate(300,680);g.scale(1,.42);const p=g.createRadialGradient(0,0,60,0,0,215);p.addColorStop(0,'#CDA97D');p.addColorStop(.85,'#CDA97D');p.addColorStop(1,'#CDA97D00');g.fillStyle=p;g.fillRect(-220,-220,440,440);g.restore();return[c,g]}
// In the hand: one short effect in big letters. Opened up: the full rules text.
function front(id,pip,full,plain){const d=DATA.cards[id],gear=d.later?2:d.gear?1:0,[c,g]=base(art[path(id)],.5,gear),ring=gear===2?LEAF:gear?SKY:undefined;ribbon(g,d.name,gear);if(!plain)seal(g,pip.slice(0,-1),pip.slice(-1),ring);else seal(g,'✦','',ring);if(full){words(g,d.text,300,657,436,36,1.06);g.font=`700 28px ${BODY}`;g.fillStyle=gear===2?MOSS:gear?BLUE:RED;g.fillText(d.kind,300,757)}else words(g,d.short,300,674,420,74,.96,700);return c}
function person(k){const d=DATA.characters[k],[c,g]=base(art['who-'+k],.42);ribbon(g,d.name);seal(g,String(d.health));words(g,d.text,300,674,430,37,1.12);return c}
// Head and shoulders of a rider against the low sun, standing on the middle line
function rider(g,R){const sky=g.createLinearGradient(0,-R,0,0);sky.addColorStop(0,RED);sky.addColorStop(1,'#C65B35');g.fillStyle=sky;g.fillRect(-R,-R,R*2,R);g.fillStyle='#F0A24E';g.beginPath();g.arc(0,-38,62,0,7);g.fill();
 g.fillStyle=INK;g.fill(new Path2D('M-84 2C-78-22-50-26-24-32L-16-44C-22-52-22-60-20-68L-58-70C-62-74-52-78-34-79C-30-96-22-106-8-102C-2-100 4-100 10-103C22-106 30-94 34-79C52-79 62-75 58-70L20-68C22-60 22-52 16-44L24-32C50-26 78-22 84 2Z'));
 g.strokeStyle='#C65B35';g.lineWidth=3;g.stroke(new Path2D('M-52-71L-20-73M-29-80C-26-92-20-99-11-98M-70-10C-62-17-48-20-30-25M-62-3C-54-10-44-13-30-16M-14-58L-13-48'));
 g.fillStyle=BONE;g.fill(new Path2D('M-12-61L-4-59L-11-57ZM12-61L4-59L11-57Z'));g.fillStyle=RED;g.fill(new Path2D('M-20-40L0-32L20-40L25-30L4-12L-6-14L-25-30Z'))}
function back(){const[c,g]=make();
 // The frame's clean top right quarter, mirrored to all four corners
 for(const[a,b]of[[1,1],[-1,1],[1,-1],[-1,-1]]){g.save();g.translate(W/2,H/2);g.scale(a,b);g.drawImage(frame,300,0,300,420,0,-420,300,420);g.restore()}
 const f=box(72,72,W-144,H-144,12);g.save();g.clip(f);const r=g.createRadialGradient(W/2,H/2,60,W/2,H/2,460);r.addColorStop(0,'#A8432F');r.addColorStop(1,'#4d1c1a');g.fillStyle=r;g.fillRect(0,0,W,H);
 g.strokeStyle='#2a1312';g.lineWidth=7;for(let i=-H;i<W+H;i+=60){g.beginPath();g.moveTo(i,0);g.lineTo(i+H,H);g.moveTo(i,0);g.lineTo(i-H,H);g.stroke()}
 g.fillStyle=DUST;for(let y=0,n=0;y<=H;y+=30,n++)for(let x=n%2?30:0;x<=W;x+=60){g.beginPath();g.moveTo(x,y-8);g.lineTo(x+7,y);g.lineTo(x,y+8);g.lineTo(x-7,y);g.fill()}
 g.fillStyle=INK;g.globalAlpha=.3;for(let y=0;y<H;y+=7)for(let x=(y/7%2)*3.5;x<W;x+=7){const e=Math.hypot((x-W/2)/W,(y-H/2)/H)*2;if(e>.6){g.beginPath();g.arc(x,y,Math.min(2.6,(e-.5)*3.4),0,7);g.fill()}}g.globalAlpha=1;g.restore();ink(g,f,8,INK);
 // Two riders, one for each side of the table
 const R=112;g.translate(W/2,H/2);g.save();g.scale(1.5,1.5);g.fillStyle=INK;g.beginPath();for(let i=0;i<40;i++){const a=i/40*Math.PI*2,q=i%2?R+13:R+27;g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}g.fill();g.fillStyle=DUST;g.beginPath();g.arc(0,0,R+8,0,7);g.fill();
 for(const t of[0,Math.PI]){g.save();g.rotate(t);g.beginPath();g.arc(0,0,R,Math.PI,0);g.closePath();g.clip();rider(g,R);g.restore()}
 g.strokeStyle=INK;g.lineWidth=6;g.beginPath();g.arc(0,0,R,0,7);g.stroke();g.strokeStyle=DUST;g.lineWidth=5;g.beginPath();g.moveTo(-R,0);g.lineTo(R,0);g.stroke();g.restore();
 for(const t of[0,Math.PI]){g.save();g.rotate(t);g.translate(0,-280);g.fillStyle=INK;g.fill(torn(-92,-34,184,68));['S','H','C'].forEach((s,i)=>suit(g,s,(i-1)*50,0,1.9,'#F0A24E'));g.restore()}
 return c}
const kept=(k,f)=>{if(!cache.has(k))cache.set(k,f());return cache.get(k)};
const key=(id,pip)=>DATA.cards[id].name+id+pip;
// Halved step by step, so small copies stay sharp
const shrink=(c,w)=>{let s=c;while(s.width/2>w){const[a,g]=make(s.width/2,s.height/2);g.imageSmoothingQuality='high';g.drawImage(s,0,0,a.width,a.height);s=a}const[b,q]=make(w,Math.round(w*1.4));q.imageSmoothingQuality='high';q.drawImage(s,0,0,b.width,b.height);return b};
const link=c=>c.toDataURL('image/webp',.9);
return{
 pip(used=[]){const left=RANKS.flatMap(r=>[...SUITS].map(s=>r+s)).filter(p=>!used.includes(p));return left[Math.floor(Math.random()*left.length)]||'AS'},
 // pick(id) names the picture for a card in the edition in use
 async init(A,pick){path=pick;all=A;const get=async p=>{const i=new Image();i.src=p;await i.decode();return i};
  await Promise.race([Promise.all([document.fonts.load('40px Rye'),document.fonts.load('700 40px "Alegreya Sans"'),document.fonts.load('500 40px "Alegreya Sans"')]).catch(()=>{}),new Promise(r=>setTimeout(r,2500))]);
  await Promise.all([...Object.keys(A).filter(k=>/^(card|who)-/.test(k)&&k!=='card-back'&&k!=='card-frame'&&!A[k].lazy).map(async k=>art[k]=await get(A[k].path)),get(A['card-frame'].path).then(i=>frame=i)]);
  blueFrame=gearFrame(SKY,[.31,.66,1]);greenFrame=gearFrame(LEAF,[.5,.78,.32]);
  const b=back();cache.set('back-small',shrink(b,124));cache.set('back-large',shrink(b,300));backUrl=link(shrink(b,300))},
 // Art that only the info book needs
 load:()=>Promise.all(Object.keys(all).filter(k=>all[k].lazy&&!art[k]).map(async k=>{const i=new Image();i.src=all[k].path;await i.decode();art[k]=i})),
 get backUrl(){return backUrl},
 url:(id,pip)=>kept('u'+key(id,pip),()=>link(shrink(front(id,pip),360))),
 // Beta only: character portraits are large, so each one loads when a match needs it.
 add:async(k,p)=>{if(art['who-'+k])return;const i=new Image();i.src=p;await i.decode();art['who-'+k]=i},
 // Beta only: the same for the cards of an expansion.
 addCard:async(id,p)=>{if(art[path(id)])return;const i=new Image();i.src=p;await i.decode();art[path(id)]=i},
 whole:(id,pip,plain)=>kept((plain?'b':'w')+key(id,pip),()=>link(front(id,pip,true,plain))),
 person:k=>kept('p'+k+DATA.characters[k].name+DATA.characters[k].text,()=>link(person(k))),
 small:(id,pip)=>id?kept('s'+key(id,pip),()=>shrink(front(id,pip),124)):cache.get('back-small'),
 // Beta only: the same for the larger table on wide screens.
 large:(id,pip)=>id?kept('l'+key(id,pip),()=>shrink(front(id,pip),300)):cache.get('back-large')}})();
