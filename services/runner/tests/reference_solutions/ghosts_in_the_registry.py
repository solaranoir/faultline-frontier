"""Ghosts in the Registry: a connection registry that owns nothing (issue 334)."""

import weakref


class ConnectionRegistry:
    """Finds live connections by name without keeping any of them alive."""

    def __init__(self) -> None:
        self._entries: weakref.WeakValueDictionary[str, object] = weakref.WeakValueDictionary()

    def register(self, name: str, connection: object) -> None:
        if type(name) is not str or not name:
            raise ValueError("a connection name is a non-empty string")
        try:
            weakref.ref(connection)
        except TypeError:
            raise TypeError(
                f"{type(connection).__name__} objects can't be weakly referenced"
            ) from None
        self._entries[name] = connection

    def get(self, name: str) -> object | None:
        return self._entries.get(name)  # one lookup: alive and returned, or None

    def names(self) -> list[str]:
        return sorted(self._entries.keys())  # keys() copies under the hood, safe during GC

    def __len__(self) -> int:
        return len(self._entries)

    def close_all(self) -> int:
        """Close every live connection explicitly; reclamation is not cleanup."""
        live = list(self._entries.values())  # strong references for the duration of the loop
        for connection in live:
            connection.close()
        self._entries.clear()
        return len(live)
