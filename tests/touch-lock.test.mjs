// The phone layer every game loads (games/shared/touch-lock.js): which finger moves it cancels so the page is never pulled or scrolled.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lockedOverflow, canScroll, blockMove } from '../games/shared/touch-lock.js';

test('a page whose html or body hides its overflow is a locked game page', () => {
  assert.equal(lockedOverflow('hidden', 'hidden'), true);
  assert.equal(lockedOverflow('visible', 'hidden'), true);
  assert.equal(lockedOverflow('clip', 'visible'), true);
  assert.equal(lockedOverflow('visible', 'visible'), false);   // the playground notes scroll
  assert.equal(lockedOverflow('auto', 'visible'), false);
});

const box = (o = {}) => ({ overflowX: 'visible', overflowY: 'auto', scrollTop: 0, scrollLeft: 0, scrollHeight: 500, scrollWidth: 100, clientHeight: 200, clientWidth: 100, ...o });
test('an inner panel scrolls until its edge, then the move is no longer its', () => {
  assert.equal(canScroll(box(), 0, -10), true);                     // finger up: more content below
  assert.equal(canScroll(box(), 0, 10), false);                     // finger down at the top: that is a pull on the page
  assert.equal(canScroll(box({ scrollTop: 50 }), 0, 10), true);
  assert.equal(canScroll(box({ scrollTop: 300 }), 0, -10), false);  // at the bottom
  assert.equal(canScroll(box({ overflowY: 'hidden' }), 0, -10), false);
  assert.equal(canScroll(box({ scrollHeight: 200 }), 0, -10), false); // nothing to scroll
  assert.equal(canScroll(box({ overflowX: 'auto', scrollWidth: 300 }), -10, 2), true);
  assert.equal(canScroll(box({ overflowX: 'auto', scrollWidth: 300 }), 10, 2), false);
});

test('on a game page every move that scrolls nothing inside is cancelled; fields, sliders and inner scrolling are left alone', () => {
  assert.equal(blockMove({ locked: true, field: false, scroller: false, noTouch: false }), true);
  assert.equal(blockMove({ locked: true, field: false, scroller: true, noTouch: false }), false);
  assert.equal(blockMove({ locked: true, field: true, scroller: false, noTouch: true }), false);
});

test('on a page that scrolls only the game surface (touch-action: none) is held still', () => {
  assert.equal(blockMove({ locked: false, field: false, scroller: false, noTouch: false }), false);
  assert.equal(blockMove({ locked: false, field: false, scroller: false, noTouch: true }), true);
});
