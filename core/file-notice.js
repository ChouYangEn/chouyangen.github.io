// 直接雙擊 HTML（file://）時瀏覽器會擋掉 module，頁面只剩空殼；在這裡說明怎麼打開。一般 script，不能用 import。
if (location.protocol === 'file:') {
  addEventListener('DOMContentLoaded', function () {
    var live = 'https://chouyangen.github.io/' + (location.pathname.split('/').pop() || '');   // the site's pages all sit in the root
    var box = document.createElement('div');
    box.setAttribute('role', 'alert');
    box.style.cssText = 'position:fixed;z-index:99999;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,calc(100% - 40px));box-sizing:border-box;padding:28px;border-radius:10px;background:#fff;color:#1b1b1b;font:16px/1.8 system-ui,"Noto Sans TC",sans-serif;box-shadow:0 20px 80px #000a';
    box.innerHTML = '<strong style="font-size:20px">這一頁不能直接雙擊打開</strong><br>請到專案最外層的資料夾，雙擊 <b>preview.cmd</b>。<br>或看線上版：<a style="color:#0b57d0;word-break:break-all"></a>';
    var link = box.querySelector('a');
    link.href = link.textContent = live;
    document.body.append(box);
  });
}
