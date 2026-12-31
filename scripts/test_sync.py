import unittest
from datetime import date
from unittest.mock import patch

import drive_audio
import sync


class PlaylistTests(unittest.TestCase):
    def test_recovered_pages(self):
        old = [{'id': str(i)} for i in range(100)]
        tail = [{'id': str(i)} for i in range(100, 276)]
        videos = [{'id': 'today'}] + old + tail
        self.assertEqual(sync.historical_ids(old, videos), {v['id'] for v in tail})
        self.assertEqual(sync.historical_ids(videos, videos), set())
        with self.assertRaises(ValueError):
            sync.historical_ids(old, tail)

    def test_retry_partial(self):
        responses = [(['first'], True), (['first', 'second'], False)]
        with patch.object(sync, 'fetch_once', side_effect=responses), patch('time.sleep'):
            self.assertEqual(sync.fetch({}), responses[-1])

    def test_single_verse_audio(self):
        source = ('<article class="surah-card updating"><div class="audio-label">Ayah (An-Nur) 1</div>'
                  '\n              </div></article>')
        listing = [{'id': 'b' * 20, 'name': 'Ayah (An-Nur) 3-5.mp3'},
                   {'id': 'a' * 20, 'name': 'Ayah (Surah An-Nur) 2.MP3'}]
        with patch.object(drive_audio, 'urlopen') as opened:
            opened.return_value.__enter__.return_value.headers.get_content_type.return_value = 'audio/mpeg'
            result, cards = drive_audio.import_audio(source, {'name': 'Surah An-Nur'}, date(2027, 1, 1), listing)
        self.assertIn('Ayah (An-Nur) 2</div>', result)
        self.assertIn('Ayah (An-Nur) 3-5</div>', result)
        self.assertIn('explanation of verse 2.', cards[1])


if __name__ == '__main__':
    unittest.main()
