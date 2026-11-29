// Quiz-taking logic: per-question flow with lives, one question at a time.
// On load: POST /start to create an attempt. Each choice click answers that
// question immediately via POST /answer, then the advance button reveals the
// next question. Game over finishes automatically; the last question finishes
// via the "Sonuçları Gör" button. Vanilla JS only, no dependencies.
(function () {
  // Tailwind classes used for dynamic states (kept as literals so the
  // Tailwind content scanner picks them up):
  // border-blue-600 bg-blue-100 border-green-600 bg-green-100 text-green-900
  // border-red-600 bg-red-100 text-red-900 border-gray-200 bg-gray-50
  // border-yellow-400 bg-yellow-100 bg-green-100 bg-red-100
  // opacity-60 pointer-events-none
  // bg-yellow-50 border-yellow-400 text-yellow-900 text-yellow-800
  // space-y-2 text-left
  // bg-blue-50 border border-blue-200 text-blue-900 rounded-lg p-3 mt-2
  // text-sm border-l-4 border-l-red-500 font-bold text-gray-900 mt-1
  // text-gray-700
  // hidden
  // Step 16 level-up overlay (all classes as scanner literals):
  // fixed inset-0 z-40 flex items-center justify-center bg-black
  // bg-opacity-60 p-4 w-full max-w-sm rounded-2xl border-2 border-yellow-400
  // bg-white p-8 text-center shadow-2xl text-3xl font-extrabold text-gray-900
  // mt-2 font-medium text-gray-600
  // Step 16 countdown classes toggled from JS (scanner literals):
  // bg-red-500 text-red-600

  function init() {
    var container = document.getElementById("quiz-container");
    var scoreBanner = document.getElementById("score-banner");
    var scoreText = document.getElementById("score-text");
    var gameoverBanner = document.getElementById("gameover-banner");
    var livesHearts = document.getElementById("lives-hearts");
    var livesText = document.getElementById("lives-text");
    var errorBox = document.getElementById("quiz-error");
    var advanceButton = document.getElementById("next-question-btn");
    var progressText = document.getElementById("quiz-progress");
    if (!container) {
      return;
    }
    var slug = container.getAttribute("data-slug");
    var cards = Array.prototype.slice.call(
      container.querySelectorAll(".question-card")
    );
    var attemptId = null;
    var maxLives = 3;
    var answeredCount = 0;
    var finished = false;
    var currentIndex = 0;
    var quizStartTime = Date.now();
    var firstInteractionMs = {}; // question_id -> ms since quiz start
    var lastInteractionMs = 0;
    var REDUCED_MOTION =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Juice helpers (Step 16): every call is a no-op when juice.js failed to
    // load, so a missing window.QBJuice never breaks answering.
    function juicePlay(name) {
      if (window.QBJuice) {
        window.QBJuice.play(name);
      }
    }

    function juiceBurst() {
      if (window.QBJuice) {
        window.QBJuice.burst();
      }
    }

    function juiceCelebrate() {
      if (window.QBJuice) {
        window.QBJuice.celebrate();
      }
    }

    // Per-question 20 s countdown (Step 16): a shrinking bar plus a live
    // seconds label. Purely visual timing — the time sent to /answer stays
    // the existing Date.now() measurement. When the countdown reaches zero
    // before the user answers, the question is submitted unanswered
    // (selected_choice null): it counts as wrong, costs a life, and the
    // reveal shows what the right answer was. Restarts on every question.
    var countdown = {
      intervalId: null,
      timeoutId: null,
      card: null,
      startedAt: 0,
      expired: false,
    };
    var COUNTDOWN_SECONDS = 20;
    var LOW_TIME_SECONDS = 5;

    function clearCountdown() {
      if (countdown.intervalId !== null) {
        clearInterval(countdown.intervalId);
        countdown.intervalId = null;
      }
      if (countdown.timeoutId !== null) {
        clearTimeout(countdown.timeoutId);
        countdown.timeoutId = null;
      }
    }

    function startCountdown(card) {
      clearCountdown();
      var bar = card.querySelector(".countdown-bar");
      var wrap = card.querySelector(".countdown-wrap");
      if (!bar || !wrap || REDUCED_MOTION) {
        return;
      }
      countdown.card = card;
      countdown.startedAt = Date.now();
      countdown.expired = false;

      wrap.classList.remove("hidden");
      var label = card.querySelector(".countdown-seconds");
      if (label) {
        label.textContent = "⏱ " + COUNTDOWN_SECONDS + " sn";
        label.classList.remove("text-red-600");
      }
      bar.classList.remove("bg-red-500");
      bar.classList.add("bg-blue-500");
      bar.style.transition = "none";
      bar.style.width = "100%";
      void bar.offsetWidth; // reflow so the reset applies before transitioning
      bar.style.transition =
        "width " + COUNTDOWN_SECONDS + "s linear";
      bar.style.width = "0%";

      countdown.intervalId = setInterval(function () {
        var remaining =
          COUNTDOWN_SECONDS - (Date.now() - countdown.startedAt) / 1000;
        if (label) {
          label.textContent =
            "⏱ " + Math.max(0, Math.ceil(remaining)) + " sn";
          if (remaining <= LOW_TIME_SECONDS) {
            label.classList.add("text-red-600");
          }
        }
        if (remaining <= LOW_TIME_SECONDS) {
          bar.classList.remove("bg-blue-500");
          bar.classList.add("bg-red-500");
        }
      }, 250);
      countdown.timeoutId = setTimeout(function () {
        expireQuestion(card);
      }, COUNTDOWN_SECONDS * 1000);
    }

    function stopCountdown(card) {
      clearCountdown();
      var wrap = card.querySelector(".countdown-wrap");
      if (wrap) {
        wrap.classList.add("hidden");
      }
    }

    // Countdown reached zero with no answer: submit the question as
    // unanswered (selected_choice null). The backend already treats null as
    // incorrect (schema: "null if left unanswered"), so no API change is
    // needed — the shared /answer response path below paints the reveal.
    function expireQuestion(card) {
      clearCountdown();
      if (
        finished ||
        attemptId === null ||
        card.getAttribute("data-answered") ||
        countdown.expired
      ) {
        return;
      }
      countdown.expired = true;
      var elapsedSeconds = Math.max(0, (Date.now() - countdown.startedAt) / 1000);
      answerCard(card, null, elapsedSeconds);
    }

    function showLevelUp(levelNumber, levelName) {
      // Full-screen celebration moment (Tailwind classes are listed in the
      // scanner comment at the top of this file). Auto-dismisses after ~2.5 s
      // or immediately on click, so it never blocks the following question.
      var overlay = document.createElement("div");
      overlay.className =
        "fixed inset-0 z-40 flex items-center justify-center bg-black bg-opacity-60 p-4";
      var card = document.createElement("div");
      card.className =
        "w-full max-w-sm rounded-2xl border-2 border-yellow-400 bg-white p-8 text-center shadow-2xl";
      var title = document.createElement("p");
      title.className = "text-3xl font-extrabold text-gray-900";
      title.textContent = "🎉 Seviye " + levelNumber + ": " + levelName + "!";
      var line = document.createElement("p");
      line.className = "mt-2 font-medium text-gray-600";
      line.textContent = "Tebrikler! Yeni seviyeye ulaştın.";
      card.appendChild(title);
      card.appendChild(line);
      overlay.appendChild(card);
      document.body.appendChild(overlay);

      var dismissTimer = null;
      function dismiss() {
        if (dismissTimer !== null) {
          clearTimeout(dismissTimer);
          dismissTimer = null;
        }
        if (overlay.parentNode) {
          overlay.parentNode.removeChild(overlay);
        }
      }
      dismissTimer = setTimeout(dismiss, 2500);
      overlay.addEventListener("click", dismiss);
    }

    function showError(message) {
      if (errorBox) {
        errorBox.textContent = message;
        errorBox.classList.remove("hidden");
      }
    }

    function hideError() {
      if (errorBox) {
        errorBox.classList.add("hidden");
      }
    }

    function updateLives(lives) {
      if (livesHearts) {
        var full = "";
        var empty = "";
        for (var i = 0; i < lives; i++) {
          full += "❤️";
        }
        for (var j = 0; j < maxLives - lives; j++) {
          empty += "🤍";
        }
        livesHearts.textContent = full + empty;
      }
      if (livesText) {
        livesText.textContent =
          lives === 1 ? "1 canın kaldı" : lives + " canın kaldı";
      }
    }

    function lockCard(card) {
      var labels = card.querySelectorAll(".choice-label");
      labels.forEach(function (label) {
        label.classList.add("pointer-events-none");
      });
      var inputs = card.querySelectorAll(".choice-input");
      inputs.forEach(function (input) {
        input.disabled = true;
      });
      card.setAttribute("data-answered", "true");
    }

    function unlockCard(card) {
      var labels = card.querySelectorAll(".choice-label");
      labels.forEach(function (label) {
        label.classList.remove("pointer-events-none");
      });
      var inputs = card.querySelectorAll(".choice-input");
      inputs.forEach(function (input) {
        input.disabled = false;
        input.checked = false;
      });
      card.removeAttribute("data-answered");
    }

    function lockAllUnanswered() {
      cards.forEach(function (card) {
        if (!card.getAttribute("data-answered")) {
          lockCard(card);
          var inputs = card.querySelectorAll(".choice-input");
          inputs.forEach(function (input) {
            input.disabled = true;
          });
        }
      });
    }

    function hideAdvanceButton() {
      if (advanceButton) {
        advanceButton.classList.add("hidden");
      }
    }

    function revealAdvanceButton() {
      if (advanceButton) {
        advanceButton.textContent =
          answeredCount >= cards.length ? "Sonuçları Gör" : "Sonraki Soru →";
        advanceButton.classList.remove("hidden");
        // On tall cards the button can sit below the fold; scroll the
        // minimum needed to show it (no-op when it is already visible).
        advanceButton.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }

    function showCard(index) {
      cards.forEach(function (card, i) {
        if (i === index) {
          card.classList.remove("hidden");
        } else {
          card.classList.add("hidden");
        }
      });
      if (progressText) {
        progressText.textContent =
          "Soru " + (index + 1) + " / " + cards.length;
      }
      startCountdown(cards[index]);
      hideAdvanceButton();
    }

    function hideQuestionArea() {
      container.classList.add("hidden");
      hideAdvanceButton();
    }

    function paintAnswer(
      card,
      selected,
      correctChoice,
      isCorrect,
      xpAwarded,
      speedBonus
    ) {
      var labels = card.querySelectorAll(".choice-label");
      labels.forEach(function (label) {
        var choice = label.getAttribute("data-choice");
        label.classList.remove(
          "border-blue-600",
          "bg-blue-100",
          "border-gray-200",
          "bg-gray-50",
          "hover:border-blue-400",
          "hover:bg-blue-50"
        );
        if (choice === correctChoice) {
          label.classList.add(
            "border-green-600",
            "bg-green-100",
            "text-green-900"
          );
        } else if (choice === selected && !isCorrect) {
          label.classList.add("border-red-600", "bg-red-100", "text-red-900");
        } else {
          label.classList.add("border-gray-200", "bg-gray-50", "opacity-60");
        }
      });
      var feedback = card.querySelector(".answer-feedback");
      if (feedback) {
        feedback.classList.remove("hidden");
        if (isCorrect) {
          feedback.textContent = "✅ Doğru!";
          if (speedBonus > 0) {
            feedback.textContent +=
              " +" + xpAwarded + " XP (+" + speedBonus + " hız bonusu!)";
          }
          feedback.classList.add("bg-green-100", "text-green-900");
          feedback.classList.remove("bg-red-100", "text-red-900");
        } else if (selected === null) {
          feedback.textContent = "⏰ Süre doldu! Bu soru cevapsız kaldı.";
          feedback.classList.add("bg-red-100", "text-red-900");
          feedback.classList.remove("bg-green-100", "text-green-900");
        } else {
          feedback.textContent = "❌ Yanlış! Doğru cevap işaretlendi.";
          feedback.classList.add("bg-red-100", "text-red-900");
          feedback.classList.remove("bg-green-100", "text-green-900");
        }
      }
    }

    function showSummary(data) {
      if (scoreBanner && scoreText) {
        scoreText.textContent = data.score + " / " + data.total + " doğru";
        scoreBanner.classList.remove("hidden");
        var xpText = document.getElementById("xp-text");
        if (xpText && typeof data.xp_earned !== "undefined") {
          xpText.textContent =
            "+" +
            data.xp_earned +
            " Deneyim Puanı kazandın! Toplam: " +
            data.total_xp +
            " Deneyim Puanı — Seviye " +
            data.level_number +
            " (" +
            data.level_name +
            ")";
        }
        scoreBanner.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      showReview(data.review);
    }

    function showReview(entries) {
      var box = document.getElementById("answer-review");
      var list = document.getElementById("answer-review-list");
      if (!box || !list || !entries || entries.length === 0) {
        return;
      }
      entries.forEach(function (entry) {
        var row = document.createElement("div");
        row.className = "rounded-lg border-2 border-gray-200 bg-white p-3";
        var icon = "⏳"; // unanswered (game over): never shown as "chosen"
        if (entry.selected_choice) {
          icon = entry.is_correct ? "✅" : "❌";
          if (!entry.is_correct) {
            row.classList.add("border-l-4", "border-l-red-500");
          }
        }
        var header = document.createElement("p");
        header.className = "font-bold text-gray-900";
        header.textContent = icon + " " + entry.question_text;
        var detail = document.createElement("p");
        detail.className = "mt-1 text-sm text-gray-700";
        if (entry.selected_choice) {
          detail.textContent =
            "Senin cevabın: " +
            entry.selected_choice +
            " — Doğru cevap: " +
            entry.correct_choice;
        } else {
          detail.textContent =
            "Cevaplanmadı — Doğru cevap: " + entry.correct_choice;
        }
        row.appendChild(header);
        row.appendChild(detail);
        if (entry.explanation) {
          var explanation = document.createElement("p");
          explanation.className =
            "bg-blue-50 border border-blue-200 text-blue-900 rounded-lg p-3 mt-2 text-sm";
          explanation.textContent = "💡 Açıklama: " + entry.explanation;
          row.appendChild(explanation);
        }
        list.appendChild(row);
      });
      box.classList.remove("hidden");
    }

    function showBadges(badges) {
      var box = document.getElementById("new-badges");
      if (!box || !badges || badges.length === 0) {
        return;
      }
      badges.forEach(function (badge) {
        var card = document.createElement("div");
        card.className =
          "rounded-xl border-2 border-yellow-400 bg-yellow-50 p-3 text-left";
        var title = document.createElement("p");
        title.className = "font-extrabold text-yellow-900";
        title.textContent = "🏅 Yeni rozet: " + badge.name;
        var description = document.createElement("p");
        description.className = "text-sm text-yellow-800";
        description.textContent = badge.description;
        card.appendChild(title);
        card.appendChild(description);
        box.appendChild(card);
      });
      box.classList.remove("hidden");
    }

    function finishAttempt() {
      if (finished || attemptId === null) {
        return;
      }
      finished = true;
      fetch("/quizzes/" + encodeURIComponent(slug) + "/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attempt_id: attemptId }),
      })
        .then(function (resp) {
          if (!resp.ok) {
            throw new Error("finish failed: " + resp.status);
          }
          return resp.json();
        })
        .then(function (data) {
          hideQuestionArea();
          if (typeof data.lives_remaining !== "undefined") {
            updateLives(data.lives_remaining);
          }
          showSummary(data);
          showBadges(data.new_badges);
        })
        .catch(function () {
          finished = false;
          showError(
            "Sonuçlar alınırken bir hata oluştu. Lütfen sayfayı yenileyip tekrar dene."
          );
        });
    }

    function answerCard(card, selected, forcedTimeSeconds) {
      if (
        finished ||
        attemptId === null ||
        card.getAttribute("data-answered")
      ) {
        return;
      }
      // Disable this question's inputs immediately (prevent double-answer),
      // and stop the countdown so expiry can't fire mid-request.
      lockCard(card);
      stopCountdown(card);
      hideError();
      var qid = card.getAttribute("data-question-id");

      // Elapsed time since this question was first interacted with, minus
      // the previous question's interaction time (0 for the first question).
      // A countdown-expired submission passes its own elapsed time instead.
      var timeTakenSeconds;
      if (typeof forcedTimeSeconds === "number") {
        timeTakenSeconds = forcedTimeSeconds;
      } else {
        var firstMs = firstInteractionMs[qid];
        if (typeof firstMs === "undefined") {
          firstMs = Date.now() - quizStartTime;
          firstInteractionMs[qid] = firstMs;
        }
        timeTakenSeconds = Math.max(0, (firstMs - lastInteractionMs) / 1000);
        lastInteractionMs = firstMs;
      }

      fetch("/quizzes/" + encodeURIComponent(slug) + "/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attempt_id: attemptId,
          question_id: parseInt(qid, 10),
          selected_choice: selected,
          time_taken_seconds: timeTakenSeconds,
        }),
      })
        .then(function (resp) {
          if (!resp.ok) {
            throw new Error("answer failed: " + resp.status);
          }
          return resp.json();
        })
        .then(function (data) {
          answeredCount += 1;
          paintAnswer(
            card,
            selected,
            data.correct_choice,
            data.is_correct,
            data.xp_awarded,
            data.speed_bonus
          );
          if (data.explanation) {
            var feedbackBox = card.querySelector(".answer-feedback");
            if (feedbackBox) {
              var panel = document.createElement("div");
              panel.className =
                "bg-blue-50 border border-blue-200 text-blue-900 rounded-lg p-3 mt-2 text-sm";
              panel.textContent = "💡 Açıklama: " + data.explanation;
              feedbackBox.insertAdjacentElement("afterend", panel);
            }
          }
          // Presentation juice: level-up gets its own full-screen moment
          // (celebrate = big burst + levelup sound), so the per-answer cue
          // and a second confetti burst are skipped in that tick. Game over
          // plays only the gameover cue, never the wrong-answer buzz too.
          if (data.level_up) {
            showLevelUp(data.level_number, data.level_name);
            juiceCelebrate();
          } else if (data.game_over) {
            juicePlay("gameover");
          } else if (data.is_correct) {
            juicePlay("correct");
            juiceBurst();
          } else {
            juicePlay("wrong");
          }
          if (typeof data.lives_remaining !== "undefined") {
            updateLives(data.lives_remaining);
          }
          if (data.game_over) {
            lockAllUnanswered();
            hideQuestionArea();
            if (gameoverBanner) {
              gameoverBanner.classList.remove("hidden");
              gameoverBanner.scrollIntoView({
                behavior: "smooth",
                block: "center",
              });
            }
            finishAttempt();
          } else {
            revealAdvanceButton();
          }
        })
        .catch(function () {
          unlockCard(card);
          startCountdown(card); // retry fairly: full window again
          showError(
            "Cevap gönderilirken bir hata oluştu. Lütfen tekrar dene."
          );
        });
    }

    // Record the first interaction time per question (for speed bonus).
    cards.forEach(function (card) {
      var qid = card.getAttribute("data-question-id");
      var inputs = card.querySelectorAll(".choice-input");
      inputs.forEach(function (input) {
        input.addEventListener("change", function () {
          if (!(qid in firstInteractionMs)) {
            firstInteractionMs[qid] = Date.now() - quizStartTime;
          }
        });
      });
    });

    cards.forEach(function (card) {
      var inputs = card.querySelectorAll(".choice-input");
      inputs.forEach(function (input) {
        input.addEventListener("change", function () {
          if (finished || card.getAttribute("data-answered")) {
            return;
          }
          answerCard(card, input.value);
        });
      });
    });

    // One question at a time: the template renders only the first card
    // visible; showCard keeps card/progress/button state consistent.
    showCard(0);

    // Advance to the next question, or finish from the last one.
    if (advanceButton) {
      advanceButton.addEventListener("click", function () {
        // Guard against double-clicks: hide the button immediately.
        hideAdvanceButton();
        if (answeredCount >= cards.length) {
          finishAttempt();
          return;
        }
        currentIndex += 1;
        showCard(currentIndex);
        var nextCard = cards[currentIndex];
        if (nextCard) {
          nextCard.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    }

    // Start the attempt on page load.
    fetch("/quizzes/" + encodeURIComponent(slug) + "/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    })
      .then(function (resp) {
        if (!resp.ok) {
          throw new Error("start failed: " + resp.status);
        }
        return resp.json();
      })
      .then(function (data) {
        attemptId = data.attempt_id;
        if (typeof data.lives_remaining !== "undefined") {
          maxLives = data.lives_remaining;
          updateLives(data.lives_remaining);
        }
      })
      .catch(function () {
        lockAllUnanswered();
        showError(
          "Quiz başlatılamadı. Lütfen sayfayı yenileyip tekrar dene."
        );
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
