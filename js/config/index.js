// @ts-check
/**
 * @file Main configuration file for the application.
 */

// -- USER DETAILS --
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

// -- TERMINAL SETTINGS --
// Merged from previous steps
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
  messages: {
    opacity_current: (val) => `Current terminal opacity: ${val}`,
    opacity_unavailable: "Terminal opacity control not available.",
    text_examples:
      "Examples: term fontsize 13px, term fontsize small, term fontsize default, term fontsize large",
    text_current: (val) => `Current terminal font size: ${val}`,
    text_unavailable: "Terminal font size control not available.",
  },
};

// -- FONT DEFINITIONS --
export const fonts = {
  sansSerif: "'Inter', sans-serif",
  monospace: "'Fira Code', monospace",
  matrix: "'MatrixA', 'MatrixB', monospace",
};

// -- LOADER SCREEN SETTINGS --
export const loader = {
  // A short boot handshake — staged beats paced to land inside the ~1s loader
  // window (see statusCyclingInterval), resting on the final line as it fades.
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

// -- COMMAND: CONTACT --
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

// -- COMMAND: DATE --
// Merged from previous steps
export const date = {
  aliases: {
    utc: { iana: "Etc/UTC", desc: "Coordinated Universal Time..." },
    gmt: { iana: "Etc/GMT", desc: "Greenwich Mean Time." },
    est: { iana: "America/New_York", desc: "Eastern Standard Time..." },
    edt: { iana: "America/New_York", desc: "Eastern Daylight Time..." },
    cst: { iana: "America/Chicago", desc: "Central Standard Time..." },
    cdt: { iana: "America/Chicago", desc: "Central Daylight Time..." },
    mst: { iana: "America/Denver", desc: "Mountain Standard Time..." },
    mdt: { iana: "America/Denver", desc: "Mountain Daylight Time..." },
    pst: { iana: "America/Los_Angeles", desc: "Pacific Standard Time..." },
    pdt: { iana: "America/Los_Angeles", desc: "Pacific Daylight Time..." },
    ist: { iana: "Asia/Kolkata", desc: "Indian Standard Time." },
    jst: { iana: "Asia/Tokyo", desc: "Japan Standard Time." },
    aest: {
      iana: "Australia/Sydney",
      desc: "Australian Eastern Standard Time.",
    },
    bst: { iana: "Europe/London", desc: "British Summer Time." },
    cet: { iana: "Europe/Paris", desc: "Central European Time." },
  },
  locale: "en-US",
  options: {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "longOffset",
    hour12: true,
  },
  messages: {
    localTime: "Local Time",
    hint: "Hint: Try 'date utc', 'date est', 'date ist', etc.",
    unknown_alias: (alias) =>
      `Unknown timezone alias: '${alias}'. Also failed as direct IANA name.`,
    supported_aliases: (aliases) =>
      `Supported aliases: ${aliases}. You can also try IANA timezone names.`,
  },
};

// -- COMMAND: DOWNLOAD --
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

// -- MATRIX QUOTES (used by decode command) --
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

// -- THEME REGISTRY --
// Single source of truth for the theme *name list*. The actual colours live in
// css/themes.css (`body.theme-<name>`) — CSS is presentation. This registry is
// the authority for which theme names exist, so `availableThemes`, the `theme`
// tab-completion, and the `theme` man page all derive from it instead of each
// keeping their own hardcoded copy.
//
// Keys are the theme names (used as `theme-<name>` body classes and in
// `theme <name>`). `label` is a human-friendly display name for future UI.
// A `palette` key is intentionally left out for now: without one, the rain
// engine derives each theme's palette from its existing CSS variables, so
// every theme keeps its current look. (Reserved for hand-tuned palettes later.)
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

// -- COMMAND: HELP --
export const help = {
  title: "AVAILABLE COMMANDS",
  commandList: [
    // Portfolio
    { cmd: "whoami", display: "whoami", desc: "Display operator identification and profile." },
    { cmd: "skills", display: "skills", desc: "List my key skills (summary)." },
    { cmd: "skilltree [path]", display: "skilltree [path]", desc: "Explore skills. E.g., `skilltree se`." },
    { cmd: "hobbies", display: "hobbies", desc: "List my hobbies and interests." },
    { cmd: "contact", display: "contact", desc: "Show contact information." },
    { cmd: "download cv", display: "download cv", desc: "Download my CV." },
    { cmd: "about", display: "about", desc: "The plain, readable version of this site." },
    { cmd: "notes", display: "notes", desc: "Recent notes and primers." },
    // Customization
    {
      cmd: "theme <name>",
      display: "theme <name>",
      desc: (context) =>
        `Change color scheme. Available: ${[...context.config.help.availableThemes].sort().join(", ")}.`,
    },
    { cmd: "rain", display: "rain <subcommand>", desc: "Rain config: preset, font, size, gravity, glyphspeed, torch." },
    { cmd: "term", display: "term <subcommand>", desc: "Terminal config: opacity, fontsize, size." },
    { cmd: "toggleterm", display: "toggleterm", desc: "Hide/show terminal (Shortcut: Ctrl + \\)." },
    // Utility
    { cmd: "help", display: "help", desc: "Show this command list." },
    { cmd: "man <command>", display: "man <command>", desc: "Show detailed manual for a command." },
    { cmd: "clear", display: "clear", desc: "Clear terminal (keeps welcome)." },
    { cmd: "search [keyword]", display: "search [keyword]", desc: "Fuzzy search across hobbies, skills, and commands." },
    { cmd: "ask <question>", display: "ask <question>", desc: "Plain-English question — routes to the best matching command." },
    { cmd: "date [timezone]", display: "date [timezone]", desc: "Display date/time. Optional: utc, est, etc." },
    { cmd: "screenshot", display: "screenshot", desc: "Save a PNG of the rain canvas." },
    { cmd: "reset", display: "reset", desc: "Reset all preferences to defaults." },
  ],
  // Derived from the theme registry — the single source for theme names.
  // Runtime shape is unchanged (an array of theme-name strings), so every
  // existing reader (applyTheme validation, tab-completion, help text) works
  // as before.
  availableThemes: Object.keys(themes),
};

export const rainfont = {
  messages: {
    unknown: (name) =>
      `Unknown font set: '${name}'. Type 'rain font' for options.`,
  },
};

export const rainpreset = {
  messages: {
    no_presets: "No rain presets loaded or defined. Check config/rain.json.",
    unknown_preset: (name) =>
      `Unknown preset: '${name}'. Type 'rain preset' for options.`,
    applying: (name, desc) => `Applying preset '${name}'... (${desc})`,
  },
};

// -- COMMAND: RESIZE --
export const resize = {
  validUnitsRegex: "^\\d+(\\.\\d+)?(px|%|vw|vh|em|rem)$",
  messages: {
    resize_unavailable: "Terminal resize function not available.",
    invalid_units:
      "Invalid size units. Use px, %, vw, vh, em, or rem (e.g., 600px, 80%).",
  },
};

// -- COMMAND: WHOAMI --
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

// -- COMMAND: SCREENSHOT --
export const screenshot = {
  resolutions: {
    fhd: { w: 1920, h: 1080 },
    "2k": { w: 2560, h: 1440 },
  },
  messages: {
    usage: "Usage: screenshot [fhd | 2k]",
    invalid_resolution: (res) =>
      `Error: '${res}' is not a valid resolution. Use 'fhd' or '2k'.`,
    success: (filename, res) => `Screenshot saved as ${filename} (${res})`,
  },
};

// --- ASK: local natural-language routing (no LLM) ---
export const ask = {
  routes: [
    { keywords: ["who", "about", "yourself", "name", "rishav"], command: "whoami" },
    { keywords: ["skill", "tech", "stack", "python", "ml", "language", "tool", "framework"], command: "skills" },
    { keywords: ["project", "built", "build", "made", "work", "experience", "done"], command: "whoami" },
    { keywords: ["contact", "reach", "email", "touch", "connect", "linkedin"], command: "contact" },
    { keywords: ["hobby", "hobbies", "interest", "fun", "music", "guitar"], command: "hobbies" },
    { keywords: ["resume", "cv", "download"], command: "download cv" },
    { keywords: ["blog", "note", "notes", "writing", "article", "post", "primer"], command: "notes" },
    { keywords: ["rain", "matrix", "animation", "background"], command: "rain" },
    { keywords: ["theme", "color", "colour", "dark", "look"], command: "theme" },
  ],
  fallback:
    "I don't have a direct answer for that. Try <span class='output-success'>help</span> for everything, or <span class='output-success'>whoami</span> to start.",
};

// --- SENTIENT RAIN DATA ---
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
  // The stack, woven into the rain (Latin renders via the monospace fallback).
  "PYTHON",
  "PYTORCH",
  "SQL",
  "SPARK",
];
