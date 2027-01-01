(function() {
  var src = 'https://cloud.umami.is/script.js';
  if (document.querySelector('script[src="' + src + '"]')) return;

  var script = document.createElement('script');
  script.defer = true;
  script.src = src;
  script.setAttribute('data-website-id', 'e0731142-1356-46da-bd26-dcf10e752ba7');
  document.head.appendChild(script);
})();
