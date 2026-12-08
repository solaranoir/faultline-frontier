import os

import uvicorn

from .app import create_app


def main() -> None:
    # No access log: it would record client IPs and learner IDs (ADR 0004 §9).
    uvicorn.run(
        create_app(),
        host=os.environ.get("LOG_HOST", "127.0.0.1"),
        port=int(os.environ.get("LOG_PORT", "8200")),
        access_log=False,
        proxy_headers=False,
    )


if __name__ == "__main__":
    main()
