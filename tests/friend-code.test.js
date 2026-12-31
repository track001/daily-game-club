import test from 'node:test';
import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import pngjs from 'pngjs';
import {parseInvite} from '../src/friend-code.js';
const code='00000000-0000-4000-9100-000000000001';
const link='https://track001.github.io/daily-game-club/?friend='+code;
test('friend links, UUIDs and readable short codes identify the same kind of invite',()=>{
 assert.deepEqual(parseInvite(link),{code});
 assert.deepEqual(parseInvite(code),{code});
 assert.deepEqual(parseInvite('abcd - ef12 - 3456'),{short:'ABCDEF123456'});
 assert.equal(parseInvite('bad code'),null);
});
test('generated QR independently decodes to the exact invitation URL',async()=>{
 const data=await QRCode.toBuffer(link,{width:250,margin:4,errorCorrectionLevel:'M',color:{dark:'#152820',light:'#fdf8e9'}});
 const png=pngjs.PNG.sync.read(data);
 const decoded=jsQR(new Uint8ClampedArray(png.data),png.width,png.height);
 assert.equal(decoded?.data,link);
});
