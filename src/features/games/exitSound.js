// Sounds of «Выезд»: rolling lasts exactly as long as the car moves, then the taxi driving off and the bell.
// Web Audio, because a looped <audio> has a gap and cannot fade. How the files were made — docs/games-exit.md.
const FILES={roll:'/game-art/exit-v1/roll.mp3',leave:'/game-art/exit-v1/go.mp3',bell:'/game-art/exit-v1/bell.mp3'};
// Any two-second window of roll.mp3 loops without a seam, whatever padding the decoder adds.
const LOOP_START=.15,LOOP_END=2.15;
// iOS lets sound start only from touchend or click; pointerdown is for everyone else.
const TAPS=['pointerdown','touchend','click'];

export function createExitSound() {
  let context=null,out=null,enabled=true,rolling=null,timer=0;
  const buffers={};
  function wake() {
    if(!enabled)return;
    if(!context) {
      const Context=window.AudioContext??window.webkitAudioContext;
      if(!Context)return;
      const own=context=new Context();
      out=own.createGain();out.connect(own.destination);
      for(const [name,url] of Object.entries(FILES))fetch(url).then(response=>response.arrayBuffer())
        // Callbacks: Safari 14 has no promise here.
        .then(data=>own.decodeAudioData(data,buffer=>{buffers[name]=buffer;},()=>{})).catch(()=>{ /* no file: play on in silence */ });
    }
    if(context.state!=='running'&&context.state!=='closed')context.resume()?.catch(()=>{});
  }
  function source(name,volume) {
    const sound=context.createBufferSource(),gain=context.createGain();
    sound.buffer=buffers[name];gain.gain.value=volume;
    sound.connect(gain);gain.connect(out);
    return {sound,gain:gain.gain};
  }
  const ready=name=>enabled&&context&&buffers[name];
  const once=(name,volume)=>{if(ready(name))source(name,volume).sound.start();};
  function fade(param,value,speed) {
    param.cancelScheduledValues(context.currentTime);
    param.setTargetAtTime(value,context.currentTime,speed);
  }
  function hush() {
    clearTimeout(timer);
    if(!rolling)return;
    fade(rolling.gain,0,.05);
    rolling.sound.stop(context.currentTime+.35);
    rolling=null;
  }
  // Long cars sound lower. Without another call the rolling stops by itself after `ms`.
  function roll(volume,length,ms) {
    if(!ready('roll'))return;
    if(!rolling) {
      rolling=source('roll',0);
      Object.assign(rolling.sound,{loop:true,loopStart:LOOP_START,loopEnd:LOOP_END});
      rolling.sound.playbackRate.value=length===3?.78:1;
      rolling.sound.start(0,LOOP_START+Math.random()*1.8);
    }
    fade(rolling.gain,volume,.03);
    clearTimeout(timer);timer=setTimeout(hush,ms);
  }
  return {
    roll,hush,
    leave:()=>once('leave',.9),
    bell:()=>once('bell',.8),
    enable(value) {enabled=value;if(out)out.gain.value=value?1:0;},
    open() {
      for(const type of TAPS)document.addEventListener(type,wake,true);
      return()=>{
        for(const type of TAPS)document.removeEventListener(type,wake,true);
        clearTimeout(timer);rolling=null;
        context?.close()?.catch(()=>{});context=null;
        for(const name of Object.keys(buffers))delete buffers[name];
      };
    },
  };
}
