import {test} from 'node:test';
import assert from 'node:assert/strict';
import {soundscape} from '../src/mission/audio';
import {Operation} from '../src/mission/operation';

// The test sink checks actual synthesized samples and node lifetime, not speaker volume.
test('离线音效：首次交互、事件去重、静音、暂停和下一次出动互相隔离',()=>{
  const game=new Operation(),audio=soundscape();
  const original=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
  let starts=0,connected=0,contexts=0;
  class Sink {
    sampleRate=24000;state='running';currentTime=1;
    constructor(){contexts++;}
    createBuffer(_channels:number,length:number){
      const pcm=new Float32Array(length);
      return {getChannelData:()=>pcm};
    }
    createBufferSource(){
      return {buffer:undefined as undefined|{getChannelData:()=>Float32Array},
        connect(){connected++;},disconnect(){connected--;},stop(){},
        start(){if(this.buffer?.getChannelData().some(v=>v!==0))starts++;}};
    }
  }
  Object.defineProperty(globalThis,'AudioContext',{value:Sink,configurable:true});
  try{
    audio.update(game,'room',0);assert.equal(contexts,0);
    audio.unlock();audio.unlock();assert.equal(contexts,1);
    audio.update(game,'drop',.12);audio.update(game,'drop',.5);assert.equal(starts,1);
    audio.update(game,'paused',1);assert.equal(connected,0);
    game.interact();audio.update(game,'play',1);assert.equal(starts,2);
    game.step({shoot:true});audio.update(game,'play',1);assert.equal(starts,3);
    assert.equal(audio.toggle(),false);assert.equal(connected,0);
    assert.equal(audio.toggle(),true);audio.update(game,'play',1);
    assert.equal(starts,3,'静音后不能重放尚未消失的弹道');
    game.switchMode();audio.update(game,'play',1);assert.equal(connected,1);
    audio.update(new Operation(),'room',0);assert.equal(connected,0);assert.equal(contexts,1);
  }finally{
    if(original)Object.defineProperty(globalThis,'AudioContext',original);
    else Reflect.deleteProperty(globalThis,'AudioContext');
  }
});
