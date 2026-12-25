"""Kill the Mutants: a small mutation tester built on the ast module.

Contract:

mutants(source) returns every single-site mutant, sorted by line, then column, then
    ast.walk order, then operator position, with ids m1, m2, ... in that order.
    Operators:
      comparison  <  <=  >  >=  ==  !=  become  <=  <  >=  >  !=  ==  (one mutant per
                  operator in a chained comparison; is, in and the rest are skipped)
      arithmetic  + and - swap
      boolean     and and or swap
      constant    True and False swap; an int n becomes n + 1 (bools aren't ints here;
                  floats, strings and None are left alone)
    Each Mutant records id, operator, line, col (the node's lineno and col_offset),
    original and replacement as text, and site, whatever you need to find the node again.
apply(source, mutant) returns the source (via ast.unparse) with only that site changed.
run(source, name, suite, chosen=None) loads the function called name from source
    (ValueError if there isn't one) and calls suite(function). If the suite raises
    anything on the original, raise SuiteError. Otherwise run it against each mutant
    (all of them, or chosen): any exception kills the mutant; passing means it survived.
    Return a Report with the killed and survived ids in mutant order.
Report.total is the number of mutants judged. Report.score(equivalent=()) is
    killed / (total - equivalent): equivalent ids must all be survivors (ValueError
    otherwise), and the score is None when nothing is left to judge.
"""


import ast
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field

COMPARISON = {ast.Lt: ast.LtE, ast.LtE: ast.Lt, ast.Gt: ast.GtE, ast.GtE: ast.Gt, ast.Eq: ast.NotEq, ast.NotEq: ast.Eq}
ARITHMETIC = {ast.Add: ast.Sub, ast.Sub: ast.Add}
BOOLEAN = {ast.And: ast.Or, ast.Or: ast.And}
SYMBOLS = {ast.Lt: "<", ast.LtE: "<=", ast.Gt: ">", ast.GtE: ">=", ast.Eq: "==", ast.NotEq: "!=",
           ast.Add: "+", ast.Sub: "-", ast.And: "and", ast.Or: "or"}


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
        raise NotImplementedError

    def score(self, equivalent: Iterable[str] = ()) -> float | None:
        raise NotImplementedError


def mutants(source: str) -> list[Mutant]:
    raise NotImplementedError


def apply(source: str, mutant: Mutant) -> str:
    raise NotImplementedError


def run(source: str, name: str, suite: Callable, chosen: Iterable[Mutant] | None = None) -> Report:
    raise NotImplementedError
