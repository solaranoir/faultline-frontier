"""Ghosts in the Registry: a connection registry that owns nothing (issue 334)."""
import weakref


class ConnectionRegistry:
    """Finds live connections by name without keeping any of them alive."""

    def __init__(self) -> None:
        # TODO: hold connections without owning them.
        pass

    def register(self, name: str, connection: object) -> None:
        raise NotImplementedError

    def get(self, name: str) -> object | None:
        raise NotImplementedError

    def names(self) -> list[str]:
        raise NotImplementedError

    def __len__(self) -> int:
        raise NotImplementedError

    def close_all(self) -> int:
        raise NotImplementedError
