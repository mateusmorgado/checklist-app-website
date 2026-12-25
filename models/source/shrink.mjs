// Makes the small web models from the full 3D exports: node shrink.mjs <folder with the exports>. Writes out/robot.glb and out/alex.glb.
// npm i sharp meshoptimizer @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {weld,simplify,dedup,prune,meshopt,textureCompress,listTextureSlots,quantize} from '@gltf-transform/functions';import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer';import sharp from 'sharp';import fs from 'fs';
await MeshoptEncoder.ready;await MeshoptSimplifier.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
fs.mkdirSync('out',{recursive:true});
for(const [f,o] of [['copilot-robot','robot'],['alex-classic','alex']]){const d=await io.read(`${process.argv[2]}/${f}/${f}.glb`);const r=d.getRoot();
 for(const t of r.listTextures())console.log(o,t.getSize(),t.getImage().length,listTextureSlots(t));
 const near=(n,x,y)=>{const t=n.getTranslation();return Math.abs(t[0]-x)<.02&&Math.abs(t[1]-y)<.02};
 const char=r.listScenes()[0].listChildren()[0].listChildren()[0];char.setName('char');
 const pivots=n=>n.listChildren().some(c=>near(c,-.49,1));const body=char.listChildren().find(pivots);body.setName('body');
 for(const c of body.listChildren()){if(near(c,-.49,1))c.setName('armL');else if(near(c,.49,1))c.setName('armR');else if(near(c,0,1.13)&&c.listChildren().length)c.setName('head')}
 const h=body.listChildren().find(c=>c.getName()=='head');for(const c of h.listChildren()[0].listChildren()){const t=c.getTranslation();if(!c.getMesh()&&Math.abs(Math.abs(t[0])-(o=='robot'?.18:.2))<.02&&t[2]>.38)c.setName(t[0]<0?'eyeL':'eyeR')}
 // fine fabric maps are invisible at web size; keep only colour maps
 for(const m of r.listMaterials()){m.setNormalTexture(null);m.setMetallicRoughnessTexture(null);m.setOcclusionTexture(null);for(const e of m.listExtensions())if(/bump/.test(e.extensionName))m.setExtension(e.extensionName,null)}
 for(const e of r.listExtensionsUsed())if(/bump/.test(e.extensionName))e.dispose();
 await d.transform(dedup(),weld(),simplify({simplifier:MeshoptSimplifier,ratio:.35,error:.004}),prune({keepLeaves:true}),textureCompress({encoder:sharp,targetFormat:'webp',quality:80}),meshopt({encoder:MeshoptEncoder,level:'high'}));
 let t=0;const w=n=>{const m=n.getMesh();if(m)for(const p of m.listPrimitives())t+=p.getIndices().getCount()/3;n.listChildren().forEach(w)};r.listScenes()[0].listChildren().forEach(w);
 await io.write(`out/${o}.glb`,d);console.log(o,'tris',t,fs.statSync(`out/${o}.glb`).size)}
