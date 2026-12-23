"""Run from repository root. Default is a read-only playlist preview."""
import argparse
import html
import json
import os
import drive_audio
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

LIBRARY = 'video-library.js'
PREFIX = 'window.videoLibrary = '
DARS = 'dars-e-quran-videos.html'
YAQEEN = 'yaqeen-ka-safar-shorts.html'
UPDATES = 'latest-updates.html'
KNOWN_HIDDEN = {'YK_wMxPgnng', '4rzWIJM1RW0', '_OZEZkA-biU', '7D6MPAfIZe4'}
FETCH_ATTEMPTS = 3


def fetch_once(group):
    result = subprocess.run([
        sys.executable, '-m', 'yt_dlp', '--ignore-config', '--flat-playlist',
        '--abort-on-error', '-J', 'https://www.youtube.com/playlist?list=' + group['playlistId']
    ], capture_output=True, text=True, timeout=120, check=True)
    data = json.loads(result.stdout)
    entries = data['entries']
    if (data['id'] != group['playlistId'] or not entries
            or re.search('incomplete|unable to download|giving up|failed to download', result.stderr, re.I)):
        raise ValueError('Incomplete response for ' + group['name'])
    videos = []
    for entry in entries:
        title = (entry.get('title') or '').strip()
        if entry['id'] in KNOWN_HIDDEN or entry.get('availability') == 'private' or title.lower() in (
                '[private video]', '[deleted video]', 'private video', 'deleted video'):
            continue
        if not title or title == 'NA':
            raise ValueError('Missing title in ' + group['name'])
        videos.append(dict(id=entry['id'], title=title))
    return videos, (data.get('playlist_count') or 0) > len(entries)


def fetch(group):
    # Large playlists occasionally hit transient YouTube pagination hiccups;
    # retry a few times before giving up (a real "Missing title" data issue
    # will fail every attempt and still surface).
    for attempt in range(FETCH_ATTEMPTS):
        try:
            videos, partial = fetch_once(group)
            if not partial or attempt == FETCH_ATTEMPTS - 1:
                return videos, partial
        except (subprocess.SubprocessError, json.JSONDecodeError, ValueError):
            if attempt == FETCH_ATTEMPTS - 1:
                raise
        time.sleep(2 * (attempt + 1))


def validate(videos):
    ids = [v['id'] for v in videos]
    if not ids or len(ids) != len(set(ids)) or any(not re.fullmatch(r'[\w-]{11}', i, re.ASCII) for i in ids):
        raise ValueError('Empty playlist, duplicate or invalid video ID')


