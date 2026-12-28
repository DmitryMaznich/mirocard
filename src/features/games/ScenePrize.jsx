import {useLayoutEffect,useState} from 'react';
import {useUiTranslation} from '@/shared/i18n/useUiTranslation';
import PrizeScreen from './PrizeScreen';

// Where the screen stands, on the child's side: scene coordinates (x, bottom) and width. In the race it is behind the child's finish.
const SPOTS={
  skyscrapers:{picture:'.tower-scene>svg',view:[0,0,1200,540],x:512,y:142,w:78,stretch:true},
  water_fill:{picture:'.water-scene>svg',view:[120,130,960,410],x:462,y:384,w:84},
  tug_of_war:{picture:'.tug-picture',view:[0,0,960,540],x:74,y:452,w:92},
};

function measure(scene,game) {
  const area=scene.getBoundingClientRect(),spot=SPOTS[game];
  if(!spot) {
    const track=scene.querySelector('.race-track').getBoundingClientRect(),w=Math.max(38,Math.min(84,area.right-track.right-26));
    return {area,x:track.right-area.left+24+w/2,bottom:track.bottom-area.top+2,w};
  }
  const picture=scene.querySelector(spot.picture)?.getBoundingClientRect();
  if(!picture?.height)return null; // the tug picture is still loading
  const [vx,vy,vw,vh]=spot.view;
  let sx=picture.width/vw,sy=picture.height/vh;
  // The tower scene is stretched in landscape (preserveAspectRatio="none"), the others keep their proportions.
  if(!spot.stretch||!window.matchMedia('(orientation:landscape)').matches)sx=sy=Math.min(sx,sy);
  return {area,x:picture.left-area.left+(picture.width-vw*sx)/2+(spot.x-vx)*sx,
    bottom:picture.top-area.top+(picture.height-vh*sy)/2+(spot.y-vy)*sy,w:spot.w*Math.min(sx,sy)};
}

export default function ScenePrize({scene,game,state,onWatch}) {
  const {t}=useUiTranslation();
  const [spot,setSpot]=useState(null);
  useLayoutEffect(()=>{
    const update=()=>setSpot(measure(scene,game));
    const size=new ResizeObserver(update);
    size.observe(scene);
    const stage=scene.querySelector('.tug-stage'),loaded=stage&&new MutationObserver(update);
    loaded?.observe(stage,{childList:true});
    update();
    return()=>{size.disconnect();loaded?.disconnect();};
  },[scene,game]);
  if(!spot)return null;
  const lit=state==='lit',{area}=spot,big=Math.min(area.height*.52,area.width*.5,300);
  const style=lit?{left:area.width/2,top:(area.height+big*.83)/2,width:big}:{left:spot.x,top:spot.bottom,width:spot.w};
  return <button type="button" className="scene-prize" data-state={state} style={style} disabled={!lit} onClick={onWatch}
    aria-label={t(lit?'games.watch':state==='off'?'games.screenOff':'games.screenWaiting')}>
    <span className="scene-prize__rays" aria-hidden="true" /><PrizeScreen state={state} />
  </button>;
}
