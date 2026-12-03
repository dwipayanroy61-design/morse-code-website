const morseCode = {
    A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".",
    F: "..-.", G: "--.", H: "....", I: "..", J: ".---",
    K: "-.-", L: ".-..", M: "--", N: "-.", O: "---",
    P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-",
    U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--",
    Z: "--..",
    0: "-----", 1: ".----", 2: "..---", 3: "...--",
    4: "....-", 5: ".....", 6: "-....", 7: "--...",
    8: "---..", 9: "----.",
    ".": ".-.-.-", ",": "--..--", "?": "..--..",
    "!": "-.-.--", "'": ".----.", "(": "-.--.",
    ")": "-.--.-", "&": ".-...", ":": "---...",
    ";": "-.-.-.", "=": "-...-", "+": ".-.-.",
    "-": "-....-", "_": "..--.-", '"': ".-..-.",
    "$": "...-..-", "@": ".--.-."
};

const reverseMorse = {};
for (const character in morseCode) {
    reverseMorse[morseCode[character]] = character;
}

const inputText = document.getElementById("inputText");
const outputText = document.getElementById("outputText");
const morseDisplay = document.getElementById("morseDisplay");
const charCount = document.getElementById("charCount");
const inputLabel = document.getElementById("inputLabel");
const modeButtons = document.querySelectorAll(".mode-btn");
const clearBtn = document.getElementById("clearBtn");
const copyBtn = document.getElementById("copyBtn");
const playBtn = document.getElementById("playBtn");
const stopBtn = document.getElementById("stopBtn");
const speedRange = document.getElementById("speedRange");
const speedValue = document.getElementById("speedValue");
const themeBtn = document.getElementById("themeBtn");
const alphabetGrid = document.getElementById("alphabetGrid");
const learningModeBtn = document.getElementById("learningModeBtn");
let slowLearningMode = true;
const morsePopup = document.getElementById("morsePopup");
const popupLetter = document.getElementById("popupLetter");
const popupMorse = document.getElementById("popupMorse");
const popupPlayBtn = document.getElementById("popupPlayBtn");
const closePopup = document.getElementById("closePopup");

let selectedPopupLetter = "";
let currentMode = "encode";
let audioContext = null;
let activeOscillators = [];
let playbackToken = 0;
let playbackTimers = [];

function encodeText(text) {
    return text.toUpperCase()
        .split(" ")
        .map(word => word.split("")
            .map(character => morseCode[character] || "")
            .filter(Boolean)
            .join(" "))
        .filter(Boolean)
        .join(" / ");
}

function decodeMorse(code) {
    return code.trim()
        .split(/\s*\/\s*/)
        .map(word => word.trim()
            .split(/\s+/)
            .filter(Boolean)
            .map(signal => reverseMorse[signal] || "?")
            .join(""))
        .join(" ");
}

function clearActiveHighlights() {
    document.querySelectorAll(".morse-symbol.active, .popup-symbol.active").forEach(element => {
        element.classList.remove("active");
    });
}

function convertText() {
    const text = inputText.value.trim();
    charCount.textContent = inputText.value.length + " CHARACTERS";

    if (!text) {
        morseDisplay.textContent = "Your result will appear here...";
        return;
    }

    if (currentMode === "encode") {
        const result = encodeText(text);
        morseDisplay.innerHTML = "";

        result.split("").forEach((symbol, index) => {
            if (symbol === "." || symbol === "-") {
                const span = document.createElement("span");
                span.className = "morse-symbol";
                span.dataset.index = String(index);
                span.textContent = symbol;
                morseDisplay.appendChild(span);
            } else {
                morseDisplay.appendChild(document.createTextNode(symbol));
            }
        });
    } else {
        morseDisplay.textContent = decodeMorse(text);
    }
}

function stopAudio() {
    playbackToken++;

    playbackTimers.forEach(timer => {
        clearTimeout(timer);
        cancelAnimationFrame(timer);
    });
    playbackTimers = [];

    activeOscillators.forEach(oscillator => {
        try {
            oscillator.stop();
        } catch (error) {
            // Oscillator may already have stopped.
        }
    });

    activeOscillators = [];

    if (audioContext && audioContext.state !== "closed") {
        const oldContext = audioContext;
        audioContext = null;
        oldContext.close().catch(() => { });
    } else {
        audioContext = null;
    }

    clearActiveHighlights();
    playBtn.disabled = false;
    stopBtn.disabled = true;
    popupPlayBtn.disabled = false;
}

