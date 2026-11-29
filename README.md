# 6th Sense — app prototype

Working web-app prototype of **6th Sense**, Amalia's idea for UNESCO's competition
“Avec l’IA, rêvons ensemble l’UNESCO de demain !”. Every screen and text follows her prompt;
no features were added.

UI style follows the Dribbble shot **“Hearing Support Tech Product App” by tubik**
(https://dribbble.com/shots/20058624-Hearing-Support-Tech-Product-App): black screens, lime + purple,
Left/Right earbud pills, round mode buttons, bottom bar with a lime active circle.

**Live:** https://fddtnn.github.io/sixth-sense-app/ (https, so the camera works on phones)

## Run it
```
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```
On a computer it shows inside a phone frame; on a phone it fills the screen.
The camera only works on `localhost` or over **https** (browser rule).

## Update the live site
The site is the `gh-pages` branch of this repo (GitHub Pages). After changing the app:
```
npm run build
cd dist
git init -b gh-pages; git add -A; git commit -m "Deploy"
git push -f https://github.com/fddtnn/sixth-sense-app.git gh-pages
```
Then delete `dist/.git`. `vite.config.js` uses `base: './'` so the build works under `/sixth-sense-app/`.

## Screens (all from the prompt)
1. **Welcome**: “A solution for a better and more inclusive community.”
2. **Who is it meant for?**: can't hear, can't see, can't recognize danger, don't understand sign language but have someone close who uses it.
3. **How does it help?**: the app has an AI chatbot, a camera and a speaker; the camera records → the AI translates → the speaker projects.
4. **Earbuds**: the app only works when the earbuds are in your ears and paired with your smartphone (the Live screen locks without them).
5. **Permissions**: allow the camera and speaker when first asked.
6. **Choose your mode** (3 modes, chosen at the beginning):
   - Mode 1, can't hear: sounds and gestures → simple text in a hologram (gesture translation can be turned off in Settings).
   - Mode 2, can't see / poor vision: the world and danger → sound in the earbuds.
   - Mode 3, no disability / someone close signs: sign language → sound, and either the gestures to answer back or your answer as a hologram for the other person (choice in Settings).
7. **Live** (camera), **AI chat**, **SOS** (custom number + message, shake the phone or press the button → message + live location), **Settings**, **About** (UNESCO's values + conclusion).

## What is real and what is demo
| Part | In this prototype |
|---|---|
| Camera, live view | Real (`getUserMedia`, back camera on phones) |
| Speaker | Real (the phone's voice reads Mode 2/3 output) |
| Loud-sound alert in Mode 1 | Real (camera microphone level) |
| SOS: live location | Real (GPS → Google Maps link) |
| SOS: shake detection | Real on phones (motion sensor; iPhone asks permission) |
| SOS: sending | Opens the phone's Messages app with the number and text filled in. A website can't send an SMS silently; the native app would. |
| Earbuds check | Looks for headphone/earbud audio devices the browser reports; “demo earbuds” switch for testing |
| AI (understanding danger, sound, sign language) and the AI chatbot | **Demo**: example interpretations, marked “DEMO AI”. A real version needs an AI model (paid API key). |

## Test
`node tools/e2e.mjs http://localhost:5173` runs the whole flow in headless Chrome with a fake
camera, microphone and GPS (20 checks) and saves screenshots to `tools/shots/`.
