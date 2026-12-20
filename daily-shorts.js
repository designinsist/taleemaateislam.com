(function () {
  'use strict';

  var DAILY_SHORTS = window.videoLibrary["yaqeen-ka-safar-shorts.html"][0].videos.map(item => item.id).reverse();

  function buildEmbedUrl(videoId) {
    return 'https://www.youtube-nocookie.com/embed/' +
      encodeURIComponent(videoId) +
      '?rel=0&modestbranding=1&playsinline=1';
  }

  function buildTitle(index, total) {
    return 'Yaqeen Ka Safar Short ' + (index + 1) + ' of ' + total;
  }

  function buildStatus(index, total) {
    return 'Short ' + (index + 1) + ' / ' + total;
  }

  function updateHeroShort() {
    var wrap = document.querySelector('.hero-short-wrap');
    var frame = wrap && wrap.querySelector('iframe');
    var prevButton = wrap && wrap.querySelector('[data-short-prev]');
    var nextButton = wrap && wrap.querySelector('[data-short-next]');
    var status = wrap && wrap.querySelector('[data-short-status]');
    if (!wrap || !frame || !DAILY_SHORTS.length) return;

    var orderedShorts = DAILY_SHORTS.slice().reverse();
    var activeIndex = 0;
    var total = orderedShorts.length;

    function setActive(index) {
      activeIndex = (index + total) % total;

      var videoId = orderedShorts[activeIndex];
      var title = buildTitle(activeIndex, total);

      frame.src = buildEmbedUrl(videoId);
      frame.title = title;
      wrap.setAttribute('aria-label', title);

      if (status) status.textContent = buildStatus(activeIndex, total);
      if (prevButton) prevButton.disabled = total <= 1;
      if (nextButton) nextButton.disabled = total <= 1;
    }

    if (prevButton && !prevButton.dataset.bound) {
      prevButton.dataset.bound = 'true';
      prevButton.addEventListener('click', function () { setActive(activeIndex - 1); });
    }

    if (nextButton && !nextButton.dataset.bound) {
      nextButton.dataset.bound = 'true';
      nextButton.addEventListener('click', function () { setActive(activeIndex + 1); });
    }

    setActive(activeIndex);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateHeroShort);
  } else {
    updateHeroShort();
  }
})();
