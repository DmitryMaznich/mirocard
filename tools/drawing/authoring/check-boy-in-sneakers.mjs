/* global document, DOMPoint */
// Video-order, single-highlight, skin coverage and white-shoe-detail checks.
import{readFile}from'node:fs/promises';import assert from'node:assert/strict';import{chromium}from'@playwright/test';
const lesson=JSON.parse(await readFile('tools/drawing/lessons/boy_in_sneakers.json','utf8'));
const arity={M:2,L:2,C:6,Q:4,Z:0};
const checkPath=d=>{for(const [,cmd,args]of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)){assert(Object.hasOwn(arity,cmd),'Unsupported '+cmd);const n=(args.match(/-?\d*\.?\d+/g)??[]).length;assert(arity[cmd]?n>=arity[cmd]&&n%arity[cmd]===0:n===0,'Incomplete '+cmd+': '+d);}};
for(const s of lesson.steps){for(const p of s.paths??[])checkPath(typeof p==='string'?p:p.d);if(s.d)checkPath(s.d);if(s.clip)checkPath(s.clip);for(const r of s.regions??[]){checkPath(r.d);if(r.clip)checkPath(r.clip);}}
assert.deepEqual(lesson.palette,['black','pink','brown','light_blue','blue','red']);assert.equal(lesson.steps.length,29);
assert.deepEqual(lesson.steps.slice(0,5).map(s=>s.part),['face-lower','right-ear','left-ear','hair-lower','hair-upper']);
const shortsIndex=lesson.steps.findIndex(s=>s.part==='shorts');
assert.deepEqual(lesson.steps.slice(shortsIndex,shortsIndex+4).map(s=>s.part),['shorts','shorts-seam','pockets','shorts-hems']);
assert(lesson.steps.findIndex(s=>s.part==='legs')>shortsIndex+3);
assert(lesson.steps.findIndex(s=>s.part==='shoes')>lesson.steps.findIndex(s=>s.part==='legs'));
assert.equal(lesson.finale.mouth.maxScale,1.28);
assert.equal(lesson.steps[9].kind,'color');assert.equal(lesson.steps[9].part,'eyes');assert.equal(lesson.finale.type,'boy-smile');
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
try{const page=await b.newPage();await page.setContent('<svg xmlns="http://www.w3.org/2000/svg"></svg>');const report=await page.evaluate(lesson=>{
 const svg=document.querySelector('svg'),path=(d,rule='evenodd')=>{const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',d);p.setAttribute('fill-rule',rule);p.setAttribute('stroke','#000');p.setAttribute('stroke-width','.6');svg.append(p);return p;};
 const shapes=lesson.steps.filter(s=>s.kind==='stroke'),colors=lesson.steps.filter(s=>s.kind==='color');
 const lowerFace=path(shapes.find(s=>s.part==='face-lower').paths[0]);
 const ends=[lowerFace.getPointAtLength(0),lowerFace.getPointAtLength(lowerFace.getTotalLength())];
 const ears=['left-ear','right-ear'].map(part=>path(shapes.find(s=>s.part===part).paths[0]));
 for(let i=0;i<2;i++){const start=ears[i].getPointAtLength(0),end=ears[i].getPointAtLength(ears[i].getTotalLength());if(Math.hypot(start.x-ends[i].x,start.y-ends[i].y)>.02||!lowerFace.isPointInStroke(end))throw Error('Ear is not attached to the lower face arc: '+i);}
 const hairOuter=path(shapes.find(s=>s.part==='hair-upper').paths[0]);for(const at of[0,hairOuter.getTotalLength()])if(!ears.some(ear=>ear.isPointInStroke(hairOuter.getPointAtLength(at))))throw Error('Hair misses its ear attachment');
 const eyeStep=shapes.find(s=>s.part==='eyes'),eyeColor=colors.find(s=>s.part==='eyes');if(eyeStep.paths.length!==2)throw Error('No separate highlight contours or extra circles');
 for(const part of['eye-left','eye-right']){const r=eyeColor.regions.find(r=>r.part===part),components=r.d.match(/M[^M]+/g);if(components.length!==2)throw Error('Exactly one upper highlight');
  const outline=path(r.clip),paint=path(r.d),outer=path(eyeStep.paths.find(p=>p.part===part).d),light=path(components[1]),box=light.getBBox(),centre=new DOMPoint(box.x+box.width/2,box.y+box.height/2);if(centre.y>=outline.getBBox().y+outline.getBBox().height/2||!outline.isPointInFill(centre)||paint.isPointInFill(centre))throw Error('Highlight must remain white at the top');
  const ob=outer.getBBox(),ib=outline.getBBox();if(Math.abs(ob.width-ib.width-8)>.02||Math.abs(ob.height-ib.height-8)>.02)throw Error('Black eye shading needs a narrow white rim');
  const ring=new DOMPoint(ob.x+ob.width/2+ib.width/2+1,ob.y+ob.height/2);if(!outer.isPointInFill(ring)||outline.isPointInFill(ring))throw Error('White eye rim is missing');
 }
 const mouth=shapes.find(s=>s.part==='mouth').paths.map(d=>path(d));for(const at of[0,mouth[1].getTotalLength()])if(!mouth[0].isPointInStroke(mouth[1].getPointAtLength(at)))throw Error('Smile lower curve must join upper curve');
 if(mouth[1].getBBox().x-mouth[0].getBBox().x<5)throw Error('Original smile has a short left overhang');
 const skin=colors.find(s=>s.tool==='pink');if(!skin||skin.regions.length!==8||skin.opacity!==.25)throw Error('Colour all exposed skin');
 for(const [part,x,y]of[['skin-face',337,580],['skin-arm-left',257,795],['skin-arm-right',442,782],['skin-leg-left',312,976],['skin-leg-right',421,969]])if(!path(skin.regions.find(r=>r.part===part).d).isPointInFill(new DOMPoint(x,y)))throw Error('Missing skin colour: '+part);
 let whiteSamples=0,boundarySamples=0;
 for(const r of colors.find(s=>s.tool==='red').regions){const paint=path(r.d),clip=path(r.clip),whiteParts=r.d.match(/M[^M]+/g).slice(1);if(whiteParts.length!==3)throw Error('Each shoe needs a toe cap and two white lace ribbons');
  for(const d of whiteParts){const p=path(d),len=p.getTotalLength();for(let i=0;i<=400;i++){const pt=p.getPointAtLength(len*i/400);boundarySamples++;if(!clip.isPointInFill(pt)&&!clip.isPointInStroke(pt))throw Error('White shoe contour outside shoe');}
   const b=p.getBBox();for(let x=b.x+.7;x<b.x+b.width;x+=1.3)for(let y=b.y+.7;y<b.y+b.height;y+=1.3){const pt=new DOMPoint(x,y);if(p.isPointInFill(pt)&&clip.isPointInFill(pt)&&!p.isPointInStroke(pt)){whiteSamples++;if(paint.isPointInFill(pt))throw Error('Overlapping holes colour a white detail red');}}
  }
 }
 const[vx,vy,vw,vh]=lesson.viewBox.split(/\s+/).map(Number);for(const s of shapes)for(const item of s.paths){const p=path(typeof item==='string'?item:item.d),b=p.getBBox();if(b.x<vx||b.y<vy||b.x+b.width>vx+vw||b.y+b.height>vy+vh)throw Error('Cropped '+s.part);}
 return{earsOnArcEnds:2,eyeInset:4,shortsCompletedFirst:true,firstPhases:lesson.steps.slice(0,5).map(s=>s.part),highlightsPerEye:1,skinParts:8,whiteSamples,boundarySamples};
},lesson);console.log('PASS revised boy geometry',JSON.stringify(report));}finally{await b.close();}
