// Demo AI. A real version sends the camera's video + sound to an AI model; this prototype
// has no AI key, so it plays example interpretations of the kind the prompt describes.
// The loud-sound alert in Mode 1 is real (it uses the camera's microphone level).

export const DEMO_EVENTS = {
  1: [
    { kind: "danger", text: "A car is honking behind you, on your left." },
    { kind: "sound", text: "Someone is calling your name from the right." },
    { kind: "gesture", text: "The person in front of you is waving at you to stop." },
    { kind: "sound", text: "A dog is barking nearby." },
    { kind: "danger", text: "A bicycle is coming fast towards you." },
    { kind: "gesture", text: "Someone is pointing at the door, telling you to go in." },
    { kind: "sound", text: "Your bus is announced: it is arriving now." },
  ],
  2: [
    { kind: "danger", text: "Careful: a step down, one metre ahead." },
    { kind: "info", text: "The pedestrian light is green. You can cross." },
    { kind: "danger", text: "A car is coming from your right. Wait." },
    { kind: "info", text: "There is a bench on your left." },
    { kind: "info", text: "A person is walking towards you and smiling." },
    { kind: "danger", text: "Low branch at head height, just ahead." },
  ],
  3: [
    { kind: "sign", text: "Hello! How are you?", answer: { text: "I'm fine, thank you.", gestures: ["Flat hand on chest, move it out: “fine”", "Flat hand from chin, forward: “thank you”"] } },
    { kind: "sign", text: "What is your name?", answer: { text: "My name is Amalia.", gestures: ["Flat hand on chest: “my”", "Two fingers tap two fingers: “name”", "Spell A-M-A-L-I-A with your fingers"] } },
    { kind: "sign", text: "Can you help me find the station?", answer: { text: "Yes, follow me.", gestures: ["Fist nods up and down: “yes”", "Point to yourself, then forward: “follow me”"] } },
    { kind: "aware", text: "Heads up: a cyclist is passing on your right." },
    { kind: "sign", text: "Thank you so much!", answer: { text: "You're welcome.", gestures: ["Flat hand moves from chin outward and down: “you're welcome”"] } },
  ],
};

// Simple helper that answers questions in the AI chatbot screen (demo, no AI model).
export function chatReply(q, ctx) {
  const t = q.toLowerCase();
  if (/(around|see|what.*happen|where am i|describe)/.test(t))
    return ctx.lastEvent ? `Last thing the camera picked up: “${ctx.lastEvent}”` : "Open the Live tab so the camera can see around you, then ask me again.";
  if (/(repeat|again|last)/.test(t))
    return ctx.lastEvent ? `Again: “${ctx.lastEvent}”` : "There is nothing to repeat yet.";
  if (/(mode|change)/.test(t))
    return `You are in ${ctx.modeName}. You can change the mode in Settings.`;
  if (/(gesture|sign)/.test(t))
    return "In Mode 3 the camera reads sign language and turns it into sound. To answer, I can tell you which gestures to use, or show your answer as a hologram for the other person (choose this in Settings).";
  if (/(sos|help|danger|emergency|distress)/.test(t))
    return ctx.sosReady ? "If you're in distress, shake the phone or press the SOS button: your message and live location go to the number you entered." : "Add an emergency number and message in the SOS tab first. Then shake the phone or press the button when you're in distress.";
  if (/(earbud|pair|ear)/.test(t))
    return ctx.earbuds ? "Your earbuds are paired and in your ears." : "Your earbuds are not connected. The app only works when the earbuds are in your ears and paired.";
  if (/(hello|hi|salut|bonjour)/.test(t)) return "Hi! I'm the 6th Sense assistant. Ask me what's around you, or how a mode works.";
  return "I can describe what the camera picked up, repeat the last alert, or explain the modes and the SOS button.";
}
