import unittest
from unittest.mock import patch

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


if __name__ == '__main__':
    unittest.main()
