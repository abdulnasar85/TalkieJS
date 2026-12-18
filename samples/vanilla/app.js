/* Vanilla JS sample for the TalkieJS core build. */
import { Talkie, defineCommand, getVoiceLabel, toTalkieError } from 'talkiejs';

const $ = (id) => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element;
};

const els = {
  text: $('text-input'),
  voice: $('voice-select'),
  rate: $('rate'),
  pitch: $('pitch'),
  rateOut: $('rate-out'),
  pitchOut: $('pitch-out'),
  speak: $('speak-btn'),
  pause: $('pause-btn'),
  resume: $('resume-btn'),
  stop: $('stop-btn'),
  mic: $('mic-btn'),
  textForm: $('text-form'),
  command: $('command-input'),
  interim: $('interim'),
  log: $('log'),
  statePill: $('state-pill'),
  micPill: $('mic-pill'),
  speechError: $('speech-error'),
  recognitionError: $('recognition-error'),
  voicesCount: $('voices-count'),
  supportGrid: $('support-grid'),
  supportNotes: $('support-notes'),
};

const talkie = new Talkie({ lang: 'en-US', rate: 1, pitch: 1 });

let todos = ['Buy milk', 'Call the dentist'];
let listening = false;
let stopRequested = false;
let logId = 0;

