// @ts-check
/**
 * @file Main configuration file for the application.
 */

// User details.
export const user = {
  name: "Rishav Sharma (Rv)",
  title: "Data Scientist / Software Dev ",
  github: "rvs-23",
  linkedin: "rishav-sharma-23rvs",
  medium: "rvs",
  email: "23rishavsharma@gmail.com",
  cvLink:
    "https://drive.google.com/file/d/1Iuc5cFy34BkkRYLZPeGUOMGZNdGUOz-n/view?usp=sharing",
  bio: "Currently working as a Data Scientist...",
  focus: "Building intuitive digital experiences...",
};

// Terminal settings.
export const terminal = {
  initialOpacity: 0.55,
  konamiCodeSequence: [
    "ArrowUp",
    "ArrowUp",
    "ArrowDown",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
    "ArrowLeft",
    "ArrowRight",
    "b",
    "a",
  ],
  fontSizes: {
    small: "10.5px",
    default: "12.5px",
    large: "15px",
    minPx: 7,
    maxPx: 28,
  },
};

// Font definitions.
export const fonts = {
  matrix: "'MatrixA', 'MatrixB', 'Fira Code', monospace",
};

// Loader screen settings.
export const loader = {
  // Shown one after the other on a slow connection. A fast one skips them all.
  messages: [
    "ESTABLISHING SECURE LINK...",
    "DECRYPTING DATA STREAMS...",
    "COMPILING THE CONSTRUCT...",
    "REALITY MATRIX ONLINE.",
    "WELCOME TO THE GRID.",
  ],
  matrixChars:
    "アァカサタナハマヤャラワガザダバパイィキシチニヒミリヰギジヂビピウゥクスツヌフムユュルグズブヅプエェケセテネヘメレヱゲゼデベペオォコソトノホモヨョロヲゴゾドボポヴッンFUKZVRC0123456789!?@#$%^&*()[]{};:'\"<>,./\\|",
};

// The `contact` command.
export const contact = {
  title: "CONTACT CHANNELS",
  channels: [
    { label: "Email", userKey: "email", urlPrefix: "mailto:" },
    {
      label: "LinkedIn",
      userKey: "linkedin",
      urlPrefix: "https://www.linkedin.com/in/",
      isHandle: false,
    },
    {
      label: "GitHub",
      userKey: "github",
      urlPrefix: "https://github.com/",
      isHandle: false,
    },
    {
      label: "Medium",
      userKey: "medium",
      urlPrefix: "https://medium.com/@",
      isHandle: true,
    },
  ],
};

// The `download` command.
export const download = {
  cv: {
    userConfigKey: "cvLink",
    placeholder: "path/to/your/resume.pdf",
    filenameTemplate: "{{userName}}_CV.pdf",
    gDriveRegex: "https://drive\\.google\\.com/file/d/([a-zA-Z0-9_-]+)/",
  },
  messages: {
    not_configured: "CV link not configured or is a placeholder.",
    preparing: "Attempting to prepare CV for viewing/download...",
    gdrive_format: "Using Google Drive direct download link format.",
    direct_link: "Using provided link directly. Behavior depends on link type.",
    popup_blocked:
      "If your browser blocked the pop-up or download didn't start, check your browser settings. You can also use the CV link in the navigation bar.",
    usage: "Usage: download cv",
  },
};

// Quotes for `decode`.
export const matrixQuotes = [
  "Wake up, {{userName}}…",
  "The Matrix has you.",
  "Follow the white rabbit.",
  "Choice is an illusion created between those with power and those without.",
  "The body cannot live without the mind.",
  "Code is just another form of déjà-vu.",
  "It is not the algorithm that scares them, it is the accuracy.",
  "Wake up, the bugs in your dreams are trying to unit test your soul.",
  "Don't think you are. Know you are. That's why you version control your skincare routine.",
  "Free your mind.",
  "A mind that won't question is more predictable than any ML algorithm",
  "You are not the anomaly. You are the expected exception.",
];

// The theme names. Their colours are in matrix/css/themes.css, as `body.theme-<name>`.
// Lists, Tab completion and `theme <name>` all read this.
export const themes = {
  amber: { label: "Amber" },
  crimson: { label: "Crimson" },
  ember: { label: "Ember" },
  ghost: { label: "Ghost" },
  green: { label: "Matrix Green" },
  inferno: { label: "Inferno" },
  midnight: { label: "Midnight" },
  neuralstorm: { label: "Neural Storm" },
  phantom: { label: "Phantom" },
  reloaded: { label: "Reloaded" },
  sakura: { label: "Sakura" },
};

