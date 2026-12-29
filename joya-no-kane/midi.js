'use strict';
window.BellMidi=(()=>{
  const $=id=>document.getElementById(id), panel=$('midiPanel'), piano=$('piano');
  const labels=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
  const name=n=>labels[n%12]+(Math.floor(n/12)-1);
  const shortcuts='AWSEDFTGYHUJK', compact=matchMedia('(max-width: 700px)');
  let game=null, voices=null, quiet=false, base=60, displayed=[], last=null;
  const notes=new Map(), pedals=new Set(), pointers=new Map();
  const available=()=>game&&!document.hidden&&!$('sheet').open;
  const keyId=n=>'key/'+n;
  function update(){
    if(!game)return;
    const held=new Set(voices.active);
    const pitchSet=new Set();
    for(const [id,v] of notes){
      if(!held.has(id))notes.delete(id);
      else pitchSet.add(v.note);
    }
    for(const el of displayed){
      const active=pitchSet.has(+el.dataset.note);
      if(el.classList.contains('sounding')!==active){
        el.classList.toggle('sounding',active);
        el.setAttribute('aria-pressed',String(active));
      }
    }
    const current=[...notes.values()].at(-1);
    if(current)last=current;
    $('midiNote').textContent=last?name(last.note):'—';
    $('midiPitch').textContent=last?(440*2**((last.note-69)/12)).toFixed(1)+' Hz':'A4 = 440 Hz';
    $('voiceCount').textContent=notes.size+' / '+voices.limit+' 音';
    $('midiState').textContent=quiet?'消音中　上部で音をオンに':
      current?'ノート '+current.note+'　強さ '+current.velocity: '鍵盤を押して演奏';
    panel.classList.toggle('sounding',!!current);
  }
  function release(id){
    const v=notes.get(id);
    if(!v)return;
    if(pedals.has(v.channel)){v.pedalled=true;return}
    voices.off(id);
    notes.delete(id);
    update();
  }
  function strike(id,note,velocity,channel=null){
    if(!available()||quiet||note<0||note>127||!velocity)return;
    game.enable();
    if(!game.audio.ctx)return;
    if(!voices.on(id,note,velocity))return;
    notes.delete(id);
    notes.set(id,{note,velocity,channel,pedalled:false});
    update();
  }
  function releaseWhere(match){
    for(const k of pedals)if(match(k))pedals.delete(k);
    for(const [id,v] of notes)if(match(v.channel))release(id);
  }
  function midiMessage(source,data){
    if(!available()||quiet||data.length<3)return;
    const [status,a,b]=data, command=status>>4;
    const channel=source+'/'+(status&15), id=channel+'/'+a;
    if(command===9&&b)strike(id,a,b,channel);
    else if(command===8||command===9)release(id);
    else if(command===11){
      if(a===64){
        if(b>=64)pedals.add(channel);
        else{
          pedals.delete(channel);
          for(const [k,v] of notes)if(v.channel===channel&&v.pedalled)release(k);
        }
      }else if(a===123)releaseWhere(c=>c===channel);
      else if(a===120)panic();
    }
  }
  function panic(){
    if(!game)return;
    stopTransport();
    voices.panic();
    notes.clear();pedals.clear();pointers.clear();
    last=null;update();
  }

  // Touch, mouse and physical PC keys are independent players. Dragging across
  // a key boundary releases the old pitch before striking the next one.
  function renderKeys(){
    const span=compact.matches?12:24;
    const whites=span/12*7+1;
    displayed=[];
    piano.style.setProperty('--white',whites);
    const fragment=document.createDocumentFragment();
    let position=0;
    for(let i=0;i<=span;i++){
      const n=base+i;
      const dark=[1,3,6,8,10].includes(n%12);
      const el=document.createElement('button'), shortcut=shortcuts[i]||'Shift+'+shortcuts[i-12];
      el.className='pianoKey '+(dark?'ebony':'ivory');
      el.type='button';
      el.dataset.note=n;
      el.style.setProperty('--pos',position);
      el.setAttribute('aria-label',name(n)+(shortcut?'　'+shortcut:''));
      el.setAttribute('aria-pressed','false');
      if(shortcut)el.setAttribute('aria-keyshortcuts',shortcut);
      if(!dark){
        const label=document.createElement('span');
        label.textContent=n%12===0?name(n):labels[n%12];
        el.append(label);position++;
      }
      if(shortcut){
        const kbd=document.createElement('kbd');kbd.textContent=shortcut.replace('Shift+','⇧');
        el.append(kbd);
      }
      fragment.append(el);displayed.push(el);
    }
    piano.replaceChildren(fragment);
    $('midiRange').textContent=name(base)+' – '+name(base+span);
    $('octDown').disabled=base<=24;
    $('octUp').disabled=base>=96;
    update();
  }
  function octave(direction){
    const next=clamp(base+12*direction,24,96);
    if(base!==next){base=next;renderKeys()}
  }
  compact.addEventListener?.('change',()=>{if(game)renderKeys()});
  $('octDown').onclick=()=>octave(-1);
  $('octUp').onclick=()=>octave(1);
  $('midiPanic').onclick=panic;
  $('keyVelocity').oninput=e=>$('velocityValue').textContent=e.target.value;
  $('keyRelease').oninput=e=>{
    const seconds=e.target.valueAsNumber;
    if(voices)voices.releaseSeconds=seconds;
    $('releaseValue').textContent=seconds.toFixed(1)+' 秒';
  };
  const velocity=()=>$('keyVelocity').valueAsNumber;
  function move(e){
    const id='finger/'+e.pointerId;
    if(!pointers.has(id))return;
    const key=document.elementFromPoint(e.clientX,e.clientY)?.closest('.pianoKey');
    const n=key?+key.dataset.note:null;
    if(n===pointers.get(id))return;
    release(id);
    pointers.set(id,n);
    if(key)strike(id,n,velocity());
  }
  piano.onpointerdown=e=>{
    if(!available()||e.button!==0||!e.target.closest('.pianoKey'))return;
    e.preventDefault();
    piano.setPointerCapture(e.pointerId);
    pointers.set('finger/'+e.pointerId,null);
    move(e);
  };
  piano.onpointermove=move;
  function lift(e){
    const id='finger/'+e.pointerId;
    if(pointers.delete(id)){
      // A browser may require the touch release to unlock its audio context.
      if(game&&e.pointerType==='touch'&&game.audio.ctx?.state==='suspended')game.enable();
      release(id);
    }
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])piano.addEventListener(type,lift);
  piano.oncontextmenu=e=>e.preventDefault();
  // An assistive technology can also activate a button without a pointer.
  piano.onclick=e=>{
    const key=e.target.closest('.pianoKey');
    if(e.detail!==0||!key)return;
    const id='button/'+key.dataset.note;
    strike(id,+key.dataset.note,velocity());
    const v=notes.get(id);
    setTimeout(()=>{if(notes.get(id)===v)release(id)},320);
  };
  document.addEventListener('keydown',e=>{
    if(!available()||e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return;
    if(e.code==='Escape'){panic();return}
    if(e.target.closest?.('select,textarea,[contenteditable],input:not([type=range])'))return;
    if(!e.code.startsWith('Key'))return;
    const i=shortcuts.indexOf(e.code.slice(3));
    if(i<0&&e.code!=='KeyZ'&&e.code!=='KeyX')return;
    e.preventDefault();
    if(e.repeat)return;
    if(i<0)octave(e.code==='KeyZ'?-1:1);
    else strike(keyId(e.code),base+i+(e.shiftKey&&!compact.matches?12:0),velocity());
  });
  document.addEventListener('keyup',e=>{if(game)release(keyId(e.code))});

  // No device enumeration before the explicit user action. No MIDI outputs.
  let access=null, session=0;
  const inputs=new Map();
  function devices(){
    if(!access)return;
    const present=new Map();
    for(const port of access.inputs.values())if(port.state!=='disconnected')present.set(port.id,port);
    for(const [id,port] of inputs){
      if(present.get(id)===port)continue;
      port.onmidimessage=null;
      inputs.delete(id);
      releaseWhere(c=>c?.startsWith('port:'+encodeURIComponent(id)+'/'));
    }
    for(const [id,port] of present){
      if(inputs.has(id))continue;
      const source='port:'+encodeURIComponent(id);
      port.onmidimessage=e=>{if(inputs.get(id)===port)midiMessage(source,e.data)};
      inputs.set(id,port);
    }
    const list=[...inputs.values()];
    $('midiDevice').textContent=list.length?
      '接続中　'+(list.length>1?list.length+' 台':list[0].name||'MIDI入力'):'機器の接続を待っています';
    $('midiConnect').classList.toggle('connected',!!list.length);
  }
  function disconnect(){
    session++;
    if(access)access.onstatechange=null;
    access=null;
    for(const port of inputs.values()){
      port.onmidimessage=null;
      port.close?.()?.catch?.(()=>{});
    }
    inputs.clear();
    const button=$('midiConnect');
    button.classList.remove('connected');
    button.querySelector('span').textContent='MIDI機器を接続';
    button.disabled=!window.isSecureContext||typeof navigator.requestMIDIAccess!=='function';
    $('midiDevice').textContent=button.disabled?'機器接続は非対応です。画面鍵盤で演奏できます':'外部キーボード　未接続';
  }
  $('midiConnect').onclick=async()=>{
    if(!game)return;
    if(access){panic();disconnect();return}
    game.enable();
    const id=++session;
    $('midiConnect').disabled=true;
    $('midiDevice').textContent='MIDI入力の許可を確認中…';
    try{
      const result=await navigator.requestMIDIAccess({sysex:false});
      if(!game||session!==id)return;
      access=result;
      access.onstatechange=devices;
      $('midiConnect').querySelector('span').textContent='接続を解除';
      devices();
    }catch(error){
      if(session!==id)return;
      disconnect();
      $('midiDevice').textContent=error.name==='NotAllowedError'?
        '接続できません。MIDI入力の許可をご確認ください':'接続できません。画面鍵盤で演奏できます';
    }finally{if(id===session)$('midiConnect').disabled=false}
  };

  // Each file stays in browser memory. Use an absolute playback clock so
  // timer drift does not compound at tempo changes. Limit dense event bursts.
  let song=null, loadId=0, running=false, timer=0, start=0, cursor=0;
  const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
  function transport(t=0){
    $('smfStop').disabled=!running;
    $('smfPlay').disabled=quiet||!song||running;
    $('smfTime').textContent=song?clock(t)+' / '+clock(song.duration):'';
    $('smfProgress').value=song?Math.min(1,t/Math.max(.001,song.duration)):0;
  }
  function stopTransport(){
    clearTimeout(timer);
    running=false;
    transport();
  }
  function pump(){
    if(!running)return;
    if(!available())return panic();
    const t=(performance.now()-start)/1000;
    let processed=0, attacks=0;
    while(cursor<song.events.length&&song.events[cursor].time<=t){
      const event=song.events[cursor++];
      if((event.data[0]>>4)===9&&event.data[2])attacks++;
      if(++processed>128||attacks>40){
        panic();
        $('smfLabel').textContent='イベントが集中したため停止しました';
        return;
      }
      const data=event.data;
      if((data[0]>>4)===11&&data[1]===120){
        // In-file All Sound Off should not cancel the transport.
        releaseWhere(c=>c==='file/'+(data[0]&15));
      }else midiMessage('file',data);
    }
    if(t>=song.duration){
      releaseWhere(c=>c?.startsWith('file/'));
      running=false;
      transport(song.duration);
      return;
    }
    transport(t);
    const next=song.events[cursor]?.time??song.duration;
    timer=setTimeout(pump,clamp((next-t)*1000,1,80));
  }
  $('smfOpen').onclick=()=>{
    panic();
    $('smfInput').value='';
    $('smfInput').click();
  };
  $('smfInput').onchange=async e=>{
    const file=e.target.files[0];
    if(!file||!game)return;
    const id=++loadId;
    song=null;
    panic();
    $('smfLabel').textContent='読み込み中…';
    try{
      if(file.size>4*1024*1024)throw Error('4 MiB 以下のファイルを選んでください');
      const data=await file.arrayBuffer();
      if(id!==loadId)return;
      const parsed=parseBellMidi(data);
      if(!parsed.events.some(e=>(e.data[0]>>4)===9&&e.data[2]>0))throw Error('演奏できるノートがありません');
      song=parsed;
      $('smfLabel').textContent=file.name;
      transport();
    }catch(err){
      if(id===loadId)$('smfLabel').textContent=err.message||'ファイルを読み込めませんでした';
    }
  };
  $('smfPlay').onclick=()=>{
    if(!available()||!song||quiet||running)return;
    game.enable();
    if(!game.audio.ctx)return;
    panic();
    cursor=0;start=performance.now();running=true;pump();
  };
  $('smfStop').onclick=panic;
  window.addEventListener('blur',panic);
  window.addEventListener('pagehide',panic);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)panic()});
  return {
    enter(options){
      game=options;
      quiet=game.audio.muted||game.cfg.vol===0;
      voices=new BellVoices(game.audio,game.cfg);
      voices.releaseSeconds=$('keyRelease').valueAsNumber;
      voices.onEnd=update;
      disconnect();renderKeys();transport();
    },
    mute(value){
      if(!game||quiet===value)return;
      quiet=value;
      if(quiet)panic();
      else{update();transport()}
    },
    panic,
    leave(){
      panic();disconnect();
      loadId++;song=null;
      $('smfInput').value='';
      $('smfLabel').textContent='.mid ／ .midi を端末内で再生';
      game=voices=null;
    }
  };
})();