function scheduleTone(duration, startTime, symbolIndex, token) {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = "sine";
    oscillator.frequency.value = 600;

    gain.gain.setValueAtTime(0, startTime);
    gain.gain.setValueAtTime(0.15, startTime + 0.005);
    gain.gain.setValueAtTime(
        0.15,
        startTime + Math.max(0.006, duration - 0.005)
    );
    gain.gain.setValueAtTime(0, startTime + duration);

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    oscillator.start(startTime);
    oscillator.stop(startTime + duration);

    activeOscillators.push(oscillator);

    if (currentMode !== "encode") return;

    let animationId;

    function syncHighlight() {
        if (token !== playbackToken || !audioContext) return;

        const currentTime = audioContext.currentTime;

        if (currentTime >= startTime && currentTime < startTime + duration) {
            clearActiveHighlights();

            const symbol = document.querySelector(
                `.morse-symbol[data-index="${symbolIndex}"]`
            );

            if (symbol) {
                symbol.classList.add("active");
                symbol.scrollIntoView({
                    behavior: "auto",
                    block: "nearest"
                });
            }
        }

        if (currentTime < startTime + duration) {
            animationId = requestAnimationFrame(syncHighlight);
        } else {
            clearActiveHighlights();
        }
    }

    animationId = requestAnimationFrame(syncHighlight);
    playbackTimers.push(animationId);
}

async function playMorse() {
    const result = currentMode === "encode"
        ? encodeText(inputText.value.trim())
        : inputText.value.trim().replace(/\s*\/\s*/g, " / ");

    if (!result) return;

    if (!/^[.\-/\s]+$/.test(result)) {
        alert("Invalid Morse code. Use dots, dashes, spaces and slashes.");
        return;
    }

    stopAudio();
    const token = playbackToken;

    const context = new (
        window.AudioContext || window.webkitAudioContext
    )();

    audioContext = context;

    try {
        await context.resume();

        if (token !== playbackToken) return;

        const unit = 1.2 / Number(speedRange.value);
        const symbolPause = slowLearningMode ? unit * 1.5 : 0;

        let scheduledTime = context.currentTime + 0.1;

        playBtn.disabled = true;
        stopBtn.disabled = false;

        for (let i = 0; i < result.length; i++) {
            if (token !== playbackToken) return;

            const signal = result[i];

            if (signal === "." || signal === "-") {
                const duration = signal === "." ? unit : unit * 3;

                scheduleTone(duration, scheduledTime, i, token);

                scheduledTime += duration + symbolPause;

            } else if (signal === " ") {
                if (result[i - 1] !== "/" && result[i + 1] !== "/") {
                    scheduledTime += unit * 3;
                }

            } else if (signal === "/") {
                scheduledTime += unit * 7;
            }
        }

        const totalDuration = Math.max(
            0,
            (scheduledTime - context.currentTime) * 1000
        );

        const finishTimer = setTimeout(() => {
            if (token === playbackToken) {
                stopAudio();
            }
        }, totalDuration + 1000);

        playbackTimers.push(finishTimer);

    } catch (error) {
        console.error("Audio playback error:", error);

        if (token === playbackToken) {
            stopAudio();
        }
    }
}
function highlightPopupSymbol(index, startTime, duration, token) {
    function syncHighlight() {
        if (token !== playbackToken || !audioContext) return;

        const currentTime = audioContext.currentTime;

        if (currentTime >= startTime && currentTime < startTime + duration) {
            document.querySelectorAll(".popup-symbol").forEach(symbol => {
                symbol.classList.remove("active");
            });

            const symbol = document.querySelector(
                `.popup-symbol[data-index="${index}"]`
            );

            if (symbol) {
                symbol.classList.add("active");
            }
        }

        if (currentTime < startTime + duration) {
            const animationId = requestAnimationFrame(syncHighlight);
            playbackTimers.push(animationId);
        }
    }

    requestAnimationFrame(syncHighlight);
}
async function playPopupMorse() {
    const code = morseCode[selectedPopupLetter];

    if (!code) return;

    stopAudio();

    const token = playbackToken;
    const context = new (
        window.AudioContext || window.webkitAudioContext
    )();

    audioContext = context;

    try {
        await context.resume();

        if (token !== playbackToken) return;

        const unit = 1.2 / Number(speedRange.value);
        const symbolPause = slowLearningMode ? unit * 1.5 : 0;

        let scheduledTime = context.currentTime + 0.1;

        stopBtn.disabled = false;
        popupPlayBtn.disabled = true;

        for (let i = 0; i < code.length; i++) {
            if (token !== playbackToken) return;

            const symbol = code[i];
            const duration = symbol === "." ? unit : unit * 3;

            const oscillator = context.createOscillator();
            const gain = context.createGain();

            oscillator.type = "sine";
            oscillator.frequency.value = 600;

            gain.gain.setValueAtTime(0, scheduledTime);
            gain.gain.setValueAtTime(0.15, scheduledTime + 0.005);
            gain.gain.setValueAtTime(0, scheduledTime + duration);

            oscillator.connect(gain);
            gain.connect(context.destination);

            oscillator.start(scheduledTime);
            oscillator.stop(scheduledTime + duration);

            activeOscillators.push(oscillator);

            highlightPopupSymbol(i, scheduledTime, duration, token);

            scheduledTime += duration + unit + symbolPause;
        }

        const totalDuration =
            (scheduledTime - context.currentTime) * 1000;

        const finishTimer = setTimeout(() => {
            if (token === playbackToken) {
                stopAudio();
            }
        }, totalDuration + 500);

        playbackTimers.push(finishTimer);

    } catch (error) {
        console.error("Popup audio error:", error);

        if (token === playbackToken) {
            stopAudio();
        }
    }
}
inputText.addEventListener("input", () => {
    stopAudio();
    convertText();
});

