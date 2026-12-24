import { SimulationSchema } from "../../schemas/simulation";

/** Preserve the Contract: ParamSpec and Typed Decorators (issue 337). */
export const preserveTheContractSimulation = SimulationSchema.parse({
  id: "sim-preserve-the-contract",
  title: "The Decorator That Hid the Bug",
  description:
    "Follow one bad call through an untyped decorator, a ParamSpec decorator and a wrapped one, and see what the type checker and the runtime each notice.",
  category: "reliability",
  initialState:
    "calculate_total(price: float, quantity: int) is decorated with a logging wrapper. A call site passes quantity as the string '3'.",
  learningObjective:
    "See what Callable[..., Any] hides, what ParamSpec restores for the type checker, and what functools.wraps restores at runtime.",
  steps: [
    {
      id: "untyped",
      title: "Callable[..., Any]",
      description:
        "The decorator is typed def logged(func: Callable[..., Any]) -> Callable[..., Any]. mypy --strict checks the call site.",
      systemState:
        "SILENT: no error. The decorated function accepts anything and returns Any.",
      metrics: { mypy_errors: 0, runtime_type_error: 1 },
      explanation:
        "The decorator's type replaces the function's type, so the call site has nothing to check against.",
    },
    {
      id: "paramspec",
      title: "Callable[P, R]",
      description:
        "The decorator is retyped with ParamSpec P and TypeVar R, and the wrapper takes *args: P.args, **kwargs: P.kwargs.",
      systemState:
        "CAUGHT: Argument 2 has incompatible type 'str'; expected 'int' [arg-type].",
      metrics: { mypy_errors: 1, valid_calls_flagged: 0 },
      explanation:
        "P carries the whole parameter list through the decorator, and R the return type.",
    },
    {
      id: "metadata",
      title: "What help() shows",
      description:
        "Without functools.wraps, the decorated function's __name__ is 'wrapper' and inspect.signature shows the wrapper's own parameters.",
      systemState:
        "LOST: name, docstring and signature belong to the wrapper.",
      metrics: { name_kept: 0, signature_kept: 0 },
      explanation:
        "ParamSpec is for the type checker. Runtime tools read attributes, which only functools.wraps copies.",
    },
    {
      id: "wraps",
      title: "functools.wraps",
      description:
        "@wraps(func) is added to the wrapper.",
      systemState:
        "RESTORED: __name__, __doc__ and __wrapped__ come from the original; inspect.signature follows __wrapped__.",
      metrics: { name_kept: 1, signature_kept: 1 },
      explanation:
        "Static and runtime preservation are separate jobs, and a good decorator does both.",
    },
    {
      id: "runtime",
      title: "Still no runtime check",
      description:
        "The bad call runs anyway, skipping the type checker.",
      systemState:
        "RUNS: 2 * '3' returns '33'. Nothing at runtime checked the types.",
      metrics: { runtime_checks: 0 },
      explanation:
        "Type hints are not validation. At a trust boundary, validate values at runtime.",
    },
  ],
});
