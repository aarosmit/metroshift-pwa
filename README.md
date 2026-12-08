# MetroShift — Solve City Traffic (PWA)

A mobile-friendly Progressive Web App transit & traffic-solver game inspired by *NIMBY Rails*. Place stations, build multimodal lines, tune vehicle fleets, and shift commuters out of cars across real-world city maps.

## Features

- **5 Transit Modes**: Bikeways (`bike`), City Buses (`bus`), Trams (`tram`), Light Rail (`light_rail`), and Commuter Rail (`commuter_rail`), each with distinct speeds, capacities, build/operating costs, bridge multipliers, and road-congestion sensitivity.
- **5 City Levels**: Portland, San Francisco, New York City, Tokyo, and Los Angeles — each with real-world coordinates, demand hubs, waterways, and highway/bridge bottlenecks.
- **NIMBY-Style Mechanics**: Real Haversine distances, line headways & fleet sizing, station crowding badges, multi-leg Dijkstra transfers across modes, rush-hour demand waves, and Sandbox mode.
- **PWA & Mobile Ready**: Responsive touch UI, installable manifest, and Service Worker offline caching (with vendored Leaflet).

## Local Development & Tests

```bash
# Run simulation unit tests
npm test

# Serve locally on port 4173
npm start
```

## Hosting on GitHub Pages

Because this app uses native ES modules and vendored Leaflet without a build step, you can publish the `main` branch directly via **Settings → Pages → Deploy from a branch (`main` / `/ (root)`)** to play and install it over HTTPS on your phone.