modeButtons.forEach(button => {
    button.addEventListener("click", () => {
        stopAudio();

        modeButtons.forEach(btn => {
            btn.classList.remove("active");
        });

        button.classList.add("active");

        currentMode = button.dataset.mode;

        if (currentMode === "encode") {
            inputLabel.textContent = "YOUR MESSAGE";
            inputText.placeholder = "Type your message here...";
        } else {
            inputLabel.textContent = "MORSE CODE";
            inputText.placeholder = "Enter dots and dashes...";
        }

        inputText.value = "";
        convertText();
    });
});

clearBtn.addEventListener("click", () => {
    stopAudio();
    inputText.value = "";
    convertText();
});

copyBtn.addEventListener("click", async () => {
    const result = morseDisplay.textContent;

    if (!result || result === "Your result will appear here...") {
        return;
    }

    try {
        await navigator.clipboard.writeText(result);

        copyBtn.textContent = "Copied ✓";

        setTimeout(() => {
            copyBtn.textContent = "Copy result ↗";
        }, 1500);

    } catch (error) {
        alert("Clipboard access failed. Try using localhost or HTTPS.");
    }
});

speedRange.addEventListener("input", () => {
    speedValue.textContent = speedRange.value + " WPM";
});

playBtn.addEventListener("click", playMorse);
stopBtn.addEventListener("click", stopAudio);

themeBtn.addEventListener("click", () => {
    document.body.classList.toggle("light");

    const isLight = document.body.classList.contains("light");

    themeBtn.textContent = isLight ? "☾" : "☀";

    localStorage.setItem(
        "morseTheme",
        isLight ? "light" : "dark"
    );
});

const savedTheme = localStorage.getItem("morseTheme");

if (savedTheme === "light") {
    document.body.classList.add("light");
}

themeBtn.textContent = document.body.classList.contains("light")
    ? "☾"
    : "☀";

function generateAlphabet() {
    alphabetGrid.innerHTML = "";

    for (const character in morseCode) {
        if (!/[A-Z0-9]/.test(character)) continue;

        const card = document.createElement("button");
        card.type = "button";
        card.className = "alphabet-card";

        const letter = document.createElement("strong");
        letter.textContent = character;

        const signal = document.createElement("span");
        signal.textContent = morseCode[character];

        card.appendChild(letter);
        card.appendChild(signal);

        card.addEventListener("click", () => {
            stopAudio();

            selectedPopupLetter = character;

            popupLetter.textContent = character;
            popupMorse.innerHTML = "";

            morseCode[character].split("").forEach((symbol, index) => {
                const span = document.createElement("span");
                span.className = "popup-symbol";
                span.dataset.index = index;
                span.textContent = symbol;
                popupMorse.appendChild(span);
            });

            morsePopup.classList.add("show");
        });

        alphabetGrid.appendChild(card);
    }
}

generateAlphabet();
convertText();

speedValue.textContent = speedRange.value + " WPM";
learningModeBtn.classList.add("active");

learningModeBtn.addEventListener("click", () => {
    slowLearningMode = !slowLearningMode;

    learningModeBtn.textContent = slowLearningMode
        ? "🐢 Slow Learning: ON"
        : "▶ Normal Mode: ON";

    learningModeBtn.classList.toggle("active", slowLearningMode);

    stopAudio();
});
popupPlayBtn.addEventListener("click", playPopupMorse);

closePopup.addEventListener("click", () => {
    stopAudio();
    morsePopup.classList.remove("show");
});

morsePopup.addEventListener("click", (event) => {
    if (event.target === morsePopup) {
        stopAudio();
        morsePopup.classList.remove("show");
    }
});