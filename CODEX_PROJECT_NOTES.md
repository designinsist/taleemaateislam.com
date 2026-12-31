# Codex Project Notes

## Project

Taleemaat-e-Islam static website.

Main repo path used on this machine:
`/Users/mr.khatana/Downloads/taleemaateislam.com-main`

Git flow:
- Local branch: `deploy-clean`
- Push target: `origin main`
- Usual push command: `git push origin deploy-clean:main`
- Do not commit `.DS_Store`.

## Daily Sync Workflow

The recurring task is to fetch all public YouTube playlists, update website pages with missing public videos or remove stale videos no longer in playlists, validate, commit, and push.

Common steps:
1. Run `git status -sb`.
2. Run `git fetch origin`.
3. If remote moved, preserve local `dars-e-quran.html` edits and rebase:
   - `git stash push -m codex-dars-audio dars-e-quran.html`
   - `git stash push -m codex-ds .DS_Store`
   - `git rebase origin/main`
   - pop the stashes back.
4. Use Python 3.10+ with yt-dlp installed. Run `python3 scripts/sync.py` to preview all playlists, then add `--apply` to write. Use `--render --apply` to refresh metadata offline.
5. Review partial listing warnings and retain unverified older entries. Review Latest Updates wording and new categories before manual pushes.
6. The scheduled workflow runs at 06:15 Karachi time. For optional audio import, set GitHub Actions variable DRIVE_AUDIO_FOLDER_ID to a dedicated public folder and secret DRIVE_API_KEY to a Google Drive API key. Use filenames like Ayah (An-Nur) 2-5.MP3, or Ayah (An-Nur) 1.MP3 for one verse. Only consecutive ranges for the current Surah are imported.
7. Preserve and commit valid daily audio rows added by the user in `dars-e-quran.html`.
8. Validate.
9. Commit with a dated message.
10. Push to GitHub.

## Public YouTube Playlists

- Hajj Q&A: `PLdujDev9jtVYGkOfaOEu80pbTtaPKPY7Q` -> `hajj-2026.html`
- Hajj Fazaail/Aadab: `PLdujDev9jtVaN5r4y0gQ0xp1_ImFjfQj_` -> `hajj-2026-mufti-ahmed-ali.html`
- Hajj English: `PLdujDev9jtVbbXiI58qU-n9zRH7ZOljSZ` -> `hajj-2026-step-by-step-english.html`
- Jummah Khutbah: `PLdujDev9jtVZm37FyiWT_bX7Pt24b7gam` -> `jummah-khutbah.html`
- Yaqeen Ka Safar: `PLdujDev9jtVYtRi2Ef_X85JaqfhMPT0Ai` -> `yaqeen-ka-safar-shorts.html` and `daily-shorts.js`
- Islamic Knowledge: `PLTrTk_fdnvMA` -> `islamic-knowledge.html`
- Dars An-Nur (current): `PLQhjFMs2Dslw` -> `dars-e-quran-videos.html`
- Dars Al-Mu'minun: `PLCEeq50AaFxI` -> `dars-e-quran-videos.html`
- Dars Al-Hajj: `PLA6KOT-d3OlQ` -> `dars-e-quran-videos.html`
- Dars Al-Anbiya: `PLDDgYN8YRcIg` -> `dars-e-quran-videos.html`
- Dars Taha: `PLf3p6vt-01vk` -> `dars-e-quran-videos.html`
- Dars Maryam: `PLb9F2UZzrMqo` -> `dars-e-quran-videos.html`
- Dars Kahf: `PLdujDev9jtVYteodb2c4DpSj_ESdjYb-G` -> `dars-e-quran-videos.html`
- Dars Isra: `PLdujDev9jtVa_X_RmQNXyPQrSTn2M1MM9` -> `dars-e-quran-videos.html`
- Dars Nahal: `PLdujDev9jtVb4vxiTa3RxH34684mB0YLN` -> `dars-e-quran-videos.html`
- Quran Urdu Translation: `PLDd64bTnmNGE` -> `quran-urdu-translation.html`
- Finality of Prophethood: `PLyKJKwnd-x9I5uXx9SkoT09iIYgTCFVjo` -> `finality-of-prophethood.html`

Known unavailable video:
- `YK_wMxPgnng` in Maryam playlist is unavailable/deleted; exclude it from comparison and do not re-add it.
- `4rzWIJM1RW0` in the Quran Urdu Translation playlist has no public title and is unavailable; exclude it from comparison and do not add it unless it becomes publicly playable.
- `_OZEZkA-biU` in the Taha playlist is a private video; exclude it from comparison and do not add it unless it becomes public.
- `7D6MPAfIZe4` in the Al-Mu'minun playlist is a private video with no title; this caused the Dec 21 2026 scheduled sync.yml run to fail (`ValueError: Missing title in Surah Al-Mu'minun`). Excluded in `scripts/sync.py`'s `KNOWN_HIDDEN` set; do not re-add it unless it becomes public.

## Page Conventions

- Video/shorts pages should show newest first.
- Update `og:image` and `twitter:image` to the newest video thumbnail when a page changes.
- `finality-of-prophethood.html` shows all videos immediately, newest first.
- Edit `video-library.js` as the single video source. Keep its JSON payload newest first. The homepage derives its rotation from Yaqeen. Mark one Dars group Current.
- Keep data-update-id stable when editing cards. Set data-notify="false" for silent maintenance. Run `node --test scripts/notifications.test.mjs` to check grouping and history safeguards.
- Update `sitemap.xml` `lastmod` for changed public pages and usually `/` and `latest-updates.html`.

## Validation Commands

Playlist parity should show `miss=0 extra=0` for all managed playlists.

Basic validation:
```sh
xmllint --noout sitemap.xml
osascript -l JavaScript -e "ObjC.import('Foundation'); ['components.js','search-index.js','daily-shorts.js'].forEach(function(f){new Function($.NSString.stringWithContentsOfFileEncodingError(f,$.NSUTF8StringEncoding,null).js)}); 'ok';"
git diff --check
```

## Commit Style

Use clear commit messages, for example:
- `Sync latest YouTube playlist updates for September 1`
- `Show all Finality playlist videos by default`
- `Add Codex project handoff notes`

Before committing:
- Stage explicit files only.
- Never use `git add .`.
- Leave `.DS_Store` uncommitted.
