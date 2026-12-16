"""Pausing a live run. The browser cannot send anything down an event stream, so
it pauses with a separate request that names the run by a random id."""
import asyncio
import secrets

# A paused run still holds the one analysis slot, so it cannot wait for ever.
MAX_PAUSED_SECONDS = 5 * 60


class Playback:
    def __init__(self, max_paused=MAX_PAUSED_SECONDS):
        self.id = secrets.token_hex(16)
        self._left = max_paused
        self._running = asyncio.Event()
        self._running.set()

    def pause(self):
        self._running.clear()

    def resume(self):
        self._running.set()

    async def proceed(self):
        """Waits while paused. False once the run has been paused too long."""
        if self._running.is_set():
            return True
        clock = asyncio.get_running_loop().time
        started = clock()
        try:
            await asyncio.wait_for(self._running.wait(), max(self._left, 0))
        except asyncio.TimeoutError:
            return False
        finally:
            self._left -= clock() - started
        return True
