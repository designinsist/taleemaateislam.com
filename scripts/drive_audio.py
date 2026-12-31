"""Import consecutive lessons from a dedicated public folder for the current Surah."""
import html
import json
import os
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen


def files(folder):
    token = ''
    while True:
        query = urlencode({
            'q': f"'{folder}' in parents and trashed = false and mimeType = 'audio/mpeg'",
            'fields': 'nextPageToken,files(id,name)',
            'pageSize': 100,
            'pageToken': token,
        })
        request = Request('https://www.googleapis.com/drive/v3/files?' + query,
                          headers={'X-Goog-Api-Key': os.environ['DRIVE_API_KEY']})
        with urlopen(request, timeout=30) as response:
            page = json.load(response)
        yield from page['files']
        token = page.get('nextPageToken')
        if not token:
            return


def import_audio(source, current, date, listing):
    name = current['name'].removeprefix('Surah ')
    start = source.index('<article class="surah-card updating"')
    end = source.index('</article>', start)
    section = source[start:end]
    prefix = r'Ayah \((?:Surah )?' + re.escape(name) + r'\) '
    ranges = re.findall(prefix + r'(\d+)(?:-(\d+))?</div>', section)
    last = int(ranges[-1][1] or ranges[-1][0]) if ranges else 0
    rows, cards, pending = [], [], []
    for item in listing:
        match = re.fullmatch(prefix + r'(\d+)(?:-(\d+))?(?: M)?\.mp3', item['name'], re.I)
        if match and item['id'] not in source:
            pending.append((int(match[1]), int(match[2] or match[1]), item['id']))
    for first, final, file_id in sorted(pending):
        if first != last + 1 or final < first or not re.fullmatch(r'[\w-]{15,}', file_id):
            raise ValueError('Review audio range or duplicate for ' + name)
        request = Request('https://drive.google.com/uc?export=download&id=' + file_id, method='HEAD')
        with urlopen(request, timeout=30) as response:
            if response.headers.get_content_type() != 'audio/mpeg':
                raise ValueError('Check public access for ' + file_id)
        last = final
        verses = str(first) if first == final else f'{first}-{final}'
        rows.append(f'''
                <div class="audio-row">
                  <div class="audio-label">Ayah ({name}) {verses}</div>
                  <div class="lazy-player" data-id="{file_id}">
                    <button class="play-btn" onclick="loadPlayer(this)">▶ Play Audio</button>
                  </div>
                </div>''')
        cards.insert(0, f'''          <article class="update-card" data-update-id="audio-{file_id}">
            <span class="update-date">{date.strftime('%B')} {date.day}, {date.year}</span>
            <div>
              <h2>New Surah {html.escape(name, quote=False)} Audio Lesson</h2>
              <p>Listen to the explanation of {'verse' if first == final else 'verses'} {verses.replace('-', '–')}.</p>
            </div>
            <a class="update-link" href="dars-e-quran.html">Listen</a>
          </article>

''')
    if not rows:
        return source, []
    pos = start + section.rindex('\n              </div>')
    return source[:pos] + '\n'.join(rows) + source[pos:], cards
