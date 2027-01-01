import {exitItem} from './exitEngine';

// Cars seen from above, nose to the right, 100 units a cell. Decisions on the look — docs/games-exit.md.
const COLORS=['#ffd02e','#3f8cf0','#f0603f','#2fb89b','#9673e6','#f4f1e8','#f08fb0','#7cc9ef','#b9744f','#b9c2c9','#c43f63','#1f95a3','#d7a7f2'];
const GLASS='#1c2f42',rect=(x,y,w,h,r,f,o='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${o}/>`;
const wheels=xs=>xs.map(x=>rect(x,7,30,86,7,'#12171d')).join('');
const BODY='M26 13h122c34 0 46 14 46 37s-12 37-46 37H26C12 87 6 78 6 64V36c0-14 6-23 20-23z';
const lamps=L=>rect(L-13,20,8,15,4,'#fffbe0')+rect(L-13,65,8,15,4,'#fffbe0')+rect(5,21,6,14,3,'#a3202a')+rect(5,65,6,14,3,'#a3202a');
const glass='<path d="M119 23c15-2 24 0 27 4 6 10 6 36 0 46-3 4-12 6-27 4 5-14 5-40 0-54z" fill="'+GLASS+'"/><path d="M43 24c-9 0-15 1-17 5-4 9-4 33 0 42 2 4 8 5 17 5-4-14-4-38 0-52z" fill="'+GLASS+'"/>';
const sides='<path d="M52 20h60l-7 7H58zM52 80h60l-7-7H58z" fill="'+GLASS+'"/>';
const roof=rect(54,31,56,38,9,'#fff','fill-opacity=".28"');
const small={
 taxi:f=>wheels([32,136])+`<path d="${BODY}" fill="${f}"/>`+glass+sides+[0,1,2,3,4,5,6,7,8,9].map(i=>rect(58+(i%5)*10,40+(i/5|0)*10,10,10,0,(i%5+(i/5|0))%2?'#fff':'#17202b')).join(''),
 hatch:f=>wheels([32,136])+`<path d="${BODY}" fill="${f}"/>`+glass+sides+roof,
 cabrio:f=>wheels([32,136])+`<path d="${BODY}" fill="${f}"/><path d="M116 24c14-1 20 1 22 5 5 9 5 33 0 42-2 4-8 6-22 5 4-14 4-38 0-52z" fill="${GLASS}"/>`+rect(40,23,76,54,12,'#2a313a')+[28,52].map(y=>rect(76,y,24,20,6,'#e8d3b2')+rect(70,y,9,20,4,'#c9a979')+rect(48,y,18,20,6,'#e8d3b2')).join(''),
 pickup:f=>wheels([30,138])+`<path d="${BODY}" fill="${f}"/>`+rect(16,21,76,58,5,'#2a313a')+rect(24,28,28,26,3,'#c98d55')+rect(24,40,28,3,0,'#8f5f35')+rect(56,45,28,28,3,'#dba76d')+rect(69,45,3,28,0,'#a06d3e')+`<path d="M130 23c13-1 20 0 22 4 6 10 6 36 0 46-2 4-9 5-22 4 4-14 4-40 0-54z" fill="${GLASS}"/>`+rect(100,30,27,40,7,'#fff','fill-opacity=".28"'),
 van:f=>wheels([30,140])+rect(6,12,188,76,16,f)+`<path d="M158 20c15 0 20 1 23 6 4 9 4 39 0 48-3 5-8 6-23 6 3-14 3-46 0-60z" fill="${GLASS}"/>`+rect(22,24,118,52,6,'#fff','fill-opacity=".25"')+rect(52,24,5,52,0,f)+rect(100,24,5,52,0,f)};
// Рама и кабина — один силуэт одного цвета: с просветом грузовик читался как две машины (владелец, 2027-01-01).
const cab=f=>rect(190,10,104,80,18,f)+rect(6,10,220,80,9,f)+`<path d="M259 20c14 0 19 1 22 6 4 9 4 39 0 48-3 5-8 6-22 6 3-14 3-46 0-60z" fill="${GLASS}"/>`+rect(219,28,32,44,8,'#fff','fill-opacity=".28"');
const big={
 bus:f=>wheels([44,222])+rect(6,10,288,80,18,f)+`<path d="M267 18c12 0 16 2 18 7 3 9 3 41 0 50-2 5-6 7-18 7z" fill="${GLASS}"/>`+rect(20,15,240,7,3,GLASS)+rect(20,78,240,7,3,GLASS)+rect(34,31,54,38,8,'#fff','fill-opacity=".5"')+rect(112,31,54,38,8,'#fff','fill-opacity=".5"')+rect(190,31,54,38,8,'#fff','fill-opacity=".5"'),
 truck:f=>wheels([22,60,236])+cab(f)+rect(13,17,194,66,5,'#fbf9f2')+[58,108,158].map(x=>rect(x,17,4,66,0,'#d3cec0')).join('')+rect(13,43,194,14,0,f),
 tanker:f=>wheels([22,60,236])+cab(f)+rect(13,18,194,64,30,'#c9d2d8')+rect(32,27,156,12,6,'#fff')+rect(62,18,9,64,0,f)+rect(149,18,9,64,0,f)+'<circle cx="110" cy="54" r="12" fill="#77848e"/>',
 dump:f=>wheels([22,60,236])+cab(f)+rect(15,19,190,62,5,'#2a313a')+'<path d="M26 24c24-5 46 3 68-1s46-3 66 1 29 6 29 26-7 23-28 26-44-2-66 1-46 2-66-2-9-12-9-25-3-23 6-26z" fill="#d99f58"/><path d="M42 32c20-5 36 2 56-1s52-3 68 5 6 18-14 20-38-3-58 0-46 1-54-6-8-15 2-18z" fill="#ecc184"/><path d="M62 37c14-4 30 1 44-1s34 0 36 5-20 6-36 6-48 1-44-10z" fill="#f8dcae"/>'};
const SMALL=['hatch','pickup','cabrio','van'],BIG=['bus','truck','tanker','dump'];
export const exitCarType=(car,index)=>!index?'taxi':car.length===3?BIG[index%4]:SMALL[index%4];
// The light is one for the whole street: the shadow does not turn with the car.
function drawing(car,index) {
  const size=car.length*100,type=exitCarType(car,index),paint=small[type]??big[type];
  const shade=rect(...(car.across?[12,18,size-10,82]:[18,12,82,size-10]),20,'#0c1118','fill-opacity=".45"');
  return `${shade}<g${car.across?'':` transform="translate(0 ${size}) rotate(-90)"`}>${paint(COLORS[index%COLORS.length])}${lamps(size)}</g>`;
}
const boxOf=({across,length})=>across?`0 0 ${length*100} 100`:`0 0 100 ${length*100}`;
// The markup is made of the constants above, nothing typed by people gets here.
export const ExitCar=({car,index,...place})=><svg viewBox={boxOf(car)} aria-hidden="true" {...place} dangerouslySetInnerHTML={{__html:drawing(car,index)}} />;

// A small picture of a lot: dialogs, level cards and the tile.
export function ExitPicture({board,places,gone=false,className=''}) {
  const unit=100/board.size,gate=board.cars[0].line*unit+4;
  return <svg className={`exit-picture ${className}`} viewBox="0 0 114 108" aria-hidden="true">
    <rect width="108" height="108" rx="7" fill="#eeeade" /><rect x="4" y="4" width="100" height="100" rx="2" fill="#3a424e" /><rect x="102" y={gate} width="12" height={unit} fill="#3a424e" />
    {board.cars.map((car,i)=>{
      const at=places?.[i]??car.at;
      return !(gone&&!i)&&<ExitCar key={i} car={car} index={i} x={(car.across?at:car.line)*unit+4} y={(car.across?car.line:at)*unit+4} width={(car.across?car.length:1)*unit} height={(car.across?1:car.length)*unit} />;
    })}
  </svg>;
}
export function ExitPreview() {
  return <span className="exit-preview" aria-hidden="true"><ExitPicture board={exitItem(3,9)} /></span>;
}
const TREE='<path d="M118 32c34-4 62 18 66 48 10 30 0 64-28 76-26 24-66 24-86 4C36 158 18 128 28 98c0-38 34-70 90-66z" fill="#17202b" fill-opacity=".2" transform="translate(12 16)"/><path d="M108 22c34-4 62 18 66 48 10 30 0 64-28 76-26 24-66 24-86 4C26 148 8 118 18 88c0-38 34-70 90-66z" fill="#2f8a57"/><path d="M98 30c28-4 48 12 52 36 8 24-4 48-26 54-22 18-50 14-64-2-26 0-38-22-30-44 2-28 28-48 68-44z" fill="#44a868"/><path d="M84 42c18-4 32 6 34 20 4 16-6 28-20 30-14 10-32 6-38-6-14-2-20-16-12-26 4-12 16-20 36-18z" fill="#66c482"/>';
export const ExitTrees=()=><>{[1,2,3].map(place=><svg key={place} className={`exit-tree exit-tree--${place}`} viewBox="0 0 200 200" aria-hidden="true" dangerouslySetInnerHTML={{__html:TREE}} />)}</>;
