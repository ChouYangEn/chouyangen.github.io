// The "open this in your browser" notice (games/shared/inapp.js): which in-app browsers it recognises, when it shows, and the way out per app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectInApp, shouldWarn, escapeLink, withParam, cleanHref, pickLang, APP_NAMES, words, DISMISS_DAYS } from '../games/shared/inapp.js';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const AND = 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UD1A.230803.041; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.193 Mobile Safari/537.36';
const UA = {
  lineIos: `${IOS} Safari Line/13.20.0`,
  lineAndroid: `${AND} Line/13.21.0/IAB`,
  fbIos: `${IOS} [FBAN/FBIOS;FBAV/440.0.0.30.112;FBBV/558939920;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.1;FBSS/3;FBID/phone;FBLC/zh_TW;FBOP/5;FBRV/0]`,
  fbAndroid: `${AND} [FB_IAB/FB4A;FBAV/440.0.0.31.105;]`,
  messengerIos: `${IOS} LightSpeed [FBAN/MessengerForiOS;FBAV/440.0.0.33.107;FBBV/559020570;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.1;FBSS/3;FBCR/;FBID/phone;FBLC/zh_TW;FBOP/0]`,
  messengerAndroid: `${AND} [FB_IAB/Orca-Android;FBAV/440.0.0.24.110;]`,
  instagramIos: `${IOS} Instagram 307.0.2.17.106 (iPhone14,5; iOS 17_1; zh_TW; zh-Hant; scale=3.00; 1170x2532; 532186223)`,
  instagramAndroid: `${AND} Instagram 307.0.0.34.111 Android (34/14; 420dpi; 1080x2400; Google/google; Pixel 8; shiba; shiba; zh_TW; 532186224)`,
  threadsAndroid: `${AND} Barcelona 307.0.0.38.109 Android (34/14; 420dpi; 1080x2400; Google/google; Pixel 8; shiba; shiba; zh_TW; 532186240)`,
  threadsIos: `${IOS} Barcelona 307.0.0.13.109 (iPhone14,5; iOS 17_1; zh_TW; zh-Hant; scale=3.00; 1170x2532; 532186222) NW/3`,
  telegramAndroid: `${AND} Telegram-Android/10.3.2 (Google Pixel 8; Android 14; SDK 34; HIGH)`,
  wechatIos: `${IOS} MicroMessenger/8.0.42(0x18002a2f) NetType/WIFI Language/zh_TW`,
  wechatAndroid: `${AND} XWEB/1160065 MMWEBSDK/20231202 MMWEBID/7140 MicroMessenger/8.0.47.2560(0x28002F30) WeChat/arm64 Weixin NetType/WIFI Language/zh_TW ABI/arm64`,
  kakao: `${IOS} KAKAOTALK 10.4.3`,
  tiktok: `${AND} musical_ly_2023203030 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/32.3.3 ByteLocale/zh-Hant`,
};
const NORMAL = {
  safariIos: `${IOS.replace('Mobile/15E148', 'Version/17.1 Mobile/15E148')} Safari/604.1`,
  chromeIos: `${IOS} CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1`,
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.193 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36',
  firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:121.0) Gecko/121.0 Firefox/121.0',
  chromeDesktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
};

test('recognises each in-app browser and its phone system', () => {
  const expect = {
    lineIos: ['line', 'ios'], lineAndroid: ['line', 'android'], fbIos: ['facebook', 'ios'], fbAndroid: ['facebook', 'android'],
    messengerIos: ['messenger', 'ios'], messengerAndroid: ['messenger', 'android'], instagramIos: ['instagram', 'ios'], instagramAndroid: ['instagram', 'android'],
    threadsAndroid: ['threads', 'android'], threadsIos: ['threads', 'ios'], telegramAndroid: ['telegram', 'android'], wechatIos: ['wechat', 'ios'],
    wechatAndroid: ['wechat', 'android'], kakao: ['kakaotalk', 'ios'], tiktok: ['tiktok', 'android'],
  };
  for (const [k, [app, os]] of Object.entries(expect)) assert.deepEqual(detectInApp(UA[k]), { app, os }, k);
});

