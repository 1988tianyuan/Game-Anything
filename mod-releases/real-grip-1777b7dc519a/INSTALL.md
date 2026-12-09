# Real Grip

Surface grip changes how your car brakes and corners.

- For Anyone who drives on a GTA V FiveM server
- See the effect in about 1 minute.
- In-game feedback: A thin line on the road, a small grip dot, and reactions inside the car

## What you need

- GTA V on a FiveM server, game version fxserver
- Loader: fivem cerulean
- The server host installs it; other players only join the server.

## Where it goes

Host: put the `ga-real-grip` folder in the FXServer `resources` directory and add `ensure ga-real-grip` to `server.cfg`.

## How to enable it

Join with FiveM and drive as usual. While coasting, hold F7 for a stop line with reaction time. Foot braking shows braking distance. The key is rebindable in FiveM Key Bindings.

## What to look for

Get into a car and hold F7 to see the projected stop line.

## Settings and removal

- Edit `grip_config.lua` and restart the resource to change strength or toggle the dot, stop line, and passenger reactions. Set `looseCargo` to `true` to add the box.
- To remove it, run `stop ga-real-grip` and delete `ensure ga-real-grip` from `server.cfg`.
