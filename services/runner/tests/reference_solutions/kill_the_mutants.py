"""Kill the Mutants: a small mutation tester built on the ast module."""

import ast
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field

COMPARISON = {
    ast.Lt: ast.LtE,
    ast.LtE: ast.Lt,
    ast.Gt: ast.GtE,
    ast.GtE: ast.Gt,
    ast.Eq: ast.NotEq,
    ast.NotEq: ast.Eq,
}
ARITHMETIC = {ast.Add: ast.Sub, ast.Sub: ast.Add}
BOOLEAN = {ast.And: ast.Or, ast.Or: ast.And}
SYMBOLS = {
    ast.Lt: "<",
    ast.LtE: "<=",
    ast.Gt: ">",
    ast.GtE: ">=",
    ast.Eq: "==",
    ast.NotEq: "!=",
    ast.Add: "+",
    ast.Sub: "-",
    ast.And: "and",
    ast.Or: "or",
}


@dataclass(frozen=True)
class Mutant:
    id: str
    operator: str
    line: int
    col: int
    original: str
    replacement: str
    site: tuple[int, int] = field(repr=False, compare=False)


class SuiteError(Exception):
    """The suite fails on the original code, so it can't judge mutants."""


@dataclass
class Report:
    killed: list[str]
    survived: list[str]

    @property
    def total(self) -> int:
        return len(self.killed) + len(self.survived)

    def score(self, equivalent: Iterable[str] = ()) -> float | None:
        equivalent = set(equivalent)
        if not equivalent <= set(self.survived):
            raise ValueError("only surviving mutants can be marked equivalent")
        judged = self.total - len(equivalent)
        return None if judged == 0 else len(self.killed) / judged


def _sites(tree: ast.AST):
    for index, node in enumerate(ast.walk(tree)):
        if isinstance(node, ast.Compare):
            for k, op in enumerate(node.ops):
                if type(op) in COMPARISON:
                    yield (
                        node,
                        index,
                        k,
                        "comparison",
                        SYMBOLS[type(op)],
                        SYMBOLS[COMPARISON[type(op)]],
                    )
        elif isinstance(node, ast.BinOp) and type(node.op) in ARITHMETIC:
            yield (
                node,
                index,
                0,
                "arithmetic",
                SYMBOLS[type(node.op)],
                SYMBOLS[ARITHMETIC[type(node.op)]],
            )
        elif isinstance(node, ast.BoolOp):
            yield node, index, 0, "boolean", SYMBOLS[type(node.op)], SYMBOLS[BOOLEAN[type(node.op)]]
        elif isinstance(node, ast.Constant):
            if type(node.value) is bool:
                yield node, index, 0, "constant", repr(node.value), repr(not node.value)
            elif type(node.value) is int:
                yield node, index, 0, "constant", repr(node.value), repr(node.value + 1)


def mutants(source: str) -> list[Mutant]:
    """Every single-site mutant of source, in source order."""
    found = sorted(
        _sites(ast.parse(source)), key=lambda s: (s[0].lineno, s[0].col_offset, s[1], s[2])
    )
    return [
        Mutant(f"m{n}", operator, node.lineno, node.col_offset, original, replacement, (index, k))
        for n, (node, index, k, operator, original, replacement) in enumerate(found, start=1)
    ]


def apply(source: str, mutant: Mutant) -> str:
    """source with exactly one site changed."""
    tree = ast.parse(source)
    index, k = mutant.site
    node = list(ast.walk(tree))[index]
    if isinstance(node, ast.Compare):
        node.ops[k] = COMPARISON[type(node.ops[k])]()
    elif isinstance(node, ast.BinOp):
        node.op = ARITHMETIC[type(node.op)]()
    elif isinstance(node, ast.BoolOp):
        node.op = BOOLEAN[type(node.op)]()
    elif type(node.value) is bool:
        node.value = not node.value
    else:
        node.value = node.value + 1
    return ast.unparse(tree)


def _load(source: str, name: str):
    namespace: dict = {}
    exec(compile(source, "<mutant>", "exec"), namespace)  # noqa: S102 - the point of the exercise
    if not callable(namespace.get(name)):
        raise ValueError(f"source defines no function {name!r}")
    return namespace[name]


def _passes(suite: Callable, function) -> bool:
    try:
        suite(function)
    except Exception:  # an assertion or any error: the suite noticed
        return False
    return True


def run(source: str, name: str, suite: Callable, chosen: Iterable[Mutant] | None = None) -> Report:
    """Run suite against the original, then against each mutant."""
    if not _passes(suite, _load(source, name)):
        raise SuiteError("the suite fails on the original code")
    report = Report(killed=[], survived=[])
    for mutant in mutants(source) if chosen is None else chosen:
        try:
            alive = _passes(suite, _load(apply(source, mutant), name))
        except Exception:
            alive = False
        (report.survived if alive else report.killed).append(mutant.id)
    return report
