import { LessonSchema } from "../../schemas/lesson";

/** Ghosts in the Registry (issue 334): strong ownership first, then weak references, eligibility, collection timing, and why reclamation is not cleanup. */
export const ghostsInTheRegistryLesson = LessonSchema.parse({
  id: "lesson-ghosts-in-the-registry",
  slug: "ghosts-in-the-registry",
  title: "Ghosts in the Registry: Weak References and Object Ownership",
  summary:
    "An ordinary dict owns what it holds. A weak-value registry finds objects without keeping them alive, and forgets them when their owners let go. Learn who owns what, dereference safely, know which objects can be weakly referenced, and close resources explicitly instead of waiting for the collector.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-ghosts-in-the-registry",
  estimatedMinutes: 25,
  learningObjectives: [
    "Explain which references keep an object alive, and why an ordinary dict registry is an owner.",
    "Use weakref.ref and WeakValueDictionary, dereferencing once and checking for None.",
    "Say which objects can be weakly referenced, and why collection timing differs between runtimes and with cycles.",
    "Separate object reclamation from resource cleanup, and weak registries from TTL or LRU caches.",
  ],
  prerequisites: [
    "Leave No Trace: pytest Fixtures and Resource Lifecycle",
    "Wait for the Signal: Coordinating Tasks with asyncio.Condition",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The replica pool keeps a registry of open connections by name, for diagnostics and for closing everything at shutdown. Somebody noticed that connections never seem to die: the registry keeps every one of them alive. Before reaching for weak references, settle who should own a connection, and what 'gone' should mean.",
    },
    {
      type: "text",
      content:
        "1. Owners first. In CPython an object lives while anything holds a strong reference to it: a variable, a list, a dict value, an attribute. A registry built on an ordinary dict is therefore an owner: the caller drops its reference, the registry still holds one, and the object stays alive with its socket open. That may be what you want (the registry is the pool), or it may be a leak (the registry is only an index of what others own). Decide which before writing the registry.",
    },
    {
      type: "code",
      language: "python",
      code: `import gc
import weakref


class Connection:
    def __init__(self, name: str) -> None:
        self.name = name
        self.closed = False

    def close(self) -> None:
        self.closed = True


def test_an_ordinary_dict_is_an_owner():
    registry: dict[str, Connection] = {}
    connection = Connection("primary")
    registry["primary"] = connection
    probe = weakref.ref(connection)
    del connection                          # the caller is done with it...
    gc.collect()
    assert probe() is registry["primary"]   # ...but the registry still keeps it alive


def test_a_weak_value_registry_is_not_an_owner():
    registry: weakref.WeakValueDictionary[str, Connection] = weakref.WeakValueDictionary()
    connection = Connection("primary")
    registry["primary"] = connection
    assert registry["primary"] is connection    # positive: alive while someone owns it

    del connection                              # drop the last strong reference
    gc.collect()                                # CPython frees it at once; others may need this
    assert "primary" not in registry            # negative: gone once nobody owns it


def test_dereference_once_and_check_for_none():
    connection = Connection("primary")
    ref = weakref.ref(connection)
    target = ref()                              # one strong reference for the whole block
    assert target is not None and target.name == "primary"
    del connection, target
    gc.collect()
    assert ref() is None                        # a dead reference returns None; it doesn't raise`,
      explanation:
        "The dict keeps the connection alive after the caller is done; the WeakValueDictionary doesn't. The positive test (alive while its owner holds it) and the negative test (gone once nobody does) belong together: either alone passes for a broken registry. The last test is safe dereferencing: call the reference once, keep the result in a local, check for None.",
    },
    {
      type: "text",
      content:
        "2. weakref.ref and WeakValueDictionary. weakref.ref(obj) makes a reference that doesn't keep obj alive; calling it returns the object, or None once it has been collected. WeakValueDictionary holds its values that way and drops an entry when its value is collected. Dereference into a local variable once and use that: checking ref() is not None and then calling ref() again can race the collector, and the local variable is the strong reference that keeps the object alive while you use it. When iterating a weak dictionary, take a list of its items first, since entries can vanish mid-loop.",
    },
    {
      type: "code",
      language: "python",
      code: `import gc
import weakref

import pytest


class Slotted:
    __slots__ = ("name",)


class SlottedWeak:
    __slots__ = ("name", "__weakref__")


def test_not_every_object_can_be_weakly_referenced():
    for value in (42, "primary", (1, 2), [1], {"a": 1}, Slotted()):
        with pytest.raises(TypeError):
            weakref.ref(value)
    weakref.ref(SlottedWeak())                  # __slots__ classes must ask for __weakref__


def test_a_cycle_waits_for_the_cycle_collector():
    class Node:
        pass

    gc.disable()                                # make the timing visible
    try:
        a, b = Node(), Node()
        a.other, b.other = b, a                 # a reference cycle
        probe = weakref.ref(a)
        del a, b
        assert probe() is not None              # reference counts never reach zero
        gc.collect()
        assert probe() is None
    finally:
        gc.enable()`,
      explanation:
        "Not every object can be weakly referenced. int, str, tuple, list and dict instances can't (subclasses of list and dict can), and a class with __slots__ must list __weakref__. Reference cycles are freed only when the cycle collector runs, so the test disables it to show the delay.",
    },
    {
      type: "callout",
      variant: "warning",
      content:
        "Collection timing is an implementation detail. CPython frees most objects as soon as their last reference goes, but objects in reference cycles wait for the cycle collector, and PyPy and other runtimes collect on their own schedule. Tests call gc.collect() before asserting, and production code never depends on when an object disappears.",
    },
    {
      type: "text",
      content:
        "3. Reclamation is not cleanup. When a connection is collected, its memory is reclaimed; its socket is closed only if something closes it. A weakref.finalize callback runs when the object is collected, which in a cycle or on another runtime may be much later than you expect, or else at interpreter exit: a safety net, not a schedule. Close resources explicitly: a with block, contextlib.closing, or the pool's own close_all. Let the weak registry forget the object afterwards; don't rely on forgetting to close it.",
    },
    {
      type: "code",
      language: "python",
      code: `import gc
import weakref
from contextlib import closing


class Connection:
    def __init__(self, name: str) -> None:
        self.name = name
        self.closed = False

    def close(self) -> None:
        self.closed = True


def test_reclamation_is_not_cleanup():
    registry: weakref.WeakValueDictionary[str, Connection] = weakref.WeakValueDictionary()
    connection = Connection("primary")
    registry["primary"] = connection
    closed = []
    weakref.finalize(connection, closed.append, "too late, and only if it is ever collected")
    still_open = not connection.closed
    del connection
    gc.collect()
    assert "primary" not in registry
    assert still_open                           # nobody called close() before it went
    assert closed                               # a finalizer ran, but at a time we didn't choose


def test_close_explicitly_and_let_the_registry_forget():
    registry: weakref.WeakValueDictionary[str, Connection] = weakref.WeakValueDictionary()
    with closing(Connection("primary")) as connection:
        registry["primary"] = connection
        assert registry["primary"] is connection
    assert connection.closed                    # closed when the owner's block ended
    del connection
    gc.collect()
    assert "primary" not in registry


def test_a_weak_registry_is_not_a_cache():
    results: weakref.WeakValueDictionary[str, Connection] = weakref.WeakValueDictionary()
    results["report"] = Connection("report")    # nobody else holds it
    gc.collect()
    assert "report" not in results              # gone at once: no TTL, no size limit, no reuse`,
      explanation:
        "The first test shows the trap: the registry forgot the connection, and nobody closed it; a finalizer ran, but when the collector decided. The second closes explicitly in the owner's block. The third is the cache mistake: a weak-value 'cache' empties the instant nobody else holds the value.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "A weak registry is not a cache. A TTL cache keeps entries for a time and an LRU cache keeps the most recent N; both own their values. A weak registry keeps nothing at all: entries live exactly as long as someone else holds them.",
    },
    {
      type: "text",
      content:
        "15-MINUTE LAB: Ghosts in the Registry, a graded challenge in the Proving Grounds. Build a ConnectionRegistry on weak references: register and look up by name, list only live connections, refuse objects that can't be weakly referenced, and close every live connection explicitly in close_all. Hidden tests check positive and negative ownership with gc.collect() and weakref probes.",
    },
    {
      type: "text",
      content:
        "4. Debrief. Ownership is a design decision: a dict registry owns, a weak registry indexes what others own. Dereference once and check for None, know which objects are eligible, and never depend on collection timing. Object reclamation frees memory; cleanup releases resources, and it's the owner's job, done explicitly. The next lesson tests that two implementations of one interface really behave alike.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: When would you use a WeakValueDictionary instead of a dict? When the registry should find objects that something else owns, without extending their lives: an index of open sessions or connections for diagnostics, or a canonicalizing map that returns the existing instance for a key if one is alive. Not as a cache, because entries disappear as soon as nobody else holds them, and not as a way to close resources, because collection frees memory without closing sockets or files. Follow-up: what can't you put in one? Instances of int, str, tuple, list and dict, and objects of classes with __slots__ that don't include __weakref__.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: Decide who owns each object, and make cleanup the owner's explicit act. Weak references index; they don't own and they don't clean up.",
    },
  ],
  simulationId: "sim-ghosts-in-the-registry",
  quizId: "quiz-ghosts-in-the-registry",
  tags: ["weak-references", "object-lifetime", "resource-cleanup", "garbage-collection", "python"],
  published: true,
  version: 1,
});
