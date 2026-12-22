from dataclasses import dataclass, field, replace


def _number(value: object) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool)


@dataclass(frozen=True, slots=True)
class SignalReading:
    frequency_mhz: float
    signal_db: float
    receiver: str
    tags: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        if not _number(self.frequency_mhz) or self.frequency_mhz <= 0:
            raise ValueError(f"frequency_mhz must be above 0, got {self.frequency_mhz!r}")
        if not _number(self.signal_db) or not -200 <= self.signal_db <= 50:
            raise ValueError(f"signal_db must be from -200 to 50, got {self.signal_db!r}")
        if not isinstance(self.receiver, str) or not self.receiver.strip():
            raise ValueError(f"receiver must be a call sign, got {self.receiver!r}")
        if isinstance(self.tags, str):
            raise ValueError("tags must be a collection of strings, not one string")
        # Frozen: normalize through object.__setattr__, only here.
        object.__setattr__(self, "frequency_mhz", float(self.frequency_mhz))
        object.__setattr__(self, "signal_db", float(self.signal_db))
        object.__setattr__(self, "receiver", self.receiver.strip().upper())
        object.__setattr__(self, "tags", tuple(self.tags))


def with_signal(reading: SignalReading, signal_db: float) -> SignalReading:
    return replace(reading, signal_db=signal_db)  # runs __post_init__ again


@dataclass(eq=False)
class ObservationRecord:
    id: int
    reading: SignalReading
    version: int = 1
    history: list[SignalReading] = field(default_factory=list)

    def __eq__(self, other: object) -> bool:
        if not isinstance(other, ObservationRecord):
            return NotImplemented
        return self.id == other.id

    def __hash__(self) -> int:
        return hash(self.id)


def apply_correction(record: ObservationRecord, signal_db: float) -> None:
    corrected = with_signal(record.reading, signal_db)  # raises before any change
    record.history.append(record.reading)
    record.reading = corrected
    record.version += 1
