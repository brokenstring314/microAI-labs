import argparse
import json
import time
from pathlib import Path

from .env import Environment
from .kernel import Kernel
from .policies import RandomPolicy, AgendaPolicy, SmallPolicy
from .benchmark import evaluate


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="cmd", required=True)
    run = sub.add_parser("run")
    run.add_argument("--policy", choices=["random", "agenda", "small"], default="random")
    run.add_argument("--seed", type=int, default=0)
    run.add_argument("--steps", type=int, default=500)
    run.add_argument("--out", type=Path, default=Path("run.json"))
    verify = sub.add_parser("verify")
    verify.add_argument("file", type=Path)
    args = parser.parse_args()

    if args.cmd == "verify":
        data = json.loads(args.file.read_text())
        kernel = Kernel.replay(data["certificate"])
        print(json.dumps({"verified": len(kernel.proofs), "goals": evaluate(kernel)}, indent=2))
        return

    if not 0 <= args.steps <= 10000:
        parser.error("steps must be between 0 and 10000")
    env = Environment(max_steps=args.steps)
    policy = {
        "random": RandomPolicy,
        "agenda": AgendaPolicy,
        "small": SmallPolicy,
    }[args.policy](args.seed)
    start = time.perf_counter()
    for _ in range(args.steps):
        action = policy.choose(env)
        if action is None:
            break
        env.step(action)
    elapsed = time.perf_counter() - start
    result = {
        "policy": args.policy,
        "seed": args.seed,
        "budget": args.steps,
        "metrics": {**env.summary(), "policy_scores": policy.scored, "seconds": elapsed},
        "goals": evaluate(env.kernel),
        "certificate": env.kernel.export(),
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf8")
    Kernel.replay(result["certificate"])
    print(json.dumps({k: v for k, v in result.items() if k != "certificate"}, indent=2))


if __name__ == "__main__":
    main()
