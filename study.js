(() => {
  const get = id => document.getElementById('study-' + id);
  const library = document.getElementById('study');
  const classic = document.getElementById('audio-list');
  const surah = get('surah');
  const query = get('query');
  const format = get('format');
  const view = get('view');
  const player = get('player');
  const lessons = new Map();
  const groups = [];
  const state = window.studyState;
  const pageSize = 15;
  let limit = pageSize;

  function normalize(value) {
    return value.toLowerCase().replace(/['’]/g, '').replace(/[-–—(),|:]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function add(group, type, id, title) {
    const kind = type === 'Urdu Translation' ? 'translation' : type.toLowerCase();
    const key = kind + '-' + id;
    const text = normalize([group.name, group.arabic, title].join(' '));
    lessons.set(key, {group, type, id, title, key, text});
  }

  for (const card of classic.querySelectorAll('.surah-card')) {
    const group = {
      name: card.querySelector('.surah-name').textContent.trim(),
      arabic: card.querySelector('.surah-icon')?.textContent.trim() || '',
      number: Number(card.querySelector('.surah-meta')?.textContent.match(/\d+/)?.[0]),
      id: card.id
    };
    groups.push(group);
    surah.add(new Option(group.name + '  ·  ' + group.arabic, group.id));
    for (const node of card.querySelectorAll('.lazy-player[data-id]')) {
      const label = node.closest('.audio-row')?.querySelector('.audio-label');
      add(group, 'Audio', node.dataset.id, label?.textContent.trim() || group.name);
    }
    const playlist = window.videoLibrary['dars-e-quran-videos.html'].find(p => p.surahNo === group.number);
    if (playlist) {
      for (const video of playlist.videos) add(group, 'Video', video.id, video.title);
    }
  }
  for (const video of window.videoLibrary['quran-urdu-translation.html'][0].videos) {
    const group = groups.find(g => normalize(video.title).includes(normalize(g.name)));
    add(group || {name: 'Quran', arabic: '', id: ''}, 'Urdu Translation', video.id, video.title);
  }

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function button(text, handler, pressed) {
    const node = element('button', text);
    node.onclick = handler;
    if (pressed !== undefined) node.setAttribute('aria-pressed', pressed);
    return node;
  }

  function matches(item, term) {
    if (/^\d+$/.test(term)) {
      const range = item.title.match(/(\d+)\s*[-–—]\s*(\d+)/);
      if (range && +term >= +range[1] && +term <= +range[2]) return true;
      return item.text.split(' ').includes(term);
    }
    return item.text.includes(term);
  }

  async function share(item) {
    const url = new URL(location.href);
    url.hash = 'lesson-' + item.key;
    try {
      if (navigator.share) await navigator.share({title: item.title, url: url.href});
      else {
        await navigator.clipboard.writeText(url.href);
        get('message').textContent = 'Lesson link copied.';
      }
    } catch (error) {
      if (error.name !== 'AbortError') window.prompt('Copy this lesson link', url.href);
    }
  }

  function actions(item, data) {
    const row = element('div', '');
    row.className = 'study-actions';
    for (const [name, off, on] of [['saved', 'Bookmark', 'Bookmarked'], ['done', 'Mark complete', 'Completed ✓']]) {
      const active = data[name].includes(item.key);
      row.append(button(active ? on : off, () => {
        state.change(name, item.key);
        render();
      }, active));
    }
    row.append(button('Share', () => share(item)));
    return row;
  }

  function closePlayer() {
    player.replaceChildren();
    player.hidden = true;
    delete player.dataset.key;
  }

  function play(item) {
    window.recordLesson(item.key);
    history.replaceState(null, '', '#lesson-' + item.key);
    const frame = document.createElement('iframe');
    const audio = item.type === 'Audio';
    frame.className = audio ? 'study-audio' : 'study-video';
    frame.title = item.title;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture';
    frame.allowFullscreen = true;
    frame.src = audio ? 'https://drive.google.com/file/d/' + encodeURIComponent(item.id) + '/preview'
      : 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(item.id) + '?rel=0&autoplay=1';
    player.dataset.key = item.key;
    player.hidden = false;
    player.replaceChildren(button('Close player', () => {
      closePlayer();
      history.replaceState(null, '', '#study');
      render();
    }), element('h3', item.title), frame, element('div', ''));
    render();
    player.scrollIntoView({block: 'start'});
  }

  function render() {
    const data = state.read();
    if (state.temporary()) get('storage').textContent = 'Browser storage is unavailable. Progress lasts for this page visit.';
    const last = data.history.map(key => lessons.get(key)).find(Boolean);
    get('resume').replaceChildren();
    if (last && player.hidden) {
      get('resume').append(button('Continue learning · ' + last.type + ' · ' + last.title, () => play(last)));
    }
    if (!player.hidden) player.lastChild.replaceChildren(actions(lessons.get(player.dataset.key), data));
    const scope = [...lessons.values()].filter(item =>
      (!surah.value || item.group.id === surah.value) && (!format.value || item.type === format.value));
    const count = scope.filter(item => data.done.includes(item.key)).length;
    get('progress').max = scope.length || 1;
    get('progress').value = count;
    get('count').textContent = count + ' of ' + scope.length + ' lessons completed';
    const terms = normalize(query.value).split(' ').filter(t => !/^(ayah|ayat|verse|verses)$/.test(t));
    const results = scope.filter(item => {
      if (view.value === 'Bookmarks' && !data.saved.includes(item.key)) return false;
      if (view.value === 'History' && !data.history.includes(item.key)) return false;
      if (view.value === 'Completed' && !data.done.includes(item.key)) return false;
      if (view.value === 'Unfinished' && data.done.includes(item.key)) return false;
      return terms.every(term => matches(item, term));
    });
    if (view.value === 'History') results.sort((a,b) => data.history.indexOf(a.key) - data.history.indexOf(b.key));
    get('message').textContent = results.length ? results.length + (results.length === 1 ? ' lesson' : ' lessons')
      : 'No matching lessons. Try another format or reset the filters.';
    const list = get('results');
    list.replaceChildren();
    for (const item of results.slice(0, limit)) {
      const article = element('article', '');
      const heading = element('div', '');
      const title = element('h3', item.title);
      title.dir = 'auto';
      heading.append(element('small', item.group.name + ' · ' + item.type), title);
      const open = button(item.type === 'Audio' ? '▶ Listen' : '▶ Watch', () => play(item));
      open.className = 'study-play';
      article.append(heading, open, actions(item, data));
      list.append(article);
    }
    get('more').hidden = results.length <= limit;
  }

  function route() {
    const hash = location.hash.slice(1);
    const group = groups.find(g => g.id === hash);
    const useClassic = hash === 'audio-list' || Boolean(group);
    classic.hidden = !useClassic;
    library.hidden = useClassic;
    closePlayer();
    if (useClassic) {
      if (group) jumpToSurah(null, hash);
      else classic.scrollIntoView();
      return;
    }
    for (const frame of classic.querySelectorAll('.lazy-player iframe')) {
      const playButton = button('▶ Play Audio', event => loadPlayer(event.currentTarget));
      playButton.className = 'play-btn';
      frame.parentElement.replaceChildren(playButton);
    }
    const item = hash.startsWith('lesson-') && lessons.get(hash.slice(7));
    if (item) {
      surah.value = item.group.id;
      format.value = item.type;
      play(item);
    } else {
      render();
      if (hash.startsWith('lesson-')) get('message').textContent = 'This lesson is no longer available.';
      if (hash) library.scrollIntoView();
    }
  }

  get('back').hidden = false;
  for (const input of [surah, query, view, format]) {
    input.oninput = () => {
      limit = pageSize;
      render();
    };
  }
  get('reset').onclick = () => {
    query.value = surah.value = format.value = '';
    view.selectedIndex = 0;
    limit = pageSize;
    render();
  };
  get('more').onclick = () => { limit += pageSize; render(); };
  window.addEventListener('storage', render);
  window.addEventListener('hashchange', route);
  route();
})();
