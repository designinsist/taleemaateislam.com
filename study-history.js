(() => {
  const key = 'tei.study.v1';
  let memory = {};
  let temporary = false;

  function read() {
    try {
      if (!temporary) memory = JSON.parse(localStorage.getItem(key) || '{}') || {};
    } catch {
      temporary = true;
    }
    return Object.fromEntries(['history', 'saved', 'done'].map(name =>
      [name, Array.isArray(memory[name]) ? memory[name] : []]));
  }

  function change(name, id) {
    const state = read();
    const items = state[name].filter(item => item !== id);
    if (name === 'history' || !state[name].includes(id)) items.unshift(id);
    state[name] = items;
    memory = state;
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      temporary = true;
    }
    return state;
  }

  window.studyState = {read, change, temporary: () => temporary};
  window.recordLesson = id => change('history', id);
  const link = document.getElementById('continue-study');
  if (link) {
    function refresh() {
      const id = read().history[0];
      link.href = 'dars-e-quran.html' + (id ? '#lesson-' + encodeURIComponent(id) : '');
      link.textContent = id ? 'Continue Learning' : 'Begin Dars-e-Quran';
    }
    refresh();
    window.addEventListener('pageshow', refresh);
    window.addEventListener('storage', refresh);
  }
})();
