(() => {
  "use strict";

  const canvas = document.getElementById("galaxy");
  const context = canvas.getContext("2d", { alpha: false });
  const questionScreen = document.getElementById("question-screen");
  const confirmationScreen = document.getElementById("confirmation-screen");
  const answerStage = document.getElementById("answer-stage");
  const yesButton = document.getElementById("yes-button");
  const noButton = document.getElementById("no-button");
  const confirmationHeading = document.getElementById("confirmation-heading");
  const heartWave = document.getElementById("heart-wave");
  const planForm = document.getElementById("plan-form");
  const wizardPanel = document.getElementById("wizard-panel");
  const sentState = document.getElementById("sent-state");
  const sentHeading = document.getElementById("sent-heading");
  const placeInput = document.getElementById("place-input");
  const dateInput = document.getElementById("date-input");
  const timeInput = document.getElementById("time-input");
  const stepCount = document.getElementById("step-count");
  const wizardPrompt = document.getElementById("wizard-prompt");
  const formMessage = document.getElementById("form-message");
  const backButton = document.getElementById("back-button");
  const nextButton = document.getElementById("next-button");
  const sendButton = document.getElementById("send-button");
  const fallbackDm = document.getElementById("fallback-dm");
  const wizardSteps = Array.from(document.querySelectorAll(".wizard-step"));
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let stars = [];
  let nodes = [];
  let animationFrame = 0;
  let lastFrameTime = 0;
  let successStarted = false;
  let currentWizardStep = 1;
  let lastEvadeTime = 0;
  let touchAttemptLocked = false;
  let touchAttemptTimer = 0;

  const pointer = {
    x: -1000,
    y: -1000,
    active: false,
    type: "mouse",
  };

  const randomBetween = (min, max) => min + Math.random() * (max - min);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function createStar() {
    const angle = randomBetween(0, Math.PI * 2);
    const speed = randomBetween(0.018, 0.11);
    return {
      x: randomBetween(0, width),
      y: randomBetween(0, height),
      radius: randomBetween(0.32, 1.12),
      opacity: randomBetween(0.16, 0.62),
      phase: randomBetween(0, Math.PI * 2),
      twinkleSpeed: randomBetween(0.45, 1.2),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
    };
  }

  function createNode() {
    const angle = randomBetween(0, Math.PI * 2);
    const speed = randomBetween(0.035, 0.14);
    return {
      x: randomBetween(0, width),
      y: randomBetween(0, height),
      radius: randomBetween(0.55, 1.3),
      opacity: randomBetween(0.38, 0.7),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
    };
  }

  function populateParticles() {
    const area = width * height;
    const compact = Math.min(width, height) < 700;
    const starCount = Math.round(
      clamp(area * (compact ? 0.00023 : 0.00018), compact ? 76 : 150, compact ? 150 : 360),
    );
    const nodeCount = Math.round(
      clamp(area * (compact ? 0.000105 : 0.00009), compact ? 42 : 68, compact ? 76 : 210),
    );

    stars = Array.from({ length: starCount }, createStar);
    nodes = Array.from({ length: nodeCount }, createNode);
  }

  function resizeCanvas() {
    const previousWidth = width;
    const previousHeight = height;
    const bounds = canvas.getBoundingClientRect();
    width = Math.max(1, bounds.width);
    height = Math.max(1, bounds.height);
    const compact = Math.min(width, height) < 700;
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    const canvasWidth = Math.round(width * pixelRatio);
    const canvasHeight = Math.round(height * pixelRatio);
    if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
    }
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    if (stars.length && nodes.length && previousWidth > 0 && previousHeight > 0) {
      const scaleX = width / previousWidth;
      const scaleY = height / previousHeight;
      for (const star of stars) {
        star.x = clamp(star.x * scaleX, 0, width);
        star.y = clamp(star.y * scaleY, 0, height);
      }
      for (const node of nodes) {
        node.x = clamp(node.x * scaleX, 0, width);
        node.y = clamp(node.y * scaleY, 0, height);
      }
    } else {
      populateParticles();
    }
    keepNoButtonInsideViewport();
    drawFrame(performance.now(), false);
  }

  function getViewportBounds() {
    const viewport = window.visualViewport;
    if (viewport && viewport.scale <= 1.01) {
      return {
        left: viewport.offsetLeft,
        top: viewport.offsetTop,
        width: viewport.width,
        height: viewport.height,
      };
    }
    return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  }

  function keepNoButtonInsideViewport() {
    if (!noButton || noButton.hidden || noButton.dataset.hasMoved !== "true") return;
    if (!noButton.classList.contains("is-roaming")) return;

    const margin = 12;
    const viewport = getViewportBounds();
    const minX = viewport.left + margin;
    const minY = viewport.top + margin;
    const maxX = Math.max(minX, viewport.left + viewport.width - noButton.offsetWidth - margin);
    const maxY = Math.max(minY, viewport.top + viewport.height - noButton.offsetHeight - margin);
    const currentX = Number.parseFloat(noButton.style.getPropertyValue("--roam-x"));
    const currentY = Number.parseFloat(noButton.style.getPropertyValue("--roam-y"));
    noButton.style.setProperty(
      "--roam-x",
      clamp(Number.isFinite(currentX) ? currentX : minX, minX, maxX) + "px",
    );
    noButton.style.setProperty(
      "--roam-y",
      clamp(Number.isFinite(currentY) ? currentY : minY, minY, maxY) + "px",
    );

    const noRect = noButton.getBoundingClientRect();
    const yesRect = yesButton.getBoundingClientRect();
    if (
      noRect.left < yesRect.right + 14 &&
      noRect.right > yesRect.left - 14 &&
      noRect.top < yesRect.bottom + 14 &&
      noRect.bottom > yesRect.top - 14
    ) {
      relocateNoButton();
    }
  }

  function updatePointerPosition(event) {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.type = event.pointerType || "mouse";
  }

  function moveParticles(delta) {
    const influenceRadius = Math.min(155, Math.max(105, width * 0.12));

    for (const star of stars) {
      star.x += star.vx * delta;
      star.y += star.vy * delta;
      if (star.x < -2) star.x = width + 2;
      if (star.x > width + 2) star.x = -2;
      if (star.y < -2) star.y = height + 2;
      if (star.y > height + 2) star.y = -2;
    }

    for (const node of nodes) {
      node.x += node.vx * delta;
      node.y += node.vy * delta;

      if (pointer.active && !prefersReducedMotion.matches) {
        const dx = pointer.x - node.x;
        const dy = pointer.y - node.y;
        const distance = Math.hypot(dx, dy);
        if (distance < influenceRadius && distance > 0.01) {
          const influence = 1 - distance / influenceRadius;
          node.x += dx * influence * 0.0045 * delta;
          node.y += dy * influence * 0.0045 * delta;
        }
      }

      if (node.x < 0 || node.x > width) node.vx *= -1;
      if (node.y < 0 || node.y > height) node.vy *= -1;
      node.x = clamp(node.x, 0, width);
      node.y = clamp(node.y, 0, height);
    }
  }

  function drawStars(time) {
    for (const star of stars) {
      const twinkle = prefersReducedMotion.matches
        ? 0
        : Math.sin(time * 0.001 * star.twinkleSpeed + star.phase) * 0.13;
      const opacity = clamp(star.opacity + twinkle, 0.1, 0.76);

      context.beginPath();
      context.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      context.fillStyle = "rgba(255, 255, 255, " + opacity.toFixed(3) + ")";
      context.fill();
    }
  }

  function drawNetwork() {
    const compact = Math.min(width, height) < 700;
    const connectionDistance = compact ? 112 : 156;
    const pointerDistance = compact ? 112 : 158;
    const edges = [];

    context.lineCap = "round";
    for (let i = 0; i < nodes.length; i += 1) {
      const first = nodes[i];
      for (let j = i + 1; j < nodes.length; j += 1) {
        const second = nodes[j];
        const dx = first.x - second.x;
        const dy = first.y - second.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= connectionDistance) continue;

        let opacity = 0.12 + (1 - distance / connectionDistance) * 0.34;
        if (pointer.active) {
          const centerX = (first.x + second.x) * 0.5;
          const centerY = (first.y + second.y) * 0.5;
          const cursorDistance = Math.hypot(pointer.x - centerX, pointer.y - centerY);
          opacity += Math.max(0, 1 - cursorDistance / pointerDistance) * 0.2;
        }

        edges.push({ first, second, opacity });
      }
    }

    if (edges.length) {
      context.beginPath();
      for (const edge of edges) {
        context.moveTo(edge.first.x, edge.first.y);
        context.lineTo(edge.second.x, edge.second.y);
      }
      context.lineWidth = compact ? 1.05 : 1.2;
      context.strokeStyle = "rgba(255, 61, 174, 0.3)";
      context.shadowColor = "rgba(255, 61, 174, 0.95)";
      context.shadowBlur = 10;
      context.stroke();
      context.shadowBlur = 0;
      context.shadowColor = "transparent";

      context.lineWidth = 0.72;
      for (const edge of edges) {
        context.beginPath();
        context.moveTo(edge.first.x, edge.first.y);
        context.lineTo(edge.second.x, edge.second.y);
        context.strokeStyle =
          "rgba(255, 75, 184, " + Math.min(edge.opacity, 0.62).toFixed(3) + ")";
        context.stroke();
      }
    }

    for (const node of nodes) {
      const cursorDistance = pointer.active
        ? Math.hypot(pointer.x - node.x, pointer.y - node.y)
        : Infinity;
      const proximity = Math.max(0, 1 - cursorDistance / pointerDistance);
      const radius = node.radius + proximity * 0.65;
      const opacity = Math.min(0.92, node.opacity + proximity * 0.22);

      context.beginPath();
      context.arc(node.x, node.y, radius, 0, Math.PI * 2);
      context.fillStyle = "rgba(255, 118, 201, " + opacity.toFixed(3) + ")";
      context.fill();
    }

  }

  function drawFrame(time, shouldMove) {
    if (!context) return;

    if (shouldMove && !prefersReducedMotion.matches) {
      const elapsed = lastFrameTime ? (time - lastFrameTime) / 16.667 : 1;
      moveParticles(clamp(elapsed, 0.25, 2));
    }
    lastFrameTime = time;

    context.fillStyle = "#000000";
    context.fillRect(0, 0, width, height);
    drawStars(time);
    drawNetwork();
  }

  function animate(time) {
    if (document.hidden || prefersReducedMotion.matches) {
      animationFrame = 0;
      drawFrame(time, false);
      return;
    }
    drawFrame(time, true);
    animationFrame = window.requestAnimationFrame(animate);
  }

  function startAnimation() {
    if (animationFrame || document.hidden || prefersReducedMotion.matches) {
      drawFrame(performance.now(), false);
      return;
    }
    lastFrameTime = 0;
    animationFrame = window.requestAnimationFrame(animate);
  }

  function stopAnimation() {
    if (!animationFrame) return;
    window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }

  function syncMotionPreference() {
    if (prefersReducedMotion.matches) {
      stopAnimation();
      drawFrame(performance.now(), false);
    } else {
      startAnimation();
    }
  }

  // The canvas background uses small, independent star and network particle layers.
  // A capped device-pixel ratio keeps the same crisp drawing affordable on phones.
  if (context) {
    window.addEventListener("resize", resizeCanvas, { passive: true });
    window.addEventListener("orientationchange", resizeCanvas, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", resizeCanvas, { passive: true });
      window.visualViewport.addEventListener("scroll", keepNoButtonInsideViewport, {
        passive: true,
      });
    }

    window.addEventListener(
      "pointermove",
      (event) => {
        updatePointerPosition(event);
        pointer.active =
          event.pointerType === "mouse" || event.pointerType === "pen" || event.buttons > 0;
        if (
          event.pointerType === "mouse" &&
          !successStarted &&
          performance.now() - lastEvadeTime > 560 &&
          pointNearNoButton(event.clientX, event.clientY, 88)
        ) {
          relocateNoButton();
        }
        if (prefersReducedMotion.matches) drawFrame(performance.now(), false);
      },
      { passive: true },
    );

    window.addEventListener(
      "pointerdown",
      (event) => {
        updatePointerPosition(event);
        pointer.active = true;
        if (prefersReducedMotion.matches) drawFrame(performance.now(), false);
      },
      { passive: true },
    );

    window.addEventListener(
      "pointerup",
      (event) => {
        if (event.pointerType !== "mouse" && event.pointerType !== "pen") {
          pointer.active = false;
        }
        if (prefersReducedMotion.matches) drawFrame(performance.now(), false);
      },
      { passive: true },
    );

    window.addEventListener(
      "pointercancel",
      () => {
        pointer.active = false;
        if (prefersReducedMotion.matches) drawFrame(performance.now(), false);
      },
      { passive: true },
    );

    window.addEventListener(
      "pointerout",
      (event) => {
        if (event.pointerType === "mouse" && event.relatedTarget === null) {
          pointer.active = false;
          if (prefersReducedMotion.matches) drawFrame(performance.now(), false);
        }
      },
      { passive: true },
    );

    window.addEventListener(
      "blur",
      () => {
        pointer.active = false;
        if (prefersReducedMotion.matches) drawFrame(performance.now(), false);
      },
      { passive: true },
    );

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopAnimation();
      } else {
        startAnimation();
      }
    });

    if (typeof prefersReducedMotion.addEventListener === "function") {
      prefersReducedMotion.addEventListener("change", syncMotionPreference);
    } else {
      prefersReducedMotion.addListener(syncMotionPreference);
    }

    resizeCanvas();
    startAnimation();
  }

  function buttonCenter(button) {
    const rect = button.getBoundingClientRect();
    return {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    };
  }

  // Move NO into the viewport layer, then pick a distant point clear of YES and the cursor.
  function relocateNoButton() {
    if (successStarted) return;

    const firstEscape = !noButton.classList.contains("is-roaming");
    if (firstEscape) {
      const startingRect = noButton.getBoundingClientRect();
      noButton.style.transition = "none";
      document.body.appendChild(noButton);
      noButton.style.setProperty("--roam-x", startingRect.left + "px");
      noButton.style.setProperty("--roam-y", startingRect.top + "px");
      noButton.classList.add("is-roaming");
      noButton.getBoundingClientRect();
      noButton.style.removeProperty("transition");
    }

    const buttonWidth = noButton.offsetWidth;
    const buttonHeight = noButton.offsetHeight;
    const margin = 12;
    const viewport = getViewportBounds();
    const minX = viewport.left + margin;
    const minY = viewport.top + margin;
    const maxX = Math.max(minX, viewport.left + viewport.width - buttonWidth - margin);
    const maxY = Math.max(minY, viewport.top + viewport.height - buttonHeight - margin);
    const oldRect = noButton.getBoundingClientRect();
    const cardRect = questionScreen.querySelector(".glass-card").getBoundingClientRect();
    const yesRect = buttonCenter(yesButton);
    const safeGap = 18;
    const cursorActive = pointer.active;
    const cursorDistance = Math.max(112, Math.min(176, viewport.width * 0.36));
    const minTravel = Math.max(72, Math.min(180, viewport.width * 0.22));
    const candidates = [];
    const attempts = 144;

    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const x = randomBetween(minX, maxX);
      const y = randomBetween(minY, maxY);
      const overlapsYes =
        x < yesRect.left + yesRect.width + safeGap &&
        x + buttonWidth > yesRect.left - safeGap &&
        y < yesRect.top + yesRect.height + safeGap &&
        y + buttonHeight > yesRect.top - safeGap;
      const movedEnough = Math.hypot(x - oldRect.left, y - oldRect.top) > minTravel;
      const awayFromCursor =
        !cursorActive ||
        Math.hypot(x + buttonWidth / 2 - pointer.x, y + buttonHeight / 2 - pointer.y) >
          cursorDistance;
      const outsideCard =
        x + buttonWidth < cardRect.left ||
        x > cardRect.right ||
        y + buttonHeight < cardRect.top ||
        y > cardRect.bottom;

      if (
        !overlapsYes &&
        movedEnough &&
        awayFromCursor &&
        (!firstEscape || outsideCard)
      ) {
        candidates.push({ x, y });
        if (candidates.length >= 8) break;
      }
    }

    if (candidates.length) {
      const next = candidates[Math.floor(Math.random() * candidates.length)];
      noButton.style.setProperty("--roam-x", next.x.toFixed(1) + "px");
      noButton.style.setProperty("--roam-y", next.y.toFixed(1) + "px");
    } else {
      const fallbackPoints = [
        { x: minX, y: minY },
        { x: maxX, y: minY },
        { x: minX, y: maxY },
        { x: maxX, y: maxY },
        { x: clamp(viewport.left + viewport.width / 2 - buttonWidth / 2, minX, maxX), y: minY },
        { x: clamp(viewport.left + viewport.width / 2 - buttonWidth / 2, minX, maxX), y: maxY },
      ];
      const safePoint = fallbackPoints
        .filter((point) => {
        const overlapsYes =
            point.x < yesRect.left + yesRect.width + safeGap &&
            point.x + buttonWidth > yesRect.left - safeGap &&
            point.y < yesRect.top + yesRect.height + safeGap &&
            point.y + buttonHeight > yesRect.top - safeGap;
          const outsideCard =
            point.x + buttonWidth < cardRect.left ||
            point.x > cardRect.right ||
            point.y + buttonHeight < cardRect.top ||
            point.y > cardRect.bottom;
          return !overlapsYes && (!firstEscape || outsideCard);
        })
        .sort((first, second) => {
          const firstDistance = Math.hypot(first.x - oldRect.left, first.y - oldRect.top);
          const secondDistance = Math.hypot(second.x - oldRect.left, second.y - oldRect.top);
          return secondDistance - firstDistance;
        })[0];
      if (safePoint) {
        noButton.style.setProperty("--roam-x", safePoint.x + "px");
        noButton.style.setProperty("--roam-y", safePoint.y + "px");
      }
    }

    noButton.dataset.hasMoved = "true";
    lastEvadeTime = performance.now();
  }

  function pointNearNoButton(clientX, clientY, threshold) {
    const rect = noButton.getBoundingClientRect();
    const closestX = clamp(clientX, rect.left, rect.right);
    const closestY = clamp(clientY, rect.top, rect.bottom);
    return Math.hypot(clientX - closestX, clientY - closestY) < threshold;
  }

  // Recheck between pointer events so NO can escape if the pointer stays still near it.
  window.setInterval(() => {
    if (
      !successStarted &&
      !questionScreen.hidden &&
      pointer.type === "mouse" &&
      pointer.active &&
      performance.now() - lastEvadeTime > 640 &&
      pointNearNoButton(pointer.x, pointer.y, 88)
    ) {
      relocateNoButton();
    }
  }, 140);

  function registerTouchAttempt(event) {
    const contact = event.changedTouches?.[0] || event.touches?.[0];
    const clientX = Number.isFinite(event.clientX) ? event.clientX : contact?.clientX;
    const clientY = Number.isFinite(event.clientY) ? event.clientY : contact?.clientY;
    if (Number.isFinite(clientX) && Number.isFinite(clientY)) {
      pointer.x = clientX;
      pointer.y = clientY;
      pointer.type = event.pointerType || "touch";
      pointer.active = true;
    }
    if (event.cancelable) event.preventDefault();
    event.stopPropagation();
    if (touchAttemptLocked || successStarted) return;

    touchAttemptLocked = true;
    relocateNoButton();
    window.clearTimeout(touchAttemptTimer);
    touchAttemptTimer = window.setTimeout(() => {
      touchAttemptLocked = false;
    }, 520);
  }

  // Touch attempts move NO on contact and cancel the synthetic click that follows a tap.
  noButton.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch" || event.pointerType === "pen") {
      registerTouchAttempt(event);
    }
  });
  noButton.addEventListener("touchstart", registerTouchAttempt, { passive: false });
  noButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (touchAttemptLocked) {
      touchAttemptLocked = false;
      window.clearTimeout(touchAttemptTimer);
      return;
    }
    if (performance.now() - lastEvadeTime > 120) relocateNoButton();
  });

  noButton.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (performance.now() - lastEvadeTime > 120) relocateNoButton();
    }
  });

  function todayAsISODate() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function showWizardStep(step, shouldFocus = true) {
    currentWizardStep = clamp(step, 1, 3);
    for (const item of wizardSteps) {
      item.hidden = Number(item.dataset.step) !== currentWizardStep;
    }
    stepCount.textContent = `STEP ${currentWizardStep} OF 3`;
    wizardPrompt.textContent = [
      "First, tell me where you'd like to go.",
      "Lovely. Which day works for you?",
      "And what time should we meet?",
    ][currentWizardStep - 1];
    backButton.hidden = currentWizardStep === 1;
    nextButton.hidden = currentWizardStep === 3;
    sendButton.hidden = currentWizardStep !== 3;
    formMessage.textContent = "";
    fallbackDm.hidden = true;
    if (shouldFocus) {
      const currentInput = wizardSteps.find((item) => !item.hidden)?.querySelector("input");
      currentInput?.focus({ preventScroll: true });
    }
  }

  function validateCurrentStep() {
    if (currentWizardStep === 1 && !placeInput.value.trim()) {
      formMessage.textContent = "Add a place or idea first.";
      placeInput.focus({ preventScroll: true });
      return false;
    }
    if (currentWizardStep === 2) {
      if (!dateInput.value) {
        formMessage.textContent = "Choose a date so I know when to save the evening.";
        dateInput.focus({ preventScroll: true });
        return false;
      }
      if (dateInput.value < dateInput.min) {
        formMessage.textContent = "Pick today or a day in the future.";
        dateInput.focus({ preventScroll: true });
        return false;
      }
    }
    if (currentWizardStep === 3 && !timeInput.value) {
      formMessage.textContent = "Pick a time that works for you.";
      timeInput.focus({ preventScroll: true });
      return false;
    }
    formMessage.textContent = "";
    return true;
  }

  function startHeartWave() {
    if (prefersReducedMotion.matches) return;
    const emojis = ["❤️", "💘", "🥰", "🥹", "❤️‍🩹"];
    const columns = Math.max(1, Math.ceil(window.innerWidth / 88));
    const rows = Math.max(1, Math.ceil(window.innerHeight / 70));
    const total = Math.min(columns * rows, 220);
    heartWave.replaceChildren();
    for (let index = 0; index < total; index += 1) {
      const item = document.createElement("span");
      const column = index % columns;
      const row = Math.floor(index / columns);
      item.className = "heart-wave__emoji";
      item.textContent = emojis[index % emojis.length];
      item.style.setProperty("--delay", `${(column + row) * 18}ms`);
      heartWave.append(item);
    }
    heartWave.hidden = false;
    window.requestAnimationFrame(() => heartWave.classList.add("is-active"));
    window.setTimeout(() => {
      heartWave.classList.remove("is-active");
      window.setTimeout(() => {
        heartWave.hidden = true;
        heartWave.replaceChildren();
      }, 220);
    }, 2100);
  }

  async function sendDatePlan(event) {
    event.preventDefault();
    if (currentWizardStep !== 3 || !validateCurrentStep()) return;

    const apiBase = (window.INVITATION_API_URL || "").replace(/\/+$/, "");
    if (!apiBase) {
      formMessage.textContent = "The email service isn't connected yet. You can DM me instead.";
      fallbackDm.hidden = false;
      return;
    }

    sendButton.disabled = true;
    sendButton.textContent = "SENDING YOUR PLAN…";
    formMessage.textContent = "Sending your plan to my inbox…";
    fallbackDm.hidden = true;
    try {
      const response = await fetch(`${apiBase}/api/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          place: placeInput.value.trim(),
          date: dateInput.value,
          time: timeInput.value,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "local time",
          website: planForm.elements.website.value,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "The email could not be sent.");

      wizardPanel.hidden = true;
      sentState.hidden = false;
      sentHeading.focus({ preventScroll: true });
      window.setTimeout(() => window.location.assign("https://ig.me/m/girik._.z"), 1100);
    } catch (error) {
      formMessage.textContent =
        error.message === "Failed to fetch"
          ? "I couldn't reach the email service. Please try again or DM me instead."
          : error.message || "I couldn't send that just now. Please try again or DM me instead.";
      fallbackDm.hidden = false;
    } finally {
      sendButton.disabled = false;
      sendButton.textContent = "GO TO MY DMs ↗";
    }
  }

  dateInput.min = todayAsISODate();
  showWizardStep(1, false);
  nextButton.addEventListener("click", () => {
    if (validateCurrentStep()) showWizardStep(currentWizardStep + 1);
  });
  backButton.addEventListener("click", () => showWizardStep(currentWizardStep - 1));
  planForm.addEventListener("submit", sendDatePlan);

  function acceptInvitation() {
    if (successStarted) return;
    successStarted = true;

    // Lock the first screen before its fade-out so the transition cannot be triggered twice.
    questionScreen.classList.add("is-leaving");
    questionScreen.setAttribute("aria-hidden", "true");
    yesButton.disabled = true;
    noButton.disabled = true;
    noButton.hidden = true;
    startHeartWave();

    window.setTimeout(() => {
      questionScreen.hidden = true;
      questionScreen.inert = true;
      confirmationScreen.hidden = false;
      confirmationScreen.inert = false;
      confirmationScreen.setAttribute("aria-hidden", "false");

      window.requestAnimationFrame(() => {
        confirmationScreen.classList.add("is-active");
        confirmationHeading.focus({ preventScroll: true });
      });
    }, 410);
  }

  yesButton.addEventListener("click", acceptInvitation);
})();

