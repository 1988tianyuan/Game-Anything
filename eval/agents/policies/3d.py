"""Track the scout and use openings in its shield."""

import math
from reviser import serve_policy

def act(observation, legal):
    allowed = {action["id"] for action in legal}
    if observation["shieldOpen"] and "pulse" in allowed:
        return "pulse"

    def turn_toward(x, z):
        angle = math.atan2(x - observation["x"], observation["z"] - z) - observation["yaw"] * math.pi / 12
        relative = math.atan2(math.sin(angle), math.cos(angle))
        return ("turn-left" if relative < 0 else "turn-right") if abs(relative) > math.pi / 24 else None

    if (scout := observation.get("scout")) is not None:
        turn = turn_toward(scout["x"], scout["z"])
        return turn if turn in allowed else "fire"
    if observation["scoutActive"]:
        return "turn-right" if "turn-right" in allowed else "fire"
    if math.hypot(observation["x"], observation["z"] + 2.4) < 1.25:
        return "wait"
    turn = turn_toward(0, -2.4)
    return turn if turn in allowed else "forward"

if __name__ == "__main__":
    serve_policy(act)
