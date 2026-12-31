import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import postcss from 'postcss';

test('desktop grid spans never create implicit tracks on narrow shelves',()=>{
 const css=postcss.parse(readFileSync(new URL('../src/playroom.css',import.meta.url),'utf8'));
 let spans=0,mobileFull=false,mobileGrid=false,tabletOdd=false;
 css.walkDecls(decl=>{
  const rule=decl.parent;if(rule.type!=='rule')return;
  const media=rule.parent.type==='atrule'&&rule.parent.name==='media'?rule.parent.params:'';
  if(rule.selector.includes('.game-card')&&decl.prop==='grid-column'&&decl.value.startsWith('span')){
   assert.equal(media,'(min-width:1001px)','card span escaped desktop breakpoint: '+rule.selector);
   spans++;
  }
  if(media==='(max-width:520px)'&&rule.selector==='.game-grid > .game-card'&&decl.prop==='grid-column'&&decl.value==='1/-1')mobileFull=true;
  if(media==='(max-width:520px)'&&rule.selector==='.game-grid'&&decl.prop==='grid-template-columns'&&decl.value==='minmax(0,1fr)')mobileGrid=true;
  if(media==='(min-width:521px) and (max-width:1000px)'&&rule.selector.includes(':last-child:nth-child(odd)')&&decl.prop==='grid-column')tabletOdd=true;
 });
 assert.ok(spans>=4);assert.ok(mobileFull);assert.ok(mobileGrid);assert.ok(tabletOdd);
});
