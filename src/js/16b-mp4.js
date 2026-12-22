/* ================= mp4 file ================= */
// Puts H.264 frames from a WebCodecs VideoEncoder into an .mp4 file: one video track, no sound, index first.
// frames: [{data:Uint8Array, key:bool, ts:microseconds}] in the order the encoder gave them; cfg: decoderConfig of the first frame.
function mp4File({frames,cfg,width,height,fps}){
  const SC=90000,step=SC/fps,n=frames.length,total=Math.round(n*step),enc=new TextEncoder();
  const u8=(...a)=>new Uint8Array(a),u16=(...a)=>{const b=new DataView(new ArrayBuffer(a.length*2));a.forEach((v,i)=>b.setUint16(i*2,v));return new Uint8Array(b.buffer);};
  const u32=(...a)=>{const b=new DataView(new ArrayBuffer(a.length*4));a.forEach((v,i)=>b.setInt32(i*4,v|0));return new Uint8Array(b.buffer);};
  const zero=k=>new Uint8Array(k),str=s=>enc.encode(s);
  const join=ps=>{const o=new Uint8Array(ps.reduce((s,p)=>s+p.length,0));let i=0;for(const p of ps){o.set(p,i);i+=p.length;}return o;};
  const box=(t,...ps)=>{const b=join(ps);return join([u32(b.length+8),str(t),b]);},full=(t,ver,flags,...ps)=>box(t,u32(ver*0x1000000+flags),...ps);
  const matrix=u32(0x10000,0,0,0,0x10000,0,0,0,0x40000000);
  // show time minus decode time; not zero only if the encoder reorders frames
  const off=frames.map((f,i)=>Math.round((f.ts-frames[0].ts)*SC/1e6)-Math.round(i*step)),shift=Math.max(0,-Math.min(...off)),moved=off.some(v=>Math.abs(v)>1);
  const d=cfg.description,avcC=ArrayBuffer.isView(d)?new Uint8Array(d.buffer,d.byteOffset,d.byteLength):new Uint8Array(d);
  const col=cfg.colorSpace||{},pick=(m,v)=>m[v]||2,P=pick({bt709:1,bt470bg:5,smpte170m:6},col.primaries),T=pick({bt709:1,smpte170m:6,'iec61966-2-1':13},col.transfer),M=pick({rgb:0,bt709:1,bt470bg:5,smpte170m:6},col.matrix);
  const entry=box('avc1',zero(6),u16(1),zero(16),u16(width,height),u32(0x480000,0x480000,0),u16(1),zero(32),u16(24,0xffff),box('avcC',avcC),
    ...(col.matrix?[box('colr',str('nclx'),u16(P,T,M),u8(col.fullRange?128:0))]:[]));
  // equal frame times are written as runs; rounding can give two different values when fps does not divide 90000
  const dts=i=>Math.round(i*step),runs=[];for(let i=0;i<n;i++){const v=dts(i+1)-dts(i),l=runs[runs.length-1];if(l&&l[1]===v)l[0]++;else runs.push([1,v]);}
  const keys=[];frames.forEach((f,i)=>{if(f.key)keys.push(i+1);});
  const head=box('ftyp',str('isom'),u32(512),str('isomiso2avc1mp41'));
  const moov=at=>box('moov',
    full('mvhd',0,0,u32(0,0,SC,total,0x10000),u16(0x100,0),zero(8),matrix,zero(24),u32(2)),
    box('trak',full('tkhd',0,3,u32(0,0,1,0,total),zero(8),u16(0,0,0,0),matrix,u32(width*65536,height*65536)),
      ...(moved?[box('edts',full('elst',0,0,u32(1,total,shift,0x10000)))]:[]),
      box('mdia',full('mdhd',0,0,u32(0,0,SC,total),u16(0x55c4,0)),full('hdlr',0,0,u32(0),str('vide'),zero(12),str('Doska\0')),
        box('minf',full('vmhd',0,1,zero(8)),box('dinf',full('dref',0,0,u32(1),full('url ',0,1))),
          box('stbl',full('stsd',0,0,u32(1),entry),full('stts',0,0,u32(runs.length,...runs.flat())),
            ...(moved?[full('ctts',0,0,u32(n,...off.flatMap(v=>[1,v+shift])))]:[]),
            full('stss',0,0,u32(keys.length,...keys)),full('stsc',0,0,u32(1,1,n,1)),full('stsz',0,0,u32(0,n,...frames.map(f=>f.data.length))),full('stco',0,0,u32(1,at)))))));
  const size=frames.reduce((s,f)=>s+f.data.length,0),at=head.length+moov(0).length+8;
  return new Blob([head,moov(at),u32(size+8),str('mdat'),...frames.map(f=>f.data)],{type:'video/mp4'});
}
// The best H.264 setting this device can encode, or null
async function h264Config(width,height,fps){
  if(typeof VideoEncoder==='undefined')return null;
  for(const codec of ['avc1.640028','avc1.4d0028','avc1.42e028']){
    const c={codec,width,height,bitrate:8e6,framerate:fps,avc:{format:'avc'}};
    try{if((await VideoEncoder.isConfigSupported(c)).supported)return c;}catch{}}
  return null;
}
// Chrome encodes a canvas in full brightness range, which video apps may show with wrong contrast. This converts a frame
// to what phone cameras and social networks use: BT.709, limited range, 4:2:0.
function tvFrame(canvas,opts){
  const w=canvas.width,h=canvas.height,p=canvas.getContext('2d').getImageData(0,0,w,h).data,n=w*h,out=new Uint8Array(n*3/2);
  let u=n,v=n+n/4;
  for(let y=0,i=0,o=0;y<h;y++)for(let x=0;x<w;x++,i+=4,o++){
    const r=p[i],g=p[i+1],b=p[i+2];out[o]=(11966*r+40254*g+4064*b+1081344)>>16; // 16 + 219/255 * (.2126r + .7152g + .0722b)
    if(!(y&1)&&!(x&1)){const j=i+w*4,R=r+p[i+4]+p[j]+p[j+4],G=g+p[i+5]+p[j+1]+p[j+5],B=b+p[i+6]+p[j+2]+p[j+6];
      out[u++]=(-6596*R-22189*G+28785*B+33685504)>>18;out[v++]=(28785*R-26145*G-2640*B+33685504)>>18;}}
  return new VideoFrame(out,{...opts,format:'I420',codedWidth:w,codedHeight:h,colorSpace:{primaries:'bt709',transfer:'bt709',matrix:'bt709',fullRange:false}});
}
// Draws and encodes a video frame by frame, so a slow phone only takes longer and never drops frames.
// draw(i) paints frame i on canvas; progress(0..1); stop() returning true cancels (resolves to null).
async function encodeMp4({canvas,fps,count,draw,progress,stop,config,tv}){
  const frames=[];let cfg=null,fail=null;
  const enc=new VideoEncoder({output:(c,m)=>{const data=new Uint8Array(c.byteLength);c.copyTo(data);frames.push({data,key:c.type==='key',ts:c.timestamp});if(!cfg&&m&&m.decoderConfig&&m.decoderConfig.description)cfg=m.decoderConfig;},error:e=>{fail=e;}});
  const rest=ms=>new Promise(r=>setTimeout(r,ms)),off=()=>!!(stop&&stop());
  try{
    enc.configure(config);
    for(let i=0;i<count;i++){
      if(fail)throw fail;if(off())return null;
      draw(i);const t={timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)},f=tv?tvFrame(canvas,t):new VideoFrame(canvas,t);
      try{enc.encode(f,{keyFrame:i%fps===0});}finally{f.close();}
      if(progress)progress((i+1)/count);
      do await rest();while(enc.encodeQueueSize>3&&!fail&&!off());
    }
    let done=false;enc.flush().then(()=>{done=true;},e=>{fail=fail||e;});
    while(!done&&!fail){if(off())return null;await rest(20);} // a phone may hold the encoder in the background: cancelling must still work
    if(fail)throw fail;
  }finally{if(enc.state!=='closed')enc.close();}
  if(!cfg||frames.length!==count)throw new Error(`encoder gave ${frames.length} of ${count} frames${cfg?'':', no description'}`);
  return mp4File({frames,cfg,width:canvas.width,height:canvas.height,fps});
}
// Plan B for browsers without H.264 in WebCodecs: records the canvas while it plays, in real time
async function recordCanvas({canvas,fps,count,draw,progress,stop}){
  if(typeof MediaRecorder==='undefined'||!canvas.captureStream)return null;
  const type=['video/mp4;codecs=avc1.640028','video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));if(!type)return null;
  draw(0);const st=canvas.captureStream(fps),r=new MediaRecorder(st,{mimeType:type,videoBitsPerSecond:8e6}),parts=[];
  r.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
  const end=new Promise(ok=>{r.onstop=ok;});let whole=false,hide=null;
  try{
    whole=await new Promise((ok,no)=>{
      // in the background frames stop but the recording goes on: such a clip is spoiled
      hide=()=>{if(document.hidden)ok(false);};document.addEventListener('visibilitychange',hide);
      r.onerror=e=>no(e.error||new Error('recorder'));r.start();const t0=performance.now();
      const f=()=>{try{const i=Math.floor((performance.now()-t0)*fps/1000);if(stop())return ok(false);if(i>=count)return ok(true);draw(i);progress((i+1)/count);requestAnimationFrame(f);}catch(e){no(e);}};f();});
  }finally{document.removeEventListener('visibilitychange',hide);if(r.state!=='inactive')r.stop();else r.onstop();st.getTracks().forEach(t=>t.stop());}
  await end;
  return whole&&parts.length?new Blob(parts,{type:(r.mimeType||type).split(';')[0]}):null;
}
