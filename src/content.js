// All wording comes from the 6th Sense prompt (Amalia's text), with spelling/grammar
// corrected the same way as in the For Amalia video script. No features were added.

export const TAGLINE = "A solution for a better and more inclusive community.";

export const REQUIREMENT =
  "The app only works when the earbuds are in your ears and paired with your smartphone, and, of course, when the app is installed.";

export const WHO_FOR = [
  { key: "hear", title: "People who can't hear" },
  { key: "see", title: "People who can't see" },
  { key: "danger", title: "People who can't recognize danger", note: "and are constantly in it, or feel like they're constantly in danger" },
  { key: "sign", title: "People who don't understand sign language", note: "but have someone close to them who uses it" },
];

export const HOW = {
  has: "The app has an AI chatbot, a camera and a speaker.",
  permission: "You have to allow the use of the camera and speaker when you're first asked.",
  captures: "The camera captures everything around you, live, whether it's danger, sign language, or simply sound. It records sounds and gestures, and the AI turns that sound or image into the form you need.",
  projects: "The speaker then projects it as sound, or as a hologram, depending on the mode you chose at the beginning.",
  steps: ["The camera records", "The AI translates", "The speaker projects"],
};

export const MODES = {
  1: {
    id: 1,
    name: "Mode 1",
    title: "For people who can't hear",
    output: "Hologram · text",
    desc: "Every sound and gesture is translated into simple text in a hologram that describes your situation or the things you can't hear, so you can hear through it.",
    note: "If you don't want gestures to be translated, you can turn that off in the settings.",
  },
  2: {
    id: 2,
    name: "Mode 2",
    title: "For people who can't see or have poor vision",
    output: "Sound",
    desc: "The camera interprets the world around you, including danger, and translates it into sound that you hear clearly.",
    note: "Simple: the camera records, the AI translates, and the speaker projects.",
  },
  3: {
    id: 3,
    name: "Mode 3",
    title: "For people who don't have a disability",
    output: "Sound · gestures · hologram",
    desc: "For people who aren't aware of what's happening around them, or who have someone in their social circle who speaks sign language. The camera captures everything and sends it to the AI, which turns it into sound and helps you communicate.",
    note: "It tells you which gestures to use to answer back, or simply shows your answer as a hologram for the other person (you choose this in the settings).",
  },
};

export const SOS = {
  intro: "Enter a custom phone number and message (you, or someone else for you). When you're in distress, shake the phone or press the button, and the app automatically sends that message and your live location to the number you entered.",
};

export const ABOUT = [
  "These products are the future of security and of the proper use of AI. They let people with disabilities feel comfortable, and not like they're missing out on something just because of what they were born with.",
  "This solution helps women, men, children, and everyone walk home safely, without fear of being attacked or hurt.",
  "The app and earbuds match UNESCO's values because they include people with disabilities, without making them feel embarrassed about what they're missing. They also help educate people about those around them and about sign language, and slowly improve the quality of social life.",
  "They help make everyone feel equal, and help erase stereotypes such as “they are vulnerable because of their disability.” This solution creates peace and harmony between people.",
];

export const CONCLUSION =
  "You install an app that translates every sound and movement into the mode you chose: sound, hologram, or text on your phone. The earbuds simply go in your ears, so you hear through them if you chose sound mode.";
