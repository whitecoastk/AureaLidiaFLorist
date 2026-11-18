import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {sniffImage,compressImage,TARGET_BYTES} from '../src/image.mjs';
import {HttpError} from '../src/http.mjs';

// Imagen con ruido: comprime mal, como una foto real con mucho detalle.
const noisy=(width,height,format='jpeg')=>sharp({create:{width,height,channels:3,noise:{type:'gaussian',mean:128,sigma:70}}})[format](format==='jpeg'?{quality:96}:{}).toBuffer();

test('sniffImage reconoce el contenido real y no la extensión',async()=>{
  assert.equal(sniffImage(await noisy(40,40,'jpeg')),'jpeg');assert.equal(sniffImage(await noisy(40,40,'png')),'png');assert.equal(sniffImage(await noisy(40,40,'webp')),'webp');
  for(const fake of ['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>','GIF89a....','%PDF-1.7','<html>','MZ\u0090\u0000','', 'RIFF1234WAVEfmt '])assert.equal(sniffImage(Buffer.from(fake,'latin1')),null,fake.slice(0,12));
  assert.equal(sniffImage(Buffer.from([0xff,0xd8])),null);assert.equal(sniffImage(null),null);
});
test('una foto grande queda en JPEG de ~300 KB o menos, con lado máximo de 1600 px',async()=>{
  const original=await noisy(3200,2400);
  assert.ok(original.length>2*1024*1024,'la imagen de prueba debe ser grande');
  const result=await compressImage(original,{sharp});
  assert.ok(result.buffer.length<=TARGET_BYTES,'pesa '+result.buffer.length);
  assert.equal(sniffImage(result.buffer),'jpeg');assert.ok(Math.max(result.width,result.height)<=1600);assert.equal(result.mimeType,'image/jpeg');
  assert.ok(Math.abs(result.width/result.height-4/3)<0.02,'conserva la proporción');
});
test('una foto pequeña no se agranda y PNG con transparencia o WebP se convierten a JPEG',async()=>{
  const small=await compressImage(await noisy(300,200),{sharp});
  assert.equal(small.width,300);assert.equal(small.height,200);
  const png=await sharp({create:{width:500,height:500,channels:4,background:{r:255,g:0,b:0,alpha:0.4}}}).png().toBuffer();
  assert.equal(sniffImage((await compressImage(png,{sharp})).buffer),'jpeg');
  assert.equal(sniffImage((await compressImage(await noisy(600,400,'webp'),{sharp})).buffer),'jpeg');
});
test('se eliminan los metadatos (ubicación incluida) y se respeta la orientación de la cámara',async()=>{
  const withExif=await sharp({create:{width:400,height:200,channels:3,background:'#888888'}}).withExif({IFD0:{Copyright:'Ana',Make:'Cámara'},IFD3:{GPSLatitudeRef:'N',GPSLatitude:'19/1 25/1 0/1'}}).withMetadata({orientation:6}).jpeg().toBuffer();
  const before=await sharp(withExif).metadata();assert.ok(before.exif,'la imagen de prueba lleva EXIF');assert.equal(before.orientation,6);
  const result=await compressImage(withExif,{sharp}),after=await sharp(result.buffer).metadata();
  assert.equal(after.exif,undefined);assert.equal(after.icc,undefined);assert.equal(after.orientation,undefined);
  // Orientación 6 = girada 90°: la imagen entregada ya viene derecha (alto > ancho).
  assert.equal(result.width,200);assert.equal(result.height,400);
});
test('archivos que no son imagen, truncados o desmesurados se rechazan con un mensaje claro',async()=>{
  const reject=async buffer=>assert.rejects(compressImage(buffer,{sharp}),error=>error instanceof HttpError&&error.status===400&&error.code==='image');
  await reject(Buffer.from('esto no es una imagen'));
  await reject(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'));
  await reject((await noisy(400,400)).subarray(0,300));
  // Cabecera de JPEG válida seguida de basura.
  await reject(Buffer.concat([Buffer.from([0xff,0xd8,0xff,0xe0]),Buffer.alloc(2000,7)]));
  // "Bomba" de píxeles: pocos bytes, dimensiones enormes.
  const bomb=await sharp({create:{width:12000,height:12000,channels:3,background:'#ffffff'}}).png({compressionLevel:9}).toBuffer();
  assert.ok(bomb.length<2*1024*1024);await reject(bomb);
});
