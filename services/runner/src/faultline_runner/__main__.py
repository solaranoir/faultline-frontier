import os

import uvicorn


def main() -> None:
    # Loopback by default; the container image sets RUNNER_HOST=0.0.0.0.
    uvicorn.run(
        "faultline_runner.main:app",
        host=os.environ.get("RUNNER_HOST", "127.0.0.1"),
        port=int(os.environ.get("RUNNER_PORT", "8000")),
    )


if __name__ == "__main__":
    main()