test('normal browsers and computers are left alone', () => {
  for (const [k, ua] of Object.entries(NORMAL)) {
    const found = detectInApp(ua);
    assert.equal(found.app, null, k);
    assert.equal(shouldWarn(found), false, k);
  }
  assert.deepEqual(detectInApp(undefined), { app: null, os: 'other' });
});

test('an unnamed Android WebView is still an in-app browser; Telegram is found by its hint; an iPad in desktop mode is iOS', () => {
  assert.deepEqual(detectInApp(AND), { app: 'webview', os: 'android' });
  assert.deepEqual(detectInApp(`${IOS} Safari/604.1`, { telegram: true }), { app: 'telegram', os: 'ios' });
  assert.deepEqual(detectInApp(`${NORMAL.safariMac} Line/13.20.0`, { touchMac: true }), { app: 'line', os: 'ios' });
  assert.equal(shouldWarn(detectInApp(`${NORMAL.safariMac} Line/13.20.0`)), false, 'LINE on a computer opens the real browser already');
});

test('"Got it" hides the notice for DISMISS_DAYS, then it comes back', () => {
  const now = Date.UTC(2026, 11, 16), found = detectInApp(UA.lineIos);
  assert.equal(shouldWarn(found, null, now), true);
  assert.equal(shouldWarn(found, String(now - 86400000), now), false);
  assert.equal(shouldWarn(found, String(now - (DISMISS_DAYS + 1) * 86400000), now), true);
  assert.equal(shouldWarn(found, 'garbage', now), true);
});

test('the way out: LINE opens the default browser itself; Android goes to Chrome; iOS tries Safari; all keep the address', () => {
  const page = 'https://chouyangen.github.io/games/sky-hop/?ref=share#top';
  const line = escapeLink(detectInApp(UA.lineAndroid), page);
  assert.deepEqual(line, { href: 'https://chouyangen.github.io/games/sky-hop/?ref=share&openExternalBrowser=1#top', sure: true });
  assert.equal(escapeLink(detectInApp(UA.lineIos), page).href, line.href);
  const fb = escapeLink(detectInApp(UA.fbAndroid), page);
  assert.equal(fb.sure, false);
  assert.match(fb.href, /^intent:\/\/chouyangen\.github\.io\/games\/sky-hop\/\?ref=share#Intent;scheme=https;package=com\.android\.chrome;S\.browser_fallback_url=https%3A%2F%2Fchouyangen\.github\.io%2Fgames%2Fsky-hop%2F%3Fref%3Dshare%23top;end$/);
  assert.deepEqual(escapeLink(detectInApp(UA.instagramIos), page), { href: `x-safari-${page}`, sure: false });
  assert.equal(escapeLink(detectInApp(UA.kakao), page).href, `kakaotalk://web/openExternal?url=${encodeURIComponent(page)}`);
  assert.equal(escapeLink(detectInApp(UA.instagramIos), 'http://127.0.0.1:8000/games/sky-hop/'), null, 'no Safari scheme for plain http');
  // opening it again from the escape link does not pile up the parameter
  assert.equal(cleanHref(line.href), page);
  assert.equal(withParam(line.href, 'openExternalBrowser', '1'), line.href);
});

test('every app has a name and every word has zh and en', () => {
  for (const [, re] of Object.entries(UA)) assert.ok(APP_NAMES[detectInApp(re).app]);
  assert.ok(APP_NAMES.webview);
  for (const [k, w] of Object.entries(words)) { assert.ok(w.zh && w.en, k); }
  assert.equal(pickLang('?lang=en', 'zh', 'zh-TW'), 'en');
  assert.equal(pickLang('', null, 'zh-TW'), 'zh');
});

test('every game gets it through promo.js, the games hub loads it, and it builds no HTML from strings and fetches nothing', () => {
  assert.match(read('games/shared/promo.js'), /^import '\.\/inapp\.js';$/m);
  assert.match(read('games/index.html'), /<script type="module" src="games\/shared\/inapp\.js"><\/script>/);
  const code = read('games/shared/inapp.js').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|fetch\(|XMLHttpRequest|sendBeacon|import\(/);
});
