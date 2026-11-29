// Presentation juice (Step 16): synthesized sound cues and a canvas confetti
// burst — vanilla JS, no dependencies, no audio files, no external requests
// (the fair may be offline). Exposes window.QBJuice with play(name),
// burst() and celebrate(). Loaded by the quiz page before quiz.js; call
// sites treat every helper as optional, so a failed load never breaks
// answering.
(function () {
  var MUTED_KEY = "qb-sound-muted";
  var REDUCED_MOTION =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Tailwind classes created from JS (kept as literals so the Tailwind
  // content scanner picks them up):
  // fixed inset-0 pointer-events-none z-50

  // --- Sound manager (WebAudio, synthesized cues, no files) ---------------

  var audioContext = null;

  function isMuted() {
    try {
      return window.localStorage.getItem(MUTED_KEY) === "1";
    } catch (err) {
      return false;
    }
  }

  function setMuted(muted) {
    try {
      window.localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
    } catch (err) {
      // Storage unavailable (private mode etc.): toggling still works,
      // the choice just does not survive a reload.
    }
  }

  // Lazily create the AudioContext on first user interaction (browser
  // autoplay policy — the first choice click qualifies); resume() covers a
  // context the browser started suspended.
  function getContext() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      return null;
    }
    if (!audioContext) {
      audioContext = new Ctx();
    }
    if (audioContext.state === "suspended") {
      audioContext.resume();
    }
    return audioContext;
  }

  // One short synthesized note: oscillator + exponential fade-out envelope.
  function tone(ctx, when, freq, duration, type, volume) {
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + duration);
  }

  var cues = {
    correct: function (ctx, t) {
      // Quick ascending two-note blip.
      tone(ctx, t, 523.25, 0.12, "square", 0.15);
      tone(ctx, t + 0.12, 783.99, 0.18, "square", 0.15);
    },
    wrong: function (ctx, t) {
      // Low short buzz.
      tone(ctx, t, 110, 0.25, "sawtooth", 0.2);
    },
    levelup: function (ctx, t) {
      // Short ascending arpeggio.
      tone(ctx, t, 523.25, 0.12, "square", 0.15);
      tone(ctx, t + 0.1, 659.25, 0.12, "square", 0.15);
      tone(ctx, t + 0.2, 783.99, 0.12, "square", 0.15);
      tone(ctx, t + 0.3, 1046.5, 0.25, "square", 0.15);
    },
    gameover: function (ctx, t) {
      // Short descending two-note.
      tone(ctx, t, 392, 0.2, "square", 0.15);
      tone(ctx, t + 0.18, 261.63, 0.35, "square", 0.15);
    },
  };

  function play(name) {
    if (isMuted()) {
      return;
    }
    var ctx = getContext();
    if (!ctx || !cues[name]) {
      return;
    }
    cues[name](ctx, ctx.currentTime);
  }

  // --- Confetti (vanilla canvas, no library) ------------------------------

  function burst(count) {
    if (REDUCED_MOTION) {
      return;
    }
    var total = count || 60;
    var canvas = document.createElement("canvas");
    canvas.className = "fixed inset-0 pointer-events-none z-50";
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    document.body.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    var colors = [
      "#f87171", "#fbbf24", "#34d399", "#60a5fa", "#a78bfa", "#f472b6",
    ];
    // Spawn near the top-center and fall with gravity.
    var atoms = [];
    for (var i = 0; i < total; i++) {
      atoms.push({
        x: canvas.width / 2 + (Math.random() - 0.5) * canvas.width * 0.4,
        y: -20 - Math.random() * 40,
        vx: (Math.random() - 0.5) * 4,
        vy: 2 + Math.random() * 3,
        size: 5 + Math.random() * 6,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.25,
        color: colors[i % colors.length],
      });
    }
    var startedAt = null;
    function frame(ts) {
      if (startedAt === null) {
        startedAt = ts;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (var j = 0; j < atoms.length; j++) {
        var a = atoms[j];
        a.vy += 0.15;
        a.x += a.vx;
        a.y += a.vy;
        a.rotation += a.vr;
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.rotation);
        ctx.fillStyle = a.color;
        ctx.fillRect(-a.size / 2, -a.size / 2, a.size, a.size * 0.6);
        ctx.restore();
      }
      if (ts - startedAt < 1500) {
        window.requestAnimationFrame(frame);
      } else if (canvas.parentNode) {
        canvas.parentNode.removeChild(canvas);
      }
    }
    window.requestAnimationFrame(frame);
  }

  function celebrate() {
    burst(120); // big burst for the level-up moment
    play("levelup");
  }

  // --- Mute toggle (small 🔊/🔇 button in the quiz header) ---------------

  function initSoundToggle() {
    var button = document.getElementById("sound-toggle");
    if (!button) {
      return;
    }
    function render() {
      button.textContent = isMuted() ? "🔇" : "🔊";
    }
    button.addEventListener("click", function () {
      setMuted(!isMuted());
      render();
    });
    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSoundToggle);
  } else {
    initSoundToggle();
  }

  window.QBJuice = {
    play: play,
    burst: burst,
    celebrate: celebrate,
  };
})();
