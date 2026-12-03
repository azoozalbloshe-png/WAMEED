"""Start Wameed API using the shared local development configuration."""
import json
import os
from pathlib import Path

import uvicorn


if __name__ == "__main__":
    backend_dir = Path(__file__).resolve().parent
    root_dir = backend_dir.parent
    config_path = root_dir / "dev.config.json"

    with config_path.open(encoding="utf-8") as file:
        config = json.load(file)

    host = config["backend"]["host"]
    port = int(config["backend"]["port"])

    os.chdir(backend_dir)
    uvicorn.run("app.main:app", host=host, port=port)