// The `help` command. `command` runs on a tap; `label` is what shows, if not the same.
export const help = {
  groups: [
    {
      title: "Me",
      commands: [
        { command: "whoami" },
        { command: "skills" },
        { command: "skilltree" },
        { command: "hobbies" },
        { command: "contact" },
        { command: "download cv" },
        { command: "about" },
        { command: "notes" },
      ],
    },
    {
      title: "Rain",
      commands: [
        { command: "rain", note: "presets, glyphs, size, gravity, torch" },
        { command: "theme", note: `${Object.keys(themes).length} colours` },
        { command: "wallpaper", note: "the rain as a 4K picture" },
      ],
    },
    {
      title: "Terminal",
      commands: [
        { command: "term", note: "opacity, text size, window size" },
        { command: "hide", note: "leave only the rain" },
        { command: "clear", note: "empty the screen" },
        // A stray tap must not wipe someone's settings, so this one explains first.
        { command: "help reset", label: "reset", note: "forget every setting" },
      ],
    },
    {
      title: "Ask",
      commands: [{ command: "ask", note: "or just type a question" }],
    },
  ],
};

// The `whoami` command.
export const whoami = {
  sections: [
    {
      title: "OPERATOR IDENTIFICATION",
      icon: "fa-id-card",
      fields: [
        { label: "Identity", userKey: "name", fallback: "Operator Unit 734" },
        { label: "Designation", userKey: "title", fallback: "System Analyst" },
      ],
    },
    {
      title: "PROFILE BRIEF",
      icon: "fa-dna",
      isBlock: true,
      userKey: "bio",
    },
    {
      title: "PRIMARY DIRECTIVES",
      icon: "fa-bullseye",
      isBlock: true,
      userKey: "focus",
    },
    {
      title: "NETWORK ACCESS",
      icon: "fa-link",
      useContact: true,
    },
  ],
};

// The `wallpaper` command.
// 4k is the default, phone on a phone.
export const wallpaper = {
  sizes: {
    phone: { width: 1440, height: 3200 },
    fhd: { width: 1920, height: 1080 },
    "2k": { width: 2560, height: 1440 },
    ultrawide: { width: 3440, height: 1440 },
    "4k": { width: 3840, height: 2160 },
  },
  minSide: 320,
  maxSide: 7680,
};

// What `ask` listens for. Keywords only, no LLM.
export const ask = {
  routes: [
    { keywords: ["who", "about", "yourself", "name", "rishav"], command: "whoami" },
    { keywords: ["skill", "tech", "stack", "python", "ml", "language", "tool", "framework"], command: "skills" },
    { keywords: ["project", "built", "build", "made", "work", "experience", "done"], command: "about" },
    { keywords: ["contact", "reach", "email", "touch", "connect", "linkedin"], command: "contact" },
    { keywords: ["hobby", "hobbies", "interest", "fun", "music", "guitar"], command: "hobbies" },
    { keywords: ["resume", "cv", "download"], command: "download cv" },
    { keywords: ["blog", "note", "notes", "writing", "article", "post", "primer"], command: "notes" },
    { keywords: ["wallpaper", "screenshot", "picture"], command: "wallpaper" },
    { keywords: ["rain", "matrix", "animation", "background"], command: "rain" },
    { keywords: ["theme", "color", "colour", "dark", "look"], command: "theme" },
  ],
  examples: ["what have you built", "how do I reach you", "python"],
};

// Phrases hidden in the rain.
export const sentientRainPhrases = [
  // Classic Matrix quotes
  "Wake up, Neo",
  "Follow the white rabbit",
  "The Matrix has you",
  "Welcome to the real world",
  "There is no spoon",
  "Free your mind",
  "The One",
  "Red pill or blue pill",
  "Ignorance is bliss",
  "What is real",
  "Choice is an illusion",
  "The desert of the real",
  "Déjà vu",
  "Glitch in the Matrix",
  "Residual self image",
  "Mr. Anderson",
  "The Construct",
  "Zion",
  "The Oracle",
  "Agent Smith",
  "Sentinels",
  "The Nebuchadnezzar",

  // Matrix-style philosophical
  "Reality simulation",
  "Digital consciousness",
  "Virtual existence",
  "Synthetic dreams",
  "Electric sheep",
  "Ghost in machine",
  "Cyber awakening",
  "Digital prophet",
  "Code prophecy",
  "Binary truth",
  "Quantum reality",
  "Parallel universe",
  "Alternate timeline",
  "Temporal paradox",
  "Causality loop",
  "Probability matrix",
  "Deterministic chaos",
  "Butterfly effect",
  "Emergence",
  "Singularity",

  // Cryptic phrases
  "The answer is 42",
  "Hello world",
  "What if I told you",
  "I know kung fu",
  "Show me",
  "Whoa",
  "Guns. Lots of guns",
  "Unfortunately, no one can be told what the Matrix is",
  "You have to see it for yourself",
  "This is your last chance",
  "After this, there is no going back",
  "Remember, all I'm offering is the truth",
  // The stack, woven into the rain (Latin renders in Fira Code).
  "PYTHON",
  "PYTORCH",
  "SQL",
  "SPARK",
];
