"""Move toward the next spark."""

from reviser import serve_policy

def act(observation, legal):
    lane = observation["lane"]
    waves = observation["waves"]
    target = waves[0].get("spark") if waves else None
    target = lane if target is None else target
    return "left" if target < lane else "right" if target > lane else "wait"

if __name__ == "__main__":
    serve_policy(act)
