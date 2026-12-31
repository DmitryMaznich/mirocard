import './kohs.css';

const CORNERS=[[0,0],[1,0],[1,1],[0,1]];
export function KohsPicture({pattern,lines=0,className=''}) {
  const n=Math.sqrt(pattern.length),tick=n*.07;
  const shapes=Array.from(pattern).map((code,i)=>{
    if(code==='0')return '';
    const corners=code==='1'?CORNERS:[3,0,1].map(step=>CORNERS[(step+'abcd'.indexOf(code))%4]);
    return `M${corners.map(([x,y])=>`${i%n+x} ${Math.floor(i/n)+y}`).join('L')}Z`;
  });
  let cuts='';
  for(let i=1;lines&&i<n;i++)cuts+=lines===2?`M${i} 0V${n}M0 ${i}H${n}`:`M${i} 0v${tick}M${i} ${n}v${-tick}M0 ${i}h${tick}M${n} ${i}h${-tick}`;
  return <svg className={`kohs-picture ${className}`} viewBox={`0 0 ${n} ${n}`} aria-hidden="true">
    <rect width={n} height={n} fill="#fffdf8" />
    {/* The thin outline hides the hairlines between neighbours: they would give the cuts away. */}
    <g fill="#2468b2" stroke="#2468b2" strokeWidth={n*.009} strokeLinejoin="round">{shapes.map((shape,i)=>shape&&<path key={i} d={shape} />)}</g>
    {cuts&&<><path d={cuts} stroke="#fffdf8" strokeWidth={n*.035} /><path d={cuts} stroke="#36505b" strokeWidth={n*(lines===2?.0125:.018)} /></>}
  </svg>;
}
export function KohsCube({cube:{kind,turns}}) {
  return <span className="kohs-cube" data-kind={kind} aria-hidden="true">
    {kind==='t'&&<svg className="kohs-face" viewBox="0 0 10 10" style={{transform:`rotate(${turns*90}deg)`}}><path d="M0 0H10L0 10Z" fill="#2468b2" /></svg>}
  </span>;
}
export function KohsPreview() {
  return <span className="kohs-preview" aria-hidden="true"><KohsPicture pattern="0d0c1a0b0" lines={2} /></span>;
}
