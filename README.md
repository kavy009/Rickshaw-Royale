# Rickshaw Royale

A free, no-install 3D auto-rickshaw racer for desktop and mobile. Choose Ahmedabad, Mumbai, Delhi, Bengaluru or Goa and race in a grid of eight. Solo, public matchmaking and private rooms share the same driving model.

[Play Rickshaw Royale](https://rickshaw-royale.assuredteal4.chatgpt.site)

## Run locally

Use Node.js 24 or newer. From the repository root run `node server.mjs` and visit http://127.0.0.1:3000. No npm packages or external database are required for this entry point. For LAN testing set HOST to 0.0.0.0 and open the computer's LAN address on both devices. The server writes royale.sqlite locally. For a public deployment use HTTPS, persistent storage and request throttling. Static GitHub Pages cannot serve the multiplayer API.

Run `node --test tests/game.test.mjs` to exercise the simulation, race rooms, replay validation and records.

## Drive

Hold W or Up to accelerate. Release to coast. Use H to honk. On a touchscreen press Gas. Steer with A/D or arrows, hold Space for boost, and hold S or Down while turning to drift. Escape opens the race menu. On phones use the on-screen buttons. Only solo play pauses. Body contact transfers momentum. Rear impacts cost speed and side impacts can push you across the road. Race around cones and slicks, collect CHAI for boost, green chevrons for a sprint, and green + for instant recovery.

The camera stays centred as you steer between lanes. Watch for moving taxis and cars, plus cows and dogs near the curb. The rickshaw brakes and diverts if you get too close to an animal. Pedestrians stay on the pavement.

Read the minimap from left to right. The yellow arrow is you. Markers ahead of you appear on the right, with extra space for nearby rivals. The upper lane is the left side of the road. Numbers match each driver's nameplate. Orange rectangles mark vehicles and triangles mark animals. Tap the map or press M to see names and signed distances in metres. Positive numbers mean the driver is ahead.

Press H or tap Horn for a double honk. Settings lets you toggle the music and city sounds separately. The browser activates audio on your first interaction.

- Street Race rewards the fastest finish before the two-minute limit.
- Fare Frenzy awards cash for IN pickups followed by OUT deliveries within 90 seconds. VIP doubles the next fare. A collision breaks the streak.
- Last Auto checks a rising distance target every 15 seconds.
- Team Fares adds individual scores across two crews. The star marks your team.

Use Multiplayer to join a quick match or host a room. Invite friends with the five-character code or copied link. The first returning private driver hosts the rematch. Active rooms expire after 15 minutes. Driver names and best runs are public. Use a nickname. XP, paint, personal records and settings are local to the device. The daily challenge changes at midnight India time.

## Engineering

The browser projects 3D geometry in software with Canvas 2D as its raster target. The game uses a fixed 30 Hz physics step and a separate animation loop. Both simulation copies must match. The server replays time-bounded input sequences and calculates records from simulated state. A shared server checkpoint validates inputs for the entire field. Clients predict movement between HTTP updates, so connections with high latency may show delayed positions. This is casual competition. Guest identities and automation are not cheat-proof.

The hosted API uses Workers and D1. The portable Node server uses the same game, race handler and SQL schema through a small SQLite adapter. For high traffic add edge rate limiting, monitoring, load tests and a dedicated real-time room service. The bundled Anton and Barlow fonts have their respective licenses in public. The rotating showroom, city scenery and sounds are generated at runtime. Interact with the page to start audio. The manual-throttle leaderboard is separate from legacy times.
