/* Export authored Three.js geometry, not screenshots or substitute models.
 * Native reader accepts only bounded triangle records (little endian).
 * This compatibility converter is used on entering the native village, not per frame.
 */
(function(global){
  'use strict';
  var T=global.THREE, CAP=4095, MAX_BYTES=128*1024*1024;
  function encode(bytes){
    var s='';for(var i=0;i<bytes.length;i+=8192)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+8192));
    return btoa(s);
  }
  function collect(roots,robots,sink){
    var floats=new Float32Array(CAP*9),used=0,id=-1,total=8,triangles=0,counts={},materials=new Map();
    function flush(){
      if(!used)return;
      var bytes=new Uint8Array(8+used*36),view=new DataView(bytes.buffer);
      view.setInt32(0,id,true);view.setUint32(4,used,true);
      for(var k=0;k<used*9;k++)view.setFloat32(8+k*4,floats[k],true);
      total+=bytes.length;if(total>MAX_BYTES)throw Error('Original scene exceeds import budget');
      if(!sink(bytes))throw Error('Scene transfer failed');
      counts[id]=(counts[id]||0)+used;used=0;
    }
    function materialInfo(m){
      if(materials.has(m))return materials.get(m);
      var c=m.color||new T.Color(0xffffff),tex=null;
      // A vertex-color fallback for texture maps; UV textures and transparency
      // will be migrated separately. Sample the mean of canvas textures.
      try{
        var img=m.map&&m.map.image;
        if(img&&img.width&&img.height&&global.document){
          var canvas=document.createElement('canvas');canvas.width=canvas.height=8;
          var ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,8,8);
          var data=ctx.getImageData(0,0,8,8).data,rr=0,gg=0,bb=0,n=0;
          for(var i=0;i<data.length;i+=4){if(data[i+3]<32)continue;rr+=data[i];gg+=data[i+1];bb+=data[i+2];n++;}
          if(n)tex=[rr/n/255,gg/n/255,bb/n/255];
        }
      }catch(e){}
      var v=[c.r*(tex?tex[0]:1),c.g*(tex?tex[1]:1),c.b*(tex?tex[2]:1)];
      materials.set(m,v);return v;
    }
    var mat=new T.Matrix4(),instance=new T.Matrix4(),local=new T.Matrix4(),normal=new T.Matrix3(),v=new T.Vector3(),n=new T.Vector3();
    function mesh(o,inv){
      var g=o.geometry,pa=g&&g.attributes.position;if(!pa||!o.material)return;
      var na=g.attributes.normal,ca=g.attributes.color,ix=g.index,lim=ix?ix.count:pa.count;
      var groups=Array.isArray(o.material)?g.groups:[{start:0,count:lim,materialIndex:0}];
      if(!groups.length)return;
      var nr=o.isInstancedMesh?o.count:1;
      for(var j=0;j<nr;j++){
        local.multiplyMatrices(inv,o.matrixWorld);
        if(o.isInstancedMesh){o.getMatrixAt(j,instance);mat.multiplyMatrices(local,instance);}else mat.copy(local);
        normal.getNormalMatrix(mat);
        for(var gi=0;gi<groups.length;gi++){
          var gr=groups[gi],m=Array.isArray(o.material)?o.material[gr.materialIndex]:o.material;
          if(!m||m.visible===false||m.opacity<0.12)continue;
          var color=materialInfo(m),end=Math.min(lim,gr.start+gr.count);
          for(var a=gr.start;a+2<end;a+=3){
            if(used+3>CAP)flush();
            for(var b=0;b<3;b++){
              var i=ix?ix.getX(a+b):a+b,k=used*9;
              v.fromBufferAttribute(pa,i).applyMatrix4(mat);
              if(na)n.fromBufferAttribute(na,i).applyMatrix3(normal).normalize();else n.set(0,1,0);
              floats[k]=v.x;floats[k+1]=v.y;floats[k+2]=v.z;floats[k+3]=n.x;floats[k+4]=n.y;floats[k+5]=n.z;
              floats[k+6]=color[0]*(m.vertexColors&&ca?ca.getX(i):1);
              floats[k+7]=color[1]*(m.vertexColors&&ca?ca.getY(i):1);
              floats[k+8]=color[2]*(m.vertexColors&&ca?ca.getZ(i):1);
              used++;
            }triangles++;
          }
        }
      }
    }
    function walk(o,inv,skip,root){
      if(skip.has(o)||(!root&&!o.visible))return;
      if(o.isMesh)mesh(o,inv);
      o.children.forEach(function(c){walk(c,inv,skip,false);});
    }
    var identity=new T.Matrix4();
    roots.forEach(function(root){if(root){root.updateMatrixWorld(true);walk(root,identity,new Set(),true);}});
    flush();
    robots.forEach(function(r,i){
      if(!r||!r.group)return;id=i;r.group.updateMatrixWorld(true);
      var inv=new T.Matrix4().copy(r.group.matrixWorld).invert();
      walk(r.group,inv,new Set([r.ring,r.shadow,r.label,r.iconHolder,r.kart]),true);flush();
    });
    if(!counts[-1]||robots.length<1||robots.some(function(r,i){return r&&!counts[i];}))throw Error('Missing original geometry');
    var end=new Uint8Array(8);new DataView(end.buffer).setInt32(0,-2,true);
    if(!sink(end))throw Error('Scene commit failed');
    return {triangles:triangles,bytes:total+8,robots:robots.length,counts:counts};
  }
  global.GtpVillageExport={collect:collect,transfer:function(roots,robots,bridge){
    if(!bridge.villageBegin())throw Error('Could not start scene import');
    try{
      var out=collect(roots,robots,function(bytes){return bridge.villageBlock(encode(bytes));});
      if(!bridge.villageEnd(JSON.stringify(out)))throw Error('Could not finish scene import');
      return out;
    }catch(e){bridge.villageAbort(String(e.message||e));throw e;}
  }};
})(typeof window!=='undefined'?window:globalThis);