def refresh(group):
    old = {v['id']: v for v in group['videos']}
    fresh, partial = fetch(group)
    validate(fresh)
    missing = old.keys() - {v['id'] for v in fresh}
    # YouTube pagination failures frequently return exactly the first 100.
    if partial or (missing and len(fresh) in (99, 100)):
        print('Partial listing, retaining earlier videos:', group['name'])
        fresh.extend(old[i] for i in old if i in missing)
    elif missing:
        if len(missing) > max(1, len(old) // 10) or fetch(group) != (fresh, False):
            raise ValueError('Review unexpected removals in ' + group['name'])
    return [old.get(v['id'], v) for v in fresh]


def historical_ids(old, videos):
    # These playlists are newest first. A recovered page follows known videos.
    known = {v['id'] for v in old}
    first = next((i for i, v in enumerate(videos) if v['id'] in known), None)
    if first is None:
        raise ValueError('No overlap with previous playlist. Review before publishing.')
    return {v['id'] for v in videos[first:] if v['id'] not in known}


def card(group, page, video, date, removed=False):
    name = group['name']
    topic = re.split(r'\s+#', video['title'])[0].strip()
    title = ('An older talk from ' + name + ' is no longer available here') if removed else 'New ' + name + ' Video'
    if page == DARS and not removed:
        title += ' Lesson'
        match = re.search(r'(\d+)\s*[-–]\s*(\d+)', topic)
        if match and 'verses' not in topic.lower():
            topic = topic[:match.start()].rstrip(' |') + ' — verses ' + match[1] + '–' + match[2] + topic[match.end():]
    body = ('“' + topic + '” is no longer listed here.') if removed else topic
    link = page + ('#surah-' + group['key'] if page == DARS else '')
    key = group['playlistId'] + '-' + video['id']
    if removed:
        key += '-removed-' + date.isoformat()
    return f'''          <article class="update-card" data-update-id="{key}" data-notify="{'false' if removed else 'true'}">
            <span class="update-date">{date.strftime('%B')} {date.day}, {date.year}</span>
            <div>
              <h2>{html.escape(title, quote=False)}</h2>
              <p>{html.escape(body, quote=False)}</p>
            </div>
            <a class="update-link" href="{link}">{'Browse' if removed else 'Watch'}</a>
          </article>

'''


def render(page, groups):
    source = Path(page).read_text()
    current = next(g for g in groups if g.get('status') == 'Current') if page == DARS else groups[0]
    image = 'https://i.ytimg.com/vi/' + current['videos'][0]['id'] + '/hqdefault.jpg'
    source = re.sub(r'https://i.ytimg.com/vi/[\w-]{11}/hqdefault.jpg', image, source)
    if page == DARS:
        name = html.escape(current['name'], quote=False)
        source = re.sub(r'<a class="hero-btn primary"[^>]*>.*?</a>',
                        f'<a class="hero-btn primary" href="#surah-{current["key"]}">Watch {name}</a>', source)
        source = re.sub(r'alt="[^"]* Dars-e-Quran video lesson"', f'alt="{name} Dars-e-Quran video lesson"', source)
        source = re.sub(r'(<figcaption class="hero-card-caption">\s*)<strong>.*?</span>',
                        lambda m: m[1] + f'<strong>{name}</strong>\n            <span>Latest video lesson</span>',
                        source, flags=re.S)
    return source


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--render', action='store_true', help='Use the local library without contacting YouTube')
    args = parser.parse_args()
    library = json.loads(Path(LIBRARY).read_text().removeprefix(PREFIX).strip().removesuffix(';'))
    pairs = [(page, group) for page in library for group in library[page]]
    date = datetime.now(ZoneInfo('Asia/Karachi')).date()
    changes = set()
    updates = Path(UPDATES).read_text()
    cards = []
    seen = {v['id'] for _, g in pairs for v in g['videos']}
    for _, group in pairs:
        validate(group['videos'])
    if not args.render:
        with ThreadPoolExecutor(4) as pool:
            results = list(pool.map(refresh, [g for _, g in pairs]))
        for (page, group), videos in zip(pairs, results):
            old = group['videos']
            if old == videos:
                continue
            changes.add(page)
            restored = historical_ids(old, videos)
            if restored:
                print(group['name'], 'restored silently:', len(restored))
            if page == YAQEEN:
                changes.add('')
            for items, other, removed in [(videos, old, False), (old, videos, True)]:
                known = {v['id'] for v in other}
                for video in items:
                    if video['id'] in known:
                        continue
                    if not removed and page == YAQEEN:
                        video['categories'] = ['faith']
                    if not removed and page == 'finality-of-prophethood.html':
                        video['categories'] = ['urdu' if re.search(r'[\u0600-\u06ff]', video['title']) else 'english']
                    if not removed:
                        if video['id'] in restored or video['id'] in seen or video['id'] in updates:
                            continue
                        seen.add(video['id'])
                    notice = card(group, page, video, date, removed)
                    if notice.split(' data-notify')[0] not in updates:
                        cards.append(notice)
                        print(group['name'], '-' if removed else '+', video['title'])
            group['videos'] = videos
    output = {page: render(page, groups) for page, groups in library.items()}
    folder = os.getenv('DRIVE_AUDIO_FOLDER_ID')
    if folder and not args.render:
        if not re.fullmatch(r'[\w-]+', folder):
            raise ValueError('Invalid Drive folder ID')
        audio = 'dars-e-quran.html'
        current = next(g for g in library[DARS] if g.get('status') == 'Current')
        output[audio], lessons = drive_audio.import_audio(
            Path(audio).read_text(), current, date, drive_audio.files(folder))
        if lessons:
            changes.add(audio)
            cards.extend(lessons)
    output[LIBRARY] = PREFIX + json.dumps(library, ensure_ascii=False, indent=2) + ';\n'
    changes.update(page for page in library if output[page] != Path(page).read_text())
    if len(cards) > 40:
        raise ValueError('Large batch requires editorial review')
    if cards:
        marker = '<div class="updates-list">\n'
        if updates.count(marker) != 1:
            raise ValueError('Missing updates list')
        output[UPDATES] = updates.replace(marker, marker + ''.join(cards))
        changes.add(UPDATES)
    sitemap = Path('sitemap.xml').read_text()
    for page in changes:
        pattern = r'(<loc>https://taleemaateislam\.com/' + re.escape(page) + r'</loc>\s*<lastmod>)[^<]+'
        sitemap, count = re.subn(pattern, lambda m: m[1] + date.isoformat(), sitemap)
        if count != 1:
            raise ValueError('Check sitemap for ' + page)
    output['sitemap.xml'] = sitemap
    print(len(pairs), 'playlists checked.', len(cards), 'new cards.')
    for file, content in output.items():
        if Path(file).read_text() != content:
            print('Writing' if args.apply else 'Would update', file)
            if args.apply:
                Path(file).write_text(content)


if __name__ == '__main__':
    main()
