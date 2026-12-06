"""Tend the legal plot with the most growth."""

from reviser import serve_policy

def act(observation, legal):
    allowed = {action["id"] for action in legal}
    tending = [(growth, f"tend-plot-{index}") for index, growth in enumerate(observation["growth"])
               if f"tend-plot-{index}" in allowed]
    if observation["harvests"] >= observation["target"] or not tending:
        return "wait"
    return max(tending, key=lambda choice: choice[0])[1]

if __name__ == "__main__":
    serve_policy(act)
