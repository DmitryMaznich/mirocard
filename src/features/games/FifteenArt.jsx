import './fifteen.css';

export function FifteenMini({board,columns,lock=0}) {
  return <span className="fifteen-mini" style={{'--columns':columns}} aria-hidden="true">
    {board.map((value,i)=><i key={i} data-empty={!value||undefined} data-fixed={value&&i<lock*columns?true:undefined}>{value||''}</i>)}
  </span>;
}
export function FifteenPreview() {
  return <span className="fifteen-board fifteen-board--preview" style={{'--columns':3,'--rows':3}} aria-hidden="true">
    <span className="fifteen-well">{[1,2,3,4,0,5,7,8,6].map((value,i)=>value?<span key={value} className="fifteen-tile" style={{'--x':i%3,'--y':Math.floor(i/3)}}>
      <span className="fifteen-face">{value}</span></span>:null)}</span>
  </span>;
}
