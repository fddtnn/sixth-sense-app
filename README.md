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
| Speaker | Real (the phone's voice reads Mode 2/3 output and chat answers in Mode 2) |
| Loud-sound alert in Mode 1 | Real (camera microphone level) |
| Live captions in Mode 1 | Real (the phone's speech recognition; Chrome/Android, Safari/iPhone). Can be turned off in Settings |
| AI: danger, sounds, gestures (Mode 1), the world for blind users (Mode 2), sign language + answer (Mode 3) | **Real with a Gemini key**: every 4-5 s the camera picture (6 pictures in Mode 3) + the last 4 s of sound go to Google Gemini. Without a key: example interpretations marked "DEMO AI" |
| Mode 3 hologram for the other person | Real: say your answer (speech recognition) or type it; or use the AI's suggested reply |
| AI chatbot | **Real with a Gemini key** (keeps the conversation; takes a camera picture for questions like "what's around me?"). Without a key: demo answers |
| SOS: live location | Real (GPS → Google Maps link) |
| SOS: shake detection | Real on phones (motion sensor; iPhone asks permission) |
| SOS: sending | Opens the phone's Messages app with the number and text filled in. A website can't send an SMS silently; the native app would. |
| Earbuds check | Looks for headphone/earbud audio devices the browser reports; "demo earbuds" switch for testing |

### Turning on the real AI
Settings → **AI (Google Gemini)** → **Get a free key** (Google AI Studio, sign in with a Google account) →
paste the key → **Save & test**. The key is saved only on that phone (localStorage) and sent only to
Google. The app picks the newest "Flash" model the key can use. The free tier has a per-minute limit;
when it is reached the app shows a message and retries.

Limits to know: the AI only sees one picture every few seconds (Mode 3: six pictures over 2 s), so fast
events can be missed; reading sign language from pictures is approximate (a general AI model, not a
dedicated sign-language model).

## Test
`node tools/e2e.mjs http://localhost:5173` runs the whole flow (demo AI) in headless Chrome with a fake
camera, microphone and GPS (20 checks) and saves screenshots to `tools/shots/`.
`node tools/e2e-ai.mjs http://localhost:5173` tests the real-AI path with a mock Gemini that also checks
what the app sends (picture, WAV sound, 6 pictures in Mode 3, chat history), the wrong-key and
free-limit messages, live captions and the spoken/typed hologram answer (20 checks).
