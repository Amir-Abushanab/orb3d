---
"@orb3d/core": minor
---

Add a night sky and a rainbow to the weather. The `celestial` contents' stars twinkle, a few of them
bright and tinted, with the Milky Way across a dark, clear sky (`stars.twinkle`, `stars.milkyWay`),
shooting stars (`meteors`) and aurora (`aurora`); `weather.rainbow` draws a bow opposite the light,
over the clouds. `weatherState` and `weatherConfig` set them from an observation: moonlight washes
out the galaxy, `meteorRate` (or the date's showers, `meteorRate(time)`) paces the shooting stars,
`kpIndex` draws aurora where `auroraStrength(kp, latitude, longitude)` says it reaches, and rain
under a low sun that still shines makes the rainbow. Reduced motion holds them still.

Programs are version 13: the new dials move the uniform layout, so a program compiled by this
release needs this release's native runtime, and the reverse.
