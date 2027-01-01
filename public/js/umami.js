(function() {
  var src = 'https://cloud.umami.is/script.js';

  // Umami 官方脚本自带 SPA 追踪：会 hook history.pushState / replaceState 与 popstate，
  // 站内路由切换时自动补发 pageview，因此这里只需注入一次。
  // 不要监听 astro:page-load 删除重建脚本：该事件在首次加载时也会触发，
  // 会让每次进入页面统计两次；旧脚本实例已注册的 history 监听不会随元素移除而消失，
  // 站内跳转时还会不断叠加。
  if (document.querySelector('script[src="' + src + '"]')) return;

  var script = document.createElement('script');
  script.defer = true;
  script.src = src;
  script.setAttribute('data-website-id', 'e0731142-1356-46da-bd26-dcf10e752ba7');
  document.head.appendChild(script);
})();
