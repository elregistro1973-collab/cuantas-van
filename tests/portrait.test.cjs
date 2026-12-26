const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const sandbox={window:{}};
vm.createContext(sandbox);vm.runInContext(fs.readFileSync(require.resolve('../portrait.js'),'utf8'),sandbox);
const {sourcePoint,fallback:f}=sandbox.window.BeerPortrait;
test('portrait mapping preserves original at zero and pixels away from the face',()=>{
  for(let n=0;n<8;n++)for(const [x,y] of [[0,0],[1,1],[0,1],[1,0]]) assert.deepEqual(Array.from(sourcePoint(x,y,n,f)),[x,y]);
  for(let y=0;y<=1;y+=.1)for(let x=0;x<=1;x+=.1)assert.deepEqual(Array.from(sourcePoint(x,y,0,f)),[x,y]);
});
test('sleep compresses eye pixels and undo restores deterministic expression',()=>{
  const e=f.left,p=[e.x,e.y+.001];
  const sleeping=sourcePoint(...p,7,f),awake=sourcePoint(...p,1,f);
  assert.ok(sleeping[1]-e.y>(awake[1]-e.y)*10);
  assert.deepEqual(sourcePoint(...p,6,f),sourcePoint(...p,6,f));
});
test('all stages produce finite coordinates for tilted off-centre faces',()=>{
  const face={left:{x:.25,y:.3,w:.12,h:.02},right:{x:.5,y:.37,w:.13,h:.02},mouth:{x:.35,y:.57,w:.21,h:.03}};
  for(let n=0;n<8;n++)for(let y=0;y<=1;y+=.025)for(let x=0;x<=1;x+=.025)assert.ok(sourcePoint(x,y,n,face).every(Number.isFinite));
});
const {skinMask,tintFace}=sandbox.window.BeerPortrait;
const size=100,at=(x,y)=>y*size+x;
const outline=Array.from({length:36},(_,i)=>({x:.5+.32*Math.cos(i*Math.PI/18),y:.48+.4*Math.sin(i*Math.PI/18)}));
function pixels(rgb){
  const data=new Uint8ClampedArray(size*size*4);
  for(let i=0;i<size*size;i++)data.set([...rgb,255],4*i);
  return data;
}
test('skin tint fades gradually to the sides on detected and older selfies',()=>{
  for(const face of [f,{...f,outline,nose:{x:.5,y:.56}}]){
    const mask=skinMask(face,pixels([160,112,94]),size);
    assert.equal(mask[at(12,53)],0);
    assert.ok(mask[at(35,40)]<.05);
    assert.ok(mask[at(50,68)]<.1);
    assert.ok(mask[at(50,56)]>.7);
    assert.ok(mask[at(50,23)]>.1 && mask[at(50,76)]>.1);
    for(let x=14;x<34;x++){
      const delta=mask[at(x+1,53)]-mask[at(x,53)];
      assert.ok(delta>=0 && delta<.1);
    }
  }
});
test('skin tone is sampled per photo and spares hair, bright whites and unrelated colours',()=>{
  for(const rgb of [[67,42,36],[160,112,94],[231,191,169]]){
    const data=pixels(rgb);
    data.set([8,6,5],4*at(34,53));
    data.set([252,252,252],4*at(35,53));
    data.set([38,94,186],4*at(36,53));
    const mask=skinMask({...f,outline},data,size);
    for(const x of [34,35,36])assert.ok(mask[at(x,53)]<.08);
    assert.ok(mask[at(37,53)]>.8);
    let prev=-1;
    for(let n=0;n<=7;n++){
      const sample=new Uint8ClampedArray(rgb);
      tintFace(sample,0,mask[at(37,53)]*n/7);
      if(!n)assert.deepEqual([...sample],rgb);
      assert.ok(sample[0]-sample[1]>prev);
      prev=sample[0]-sample[1];
    }
  }
});
test('no painted circles on selfies, and undo uses the original photo',()=>{
  const data=new Uint8ClampedArray(320*320*4);data.fill(140);
  const ctx={drawImage(){},getImageData(){return {data:data.slice()}},
    createImageData(){return {data:new Uint8ClampedArray(data.length)}},putImageData(out){this.out=out.data}};
  sandbox.document={createElement:()=>({getContext:()=>ctx})};
  sandbox.BeerRecognition={portraitStage:n=>n};
  const canvas={width:320,setAttribute(){},getContext:()=>new Proxy({
    createRadialGradient(){assert.fail('unexpected overlay')}
  },{get:(o,k)=>o[k]||(()=>{})})};
  const image={};
  for(const n of [0,3,7,3,0])sandbox.window.drawBeerPortrait(canvas,image,n,f);
});
