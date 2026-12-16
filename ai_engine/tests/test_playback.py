"""Pausing a live run."""
import asyncio
import unittest

from modules.streaming.playback import Playback


class Pause(unittest.IsolatedAsyncioTestCase):
    async def test_paused_run_waits_until_resumed(self):
        playback = Playback()
        self.assertTrue(await playback.proceed())
        playback.pause()
        waiting = asyncio.ensure_future(playback.proceed())
        await asyncio.sleep(0.05)
        self.assertFalse(waiting.done())
        playback.resume()
        self.assertTrue(await waiting)

    async def test_a_run_paused_too_long_is_ended(self):
        playback = Playback(max_paused=0.05)
        playback.pause()
        self.assertFalse(await playback.proceed())
        self.assertFalse(await playback.proceed(), "the allowance does not start again")
