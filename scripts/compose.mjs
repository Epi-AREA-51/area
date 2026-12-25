// Runs `docker compose`, or `podman compose` without Docker, with the given arguments.
// Plain Node so that it works on Linux, macOS and Windows alike.
import { spawnSync } from "node:child_process";

const hasCompose = (engine) =>
  spawnSync(engine, ["compose", "version"], { stdio: "ignore" }).status === 0;

const engine = ["docker", "podman"].find(hasCompose);
if (!engine) {
  console.error("Needs Docker Compose, or Podman with a compose provider.");
  process.exit(1);
}

const args = process.argv.slice(2);
// podman-compose keeps a container whose image was rebuilt, so `up` would run the old code.
const up = args.indexOf("up");
if (engine === "podman" && up !== -1) args.splice(up + 1, 0, "--force-recreate");

const { status } = spawnSync(engine, ["compose", ...args], {
  stdio: "inherit",
});
process.exit(status ?? 1);