/* ---------- Small helpers ---------- */

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function showError(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

function hash(value) {
  let result = 0;
  for (const character of value) {
    result = (result * 31 + character.codePointAt(0)) >>> 0;
  }
  return result;
}

function extractCity(input) {
  const match = input.match(
    /(?:weather|forecast)(?:\s+(?:in|for|at|of))?\s+([\p{L}\s'-]+?)(?=\s+(?:today|tomorrow|now|please)\b|\?|$)/iu,
  );
  const cleaned = match?.[1]
    ?.replace(/\b(please|today|tomorrow|now)\b/gi, '')
    .trim();
  return cleaned || null;
}

function describeError(error) {
  switch (error.code) {
    case 'permission-denied':
      return 'Microphone access was blocked. Allow it in your browser settings, or type a command below.';
    case 'no-speech':
      return 'I did not hear anything. Try again, or type a command below.';
    case 'timeout':
      return 'I did not hear an answer in time. Try again, or type a command below.';
    case 'unsupported':
      return 'Speech recognition is not available in this browser. Use the text input instead.';
    case 'audio-capture':
      return 'No microphone was found or it could not be started.';
    default:
      return error.message;
  }
}

/* ---------- Speak controls ---------- */

function updateSpeechUi() {
  const { state } = talkie;
  const speaking = state === 'speaking';
  const paused = state === 'paused';
  const active = speaking || paused;

  els.statePill.textContent = state[0].toUpperCase() + state.slice(1);
  els.statePill.dataset.state = state;
  els.speak.disabled = !talkie.support.speechSynthesis;
  els.pause.disabled = !speaking;
  els.resume.disabled = !paused;
  els.stop.disabled = !active;
}

els.rate.addEventListener('input', () => {
  const value = Number(els.rate.value);
  els.rateOut.textContent = value.toFixed(2);
  talkie.configure({ rate: value });
});

els.pitch.addEventListener('input', () => {
  const value = Number(els.pitch.value);
  els.pitchOut.textContent = value.toFixed(2);
  talkie.configure({ pitch: value });
});

els.speak.addEventListener('click', async () => {
  showError(els.speechError, '');
  try {
    await talkie.speak(els.text.value, { interrupt: true });
  } catch (cause) {
    const error = toTalkieError(cause);
    if (!error.isAbort) showError(els.speechError, error.message);
  }
});

els.pause.addEventListener('click', () => talkie.pause());
els.resume.addEventListener('click', () => talkie.resume());
els.stop.addEventListener('click', () => {
  talkie.cancel();
});

els.voice.addEventListener('change', () => {
  const selected = els.voice.selectedOptions[0];
  const uri = els.voice.value;
  if (!uri) {
    talkie.setVoice(undefined);
    return;
  }
  const voice = talkie.getVoices().find((candidate) => candidate.voiceURI === uri);
  talkie.setVoice(voice ?? selected?.textContent ?? undefined);
});

/* ---------- Voices ---------- */

function renderVoices(voices) {
  const previous = els.voice.value;
  els.voice.replaceChildren();
  const auto = new Option('Auto (browser default)', '');
  els.voice.append(auto);

  const groups = new Map();
  for (const voice of voices) {
    const list = groups.get(voice.lang) ?? [];
    list.push(voice);
    groups.set(voice.lang, list);
  }
  for (const lang of [...groups.keys()].sort()) {
    const group = document.createElement('optgroup');
    group.label = lang;
    for (const voice of groups.get(lang).sort((a, b) => a.name.localeCompare(b.name))) {
      group.append(new Option(getVoiceLabel(voice), voice.voiceURI));
    }
    els.voice.append(group);
  }

  els.voice.disabled = voices.length === 0;
  if (voices.some((voice) => voice.voiceURI === previous)) {
    els.voice.value = previous;
  } else {
    els.voice.value = '';
  }
  els.voicesCount.textContent = `${voices.length} voice${voices.length === 1 ? '' : 's'}`;
}

/* ---------- Support panel ---------- */

function renderSupport() {
  const support = talkie.support;
  const rows = [
    ['Speech synthesis', support.speechSynthesis ? 'Available' : 'Unavailable'],
    ['Speech recognition', support.speechRecognition ? 'Available' : 'Unavailable'],
    ['Microphone API', support.microphone ? 'Available' : 'Unavailable'],
    ['Secure context', support.secureContext ? 'Yes' : 'No — use HTTPS'],
    ['Overall', support.level],
  ];
  els.supportGrid.replaceChildren(
    ...rows.map(([label, value]) => {
      const tile = document.createElement('div');
      tile.className = 'tile';
      const name = document.createElement('span');
      name.textContent = label;
      const status = document.createElement('strong');
      status.textContent = value;
      tile.append(name, status);
      return tile;
    }),
  );
  els.supportNotes.textContent = support.notes.join(' ');
}

/* ---------- Commands ---------- */

talkie.registerCommand(
  defineCommand({
    name: 'weather',
    description: 'Mock weather lookup by city.',
    patterns: [/weather|forecast/i],
    handler: async (input) => {
      const city = extractCity(input) ?? 'your area';
      await wait(350);
      const seed = hash(city.toLowerCase());
      const conditions = ['clear skies', 'light rain', 'strong wind', 'partly cloudy skies'];
      const condition = conditions[seed % conditions.length];
      const temperature = 12 + (seed % 17);
      return `In ${city}, it's ${temperature} degrees Celsius with ${condition}.`;
    },
  }),
);

talkie.registerCommand(
  defineCommand({
    name: 'time',
    description: 'Speaks the current local time.',
    patterns: ['time', 'what time is it'],
    handler: () => {
      const now = new Date();
      return `It's ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`;
    },
  }),
);

talkie.registerCommand(
  defineCommand({
    name: 'add-todo',
    description: 'Adds an item to the in-memory todo list.',
    patterns: [
      /add (?<item>.+?) to (?:my |the )?(?:todo|to-?do|shopping )?list/i,
      /remember to (?<item>.+)/i,
    ],
    handler: (_input, match) => {
      const item = (match?.groups?.item ?? '').replace(/[.!?]+$/, '').trim();
      if (!item) return 'I could not work out what to add.';
      todos = [...todos, item];
      return `Added ${item} to your list. You now have ${todos.length} items.`;
    },
  }),
);

talkie.registerCommand(
  defineCommand({
    name: 'read-todos',
    description: 'Reads the todo list.',
    patterns: ['todo list', 'read my list', 'read my todos', 'my todos', "what's on my list"],
    handler: () => {
      if (todos.length === 0) return 'Your todo list is empty.';
      return `Your todo list has ${todos.length} items: ${todos.join(', ')}.`;
    },
  }),
);

talkie.registerCommand(
  defineCommand({
    name: 'joke',
    description: 'Tells a developer joke.',
    patterns: ['joke', 'make me laugh'],
    handler: () => {
      const jokes = [
        'Why do programmers prefer dark mode? Because light attracts bugs.',
        'Why did the developer go broke? Because they used up all their cache.',
        'There are only ten kinds of people: those who understand binary and those who do not.',
      ];
      return jokes[Math.floor(Math.random() * jokes.length)];
    },
  }),
);

talkie.registerCommand(
  defineCommand({
    name: 'help',
    description: 'Lists the things you can say.',
    patterns: ['help', 'what can you do', 'what can i say'],
    handler: () =>
      'You can ask about the weather, ask for the time, add something to your todo list, read your todo list, or ask for a joke.',
  }),
);

/* ---------- Command log ---------- */

function addLogEntry({ input, command, response, error = false }) {
  logId += 1;
  const item = document.createElement('li');
  item.className = `log-entry${error ? ' is-error' : ''}`;

  const head = document.createElement('div');
  head.className = 'log-head';
  const badge = document.createElement('span');
  badge.className = 'pill pill-accent';
  badge.textContent = command;
  head.append(badge);

  const inputLine = document.createElement('p');
  inputLine.className = 'log-input';
  inputLine.textContent = `“${input}”`;

  const responseLine = document.createElement('p');
  responseLine.className = 'log-response';
  responseLine.textContent = response;

  item.append(head, inputLine, responseLine);
  els.log.prepend(item);
  while (els.log.children.length > 8) els.log.lastElementChild?.remove();
}

async function runCommand(rawInput, source) {
  const input = rawInput.trim();
  if (!input) return;

  showError(els.recognitionError, '');
  els.interim.replaceChildren();
  els.interim.textContent = `Processing “${input}”…`;

  try {
    const result = await talkie.handle(input, { speak: true });
    const response =
      typeof result?.result === 'string'
        ? result.result
        : result
          ? 'Command completed.'
          : 'Sorry, I could not understand that.';
    addLogEntry({
      input,
      command: result ? `${result.command.name} · ${source}` : 'No match',
      response,
    });
    els.interim.textContent = `${source === 'voice' ? 'Heard' : 'Ran'}: “${input}”`;
  } catch (cause) {
    const error = toTalkieError(cause);
    if (error.isAbort) return;
    addLogEntry({
      input,
      command: 'Error',
      response: error.message,
      error: true,
    });
    els.interim.textContent = `“${input}”`;
  }
}

/* ---------- Voice input ---------- */

async function startVoiceCommand() {
  if (listening) {
    stopRequested = true;
    talkie.stopListening();
    return;
  }

  stopRequested = false;
  showError(els.recognitionError, '');
  els.interim.textContent = 'Listening… say a command.';

  try {
    const result = await talkie.listen({
      interimResults: true,
      timeout: 8000,
      onInterim: (interim) => {
        els.interim.textContent = `Hearing: “${interim.transcript}”`;
      },
    });
    await runCommand(result.transcript, 'voice');
  } catch (cause) {
    const error = toTalkieError(cause);
    if (stopRequested || error.isAbort) {
      els.interim.textContent = 'Listening stopped.';
      return;
    }
    els.interim.textContent = 'No command was captured.';
    showError(els.recognitionError, describeError(error));
  }
}

els.mic.addEventListener('click', () => {
  void startVoiceCommand();
});

els.textForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const value = els.command.value;
  els.command.value = '';
  void runCommand(value, 'text');
});

/* ---------- Engine events ---------- */

talkie.on('statechange', (state) => {
  updateSpeechUi();
  listening = state === 'listening';
  els.mic.classList.toggle('is-listening', listening);
  els.mic.setAttribute('aria-pressed', String(listening));
  els.mic.textContent = listening ? '⏹ Stop listening' : '🎙️ Ask with your voice';
  els.micPill.textContent = listening ? 'Listening…' : 'Not listening';
  els.micPill.dataset.state = listening ? 'listening' : 'idle';
});

talkie.on('voiceschanged', (voices) => renderVoices(voices));

/* ---------- Start-up ---------- */

async function init() {
  els.rateOut.textContent = Number(els.rate.value).toFixed(2);
  els.pitchOut.textContent = Number(els.pitch.value).toFixed(2);
  updateSpeechUi();
  renderSupport();

  const support = talkie.support;
  if (!support.speechSynthesis) {
    showError(
      els.speechError,
      'Speech synthesis is not supported in this browser. Try a recent Chrome, Edge, Safari, or Firefox.',
    );
  }
  if (!support.speechRecognition) {
    els.mic.disabled = true;
    els.mic.title = 'Speech recognition is not supported in this browser';
    els.mic.textContent = '🎙️ Voice unavailable — type below';
  }

  try {
    const voices = await talkie.ready();
    renderVoices(voices);
  } catch {
    renderVoices(talkie.getVoices());
  }
  renderSupport();
}

void init();
