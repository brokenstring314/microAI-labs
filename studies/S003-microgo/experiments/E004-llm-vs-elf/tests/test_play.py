import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from unittest.mock import patch
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import play


class Handler(BaseHTTPRequestHandler):
    move = 'D4'
    received = None
    def do_POST(self):
        type(self).received = (self.path, self.headers.get('Authorization'), json.loads(self.rfile.read(int(self.headers['Content-Length']))))
        data = json.dumps({'id':'mock-1','model':'mock','choices':[{'message':{'content':type(self).move}}], 'usage':{'total_tokens':12}}).encode()
        self.send_response(200)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def log_message(self, *args):
        pass


class TestPlay(unittest.TestCase):
    def test_coordinates(self):
        self.assertEqual(play.parse_move(' q16 '), 'Q16')
        for invalid in ['I9','A0','T20','D4 Q16','D4\nexplanation']:
            with self.assertRaises(ValueError):
                play.parse_move(invalid)
        with self.assertRaises(ValueError):
            play.replay(['D4','D4'])

    def test_pilot(self):
        moves = json.loads((play.PILOT/'elf_moves.json').read_text())
        self.assertEqual(len(moves),12)
        self.assertEqual(play.color(play.replay(moves)), 'black')

    def test_api_and_resume(self):
        server = HTTPServer(('127.0.0.1',0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        args = SimpleNamespace(api_key_env='TEST_E004_KEY',api_base=f'http://127.0.0.1:{server.server_port}/v1',api_model='mock',reasoning_effort=None,max_completion_tokens=None,api_timeout=5, mode='auto',max_plies=1,move=None,game_id='test',llm_color='black',from_pilot=False,simulations=4,threads=2)
        try:
            with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {'TEST_E004_KEY':'test-secret'}):
                directory = Path(tmp)
                Handler.move = 'D4'
                play.run(args,directory)
                game = json.loads((directory/'game.json').read_text())
                self.assertEqual(game['moves'], ['D4'])
                self.assertEqual(game['events'][0]['usage']['total_tokens'],12)
                self.assertNotIn('test-secret', (directory/'game.json').read_text())
                self.assertEqual(Handler.received[0],'/v1/chat/completions')
                self.assertEqual(Handler.received[1],'Bearer test-secret')
                self.assertNotIn('tools', Handler.received[2])
                with patch.object(play,'load_model',return_value=object()), patch.object(play.elf,'search',return_value=play.elf.idx('Q16')):
                    play.run(args,directory)
                game = json.loads((directory/'game.json').read_text())
                self.assertEqual(game['moves'], ['D4','Q16'])
                Handler.move = 'D4'
                with self.assertRaises(ValueError):
                    play.run(args,directory)
                game = json.loads((directory/'game.json').read_text())
                self.assertEqual(game['moves'], ['D4','Q16'])
                self.assertEqual(len(game['attempts']),1)
                Handler.move = 'RESIGN'
                play.run(args,directory)
                game = json.loads((directory/'game.json').read_text())
                self.assertEqual(game['result'],'W+R')
                self.assertIn('RE[W+R]',(directory/'game.sgf').read_text())
        finally:
            server.shutdown()
            server.server_close()
            thread.join()

    def test_two_passes(self):
        self.assertEqual(play.replay(['pass','pass']).passes,2)
        with self.assertRaises(ValueError):
            play.replay(['pass','pass','D4'])


if __name__ == '__main__':
    unittest.main()
