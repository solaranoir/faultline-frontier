import { LessonSchema } from "../../schemas/lesson";

/** Issue 343: the mutation-testing section of Test the Assumptions, expanded into its own lesson. */
export const mutantInTheMachineLesson = LessonSchema.parse({
  id: "lesson-mutant-in-the-machine",
  slug: "mutant-in-the-machine",
  title: "The Mutant in the Machine: Mutation Testing and Assertion Effectiveness",
  summary:
    "Coverage says which lines ran, not whether any assertion would notice them being wrong. Write mutants by hand, then generate them with the ast module, triage survivors into missing assertions and equivalent changes, and read a mutation score for what it is.",
  category: "python",
  difficulty: "intermediate",
  codingChallengeId: "challenge-kill-the-mutants",
  estimatedMinutes: 30,
  learningObjectives: [
    "Define a mutant, a mutation operator, a killed mutant, a surviving mutant, an equivalent mutant and a mutation score.",
    "Write mutants by hand, then generate them with the ast module.",
    "Triage surviving mutants into missing assertions and equivalent changes, and design an assertion that kills the first kind.",
    "Explain the limits of coverage and of mutation scores.",
    "Use external mutation tools as an option, not a requirement.",
  ],
  prerequisites: [
    "Find the Counterexample: Property-Based Testing",
    "One Contract, Many Implementations: Parametrized Fixtures",
  ],
  content: [
    {
      type: "text",
      content:
        "MISSION: The frequency validator has 100% line coverage and a green suite. Then someone changes > to >= and every test still passes. Coverage measured which lines ran; it never asked whether any assertion depended on them. Mutation testing asks exactly that: change the code a little, rerun the tests, and see whether they notice.",
    },
    {
      type: "text",
      content:
        "1. Mutants by hand. A mutant is a copy of the code with one small, deliberate change, made by a mutation operator: > becomes >=, + becomes -, a constant changes, and becomes or. If a test fails on the mutant, the mutant is killed. If every test passes, it survived, and that usually means a missing assertion. The weak suite below runs every line of is_valid_frequency and kills neither mutant; two boundary cases kill both.",
    },
    {
      type: "code",
      language: "python",
      code: `def is_valid_frequency(frequency):
    return frequency > 0


def mutant_gte(frequency):  # comparison operator: > became >=
    return frequency >= 0


def mutant_one(frequency):  # constant: 0 became 1
    return frequency > 1


def weak_suite(fn):
    return fn(14.074) is True and fn(-1.0) is False


def strong_suite(fn):
    return weak_suite(fn) and fn(0) is False and fn(0.5) is True


def test_the_weak_suite_covers_every_line_and_kills_nothing():
    assert weak_suite(is_valid_frequency)
    assert weak_suite(mutant_gte) and weak_suite(mutant_one)  # both survive


def test_boundary_cases_kill_both():
    assert strong_suite(is_valid_frequency)
    assert not strong_suite(mutant_gte)  # fn(0) notices
    assert not strong_suite(mutant_one)  # fn(0.5) notices`,
      explanation:
        "No tools yet: three functions and two suites. fn(0) separates > from >=, and fn(0.5) separates > 0 from > 1. Both are boundary cases, which is what surviving comparison mutants usually point at.",
    },
    {
      type: "text",
      content:
        "2. Mutants by machine. A tool does the same thing mechanically: parse the source, find every site an operator applies to, change one site at a time, and rerun the suite against each mutant. The ast module is enough to see the mechanism. Real tools (mutmut, cosmic-ray) add caching, parallel runs, timeouts for mutants that loop forever and reports, and they are optional here: nothing in this lesson needs them installed.",
    },
    {
      type: "code",
      language: "python",
      code: `import ast

SOURCE = """
def is_valid_frequency(frequency):
    return frequency > 0
"""


class GreaterToGreaterOrEqual(ast.NodeTransformer):
    def visit_Compare(self, node):
        self.generic_visit(node)
        node.ops = [
            ast.GtE() if isinstance(op, ast.Gt) else op for op in node.ops
        ]
        return node


def load(tree):
    namespace = {}
    exec(
        compile(ast.fix_missing_locations(tree), "<mutant>", "exec"),
        namespace,
    )
    return namespace["is_valid_frequency"]


def test_the_tool_does_what_we_did_by_hand():
    mutated = GreaterToGreaterOrEqual().visit(ast.parse(SOURCE))
    assert (
        ast.unparse(mutated).splitlines()[-1].strip()
        == "return frequency >= 0"
    )
    original, mutant = load(ast.parse(SOURCE)), load(mutated)
    assert original(0) is False and mutant(0) is True`,
      explanation:
        "A NodeTransformer that changes > to >=, compiled and loaded next to the original. The unparsed source shows the one changed site.",
    },
    {
      type: "text",
      content:
        "3. Triage, and what the score means. Each survivor is one of two things. Usually it is a missing assertion: some behaviour the tests never pin down, fixed by a test that would fail on the mutant. Sometimes it is an equivalent mutant: a change no input can detect, such as x >= 10 instead of x > 10 in a clamp that returns 10 either way. Equivalent mutants can't be killed, so mark them and leave them out of the score. The mutation score is killed / (mutants - equivalent). It is better evidence than coverage, but still not proof: it only knows the operators the tool applies, and a suite can kill every mutant while missing a requirement nobody wrote code for.",
    },
    {
      type: "code",
      language: "python",
      code: `def clamp(x):
    if x > 10:
        return 10
    return x


def clamp_mutant(x):  # > became >=: at x == 10 it returns 10 either way
    if x >= 10:
        return 10
    return x


def share(n, total):
    if total == 0:
        return 0.0
    return n / total


def test_an_equivalent_mutant_cannot_be_killed():
    assert all(
        clamp(x) == clamp_mutant(x) for x in range(-50, 50)
    )  # no input tells them apart


def test_score_excludes_equivalents():
    killed, survived, equivalent = 2, 1, 1
    assert killed / (killed + survived) == 2 / 3
    assert killed / (killed + survived - equivalent) == 1.0


def test_a_surviving_mutant_usually_means_a_missing_assertion():
    def mutant(n, total):  # 0.0 became 1.0 in the guard's return
        if total == 0:
            return 1.0
        return n / total

    assert share(1, 4) == mutant(1, 4) == 0.25  # the existing test
    assert share(0, 0) != mutant(0, 0)  # the missing one: the guard's value`,
      explanation:
        "Three survivors' stories: an equivalent mutant no input can distinguish, the score arithmetic with and without it, and a survivor that points straight at a missing assertion, the value share() returns when total is 0.",
    },
    {
      type: "callout",
      variant: "tip",
      content:
        "Read survivors, not scores. A team that chases a mutation-score target adds assertions that kill mutants without checking anything useful. Each survivor should end as a new meaningful assertion or as a documented equivalent mutant.",
    },
    {
      type: "text",
      content:
        "20-MINUTE LAB: Kill the Mutants, a graded challenge in the Proving Grounds. Build a small mutation tester on ast: four operators (comparison, arithmetic, boolean, constant), mutants in source order with stable IDs, apply that changes exactly one site, run that treats any exception as a kill and refuses a suite that fails on the original, and a score that excludes declared equivalents.",
    },
    {
      type: "text",
      content:
        "4. Debrief. Coverage is a precondition, not a measure of test quality. Mutation testing measures whether assertions depend on behaviour, one small change at a time. Triage every survivor, and design the killing assertion around the boundary or value it exposed. The next lesson applies all of it: a token bucket, its boundaries, and ten mutants your tests must catch.",
    },
    {
      type: "text",
      content:
        "INTERVIEW: Your suite has 95% coverage. Is it good? Coverage shows code was executed, not that a wrong result would fail a test. Mutation testing introduces small faults and checks the suite catches them; surviving mutants usually mark missing boundary or value assertions, and the rest are equivalent changes to document. Follow-up: should you target a mutation score? Use it to find gaps, not as a quota: chasing the number produces assertions that check nothing useful.",
    },
    {
      type: "callout",
      variant: "important",
      content:
        "PRINCIPLE: A test earns its keep by failing when the code is wrong. Prove that it would, one deliberate mistake at a time.",
    },
  ],
  simulationId: "sim-mutant-in-the-machine",
  quizId: "quiz-mutant-in-the-machine",
  tags: ["mutation-testing", "assertions", "ast", "test-design", "python"],
  published: true,
  version: 1,
});
