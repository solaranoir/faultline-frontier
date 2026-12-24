class ConflictingEvent(Exception):
    """The same sequence number arrived with a different payload."""


class BufferFull(Exception):
    """Too many events are already waiting behind a gap."""


class SequenceBuffer:
    def __init__(self, clock, gap_timeout: float, start: int = 1, capacity: int = 100):
        self.clock = clock
        self.gap_timeout = gap_timeout
        self.next_seq = start
        self.capacity = capacity
        self.pending = {}
        self.waiting_since = None
        self.skipped = []

    @property
    def checkpoint(self) -> int:
        return self.next_seq - 1

    def _drain(self) -> list:
        released = []
        while self.next_seq in self.pending:
            released.append(self.pending.pop(self.next_seq))
            self.next_seq += 1
        return released

    def offer(self, seq, payload):
        if type(seq) is not int or seq < 1:
            raise ValueError(f"invalid sequence number: {seq!r}")
        if seq < self.next_seq:
            return "already-released", []
        if seq in self.pending:
            if self.pending[seq] != payload:
                raise ConflictingEvent(seq)
            return "duplicate", []
        if seq != self.next_seq and len(self.pending) >= self.capacity:
            raise BufferFull(seq)
        self.pending[seq] = payload
        released = self._drain()
        if not self.pending:
            self.waiting_since = None
        elif self.waiting_since is None or released:
            self.waiting_since = self.clock()
        return ("released" if released else "buffered"), released

    def stalled(self):
        if self.waiting_since is not None and self.clock() - self.waiting_since >= self.gap_timeout:
            return self.next_seq
        return None

    def recover(self, fetch):
        payload = fetch(self.next_seq)
        if payload is None:
            return "unavailable", []
        return self.offer(self.next_seq, payload)

    def skip(self, seq, reason):
        if seq != self.next_seq or seq in self.pending:
            raise ValueError(f"only the missing event {self.next_seq} can be skipped")
        self.skipped.append((seq, reason))
        self.next_seq += 1
        released = self._drain()
        self.waiting_since = self.clock() if self.pending else None
        return released
