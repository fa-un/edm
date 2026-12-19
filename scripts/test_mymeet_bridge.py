import argparse
import contextlib
import json
import os
import stat
import tempfile
import threading
import unittest
from io import StringIO
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch

from scripts.mymeet_bridge import BridgeServer, Handler, receive, validate_private_output_directory


class BridgePrivacyTests(unittest.TestCase):
    def test_rejects_broad_or_unowned_output_directory(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            os.chmod(directory, 0o750)
            with self.assertRaises(PermissionError):
                validate_private_output_directory(directory)
            os.chmod(directory, 0o700)
            validate_private_output_directory(directory)
            with self.assertRaises(OSError):
                validate_private_output_directory(directory / 'missing')

    def test_receive_refuses_broad_directory_before_starting_server(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            os.chmod(directory, 0o750)
            stderr = StringIO()
            args = argparse.Namespace(output=str(directory / 'transcript.md'), timeout=1, max_bytes=1024)
            with contextlib.redirect_stderr(stderr):
                result = receive(args)
            self.assertEqual(result, 2)
            self.assertIn('output_directory_permissions', stderr.getvalue())
            self.assertEqual(list(directory.iterdir()), [])

    def test_receives_new_file_atomically_with_private_mode(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            os.chmod(directory, 0o700)
            output = directory / 'transcript.md'
            token = 'one-time-test-token'
            server = BridgeServer(('127.0.0.1', 0), Handler, output, token, 1024)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                connection = HTTPConnection('127.0.0.1', server.server_address[1], timeout=3)
                connection.request(
                    'POST',
                    f'/receive/{token}',
                    body='raw transcript',
                    headers={
                        'Origin': 'https://app.mymeet.ai',
                        'Content-Type': 'text/plain; charset=utf-8',
                    },
                )
                response = connection.getresponse()
                receipt = json.loads(response.read())
                connection.close()
                self.assertEqual(response.status, 200)
                self.assertEqual(output.read_text(), 'raw transcript')
                self.assertEqual(stat.S_IMODE(output.stat().st_mode), 0o600)
                self.assertEqual(receipt['bytes'], len('raw transcript'))
                self.assertFalse(list(directory.glob('.mymeet-*.tmp')))
            finally:
                server.shutdown()
                thread.join(timeout=3)
                server.server_close()

    def test_failed_write_removes_temporary_file(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            os.chmod(directory, 0o700)
            output = directory / 'transcript.md'
            server = BridgeServer(('127.0.0.1', 0), Handler, output, 'test-token', 1024)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                connection = HTTPConnection('127.0.0.1', server.server_address[1], timeout=3)
                with patch('scripts.mymeet_bridge.os.link', side_effect=OSError('simulated_link_failure')):
                    connection.request(
                        'POST',
                        '/receive/test-token',
                        body='raw transcript',
                        headers={
                            'Origin': 'https://app.mymeet.ai',
                            'Content-Type': 'text/plain; charset=utf-8',
                        },
                    )
                    response = connection.getresponse()
                    response.read()
                connection.close()
                self.assertEqual(response.status, 500)
                self.assertFalse(output.exists())
                self.assertFalse(list(directory.glob('.mymeet-*.tmp')))
            finally:
                server.shutdown()
                thread.join(timeout=3)
                server.server_close()

    def test_handler_rechecks_directory_permissions_before_write(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            os.chmod(directory, 0o700)
            output = directory / 'transcript.md'
            server = BridgeServer(('127.0.0.1', 0), Handler, output, 'test-token', 1024)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                os.chmod(directory, 0o750)
                connection = HTTPConnection('127.0.0.1', server.server_address[1], timeout=3)
                connection.request(
                    'POST',
                    '/receive/test-token',
                    body='raw transcript',
                    headers={
                        'Origin': 'https://app.mymeet.ai',
                        'Content-Type': 'text/plain; charset=utf-8',
                    },
                )
                response = connection.getresponse()
                response.read()
                connection.close()
                self.assertEqual(response.status, 500)
                self.assertFalse(output.exists())
                self.assertFalse(list(directory.glob('.mymeet-*.tmp')))
            finally:
                os.chmod(directory, 0o700)
                server.shutdown()
                thread.join(timeout=3)
                server.server_close()


if __name__ == '__main__':
    unittest.main()
