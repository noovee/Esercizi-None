const video = document.getElementById("webcam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const sheet = document.getElementById("sheet");
const barsLayer = document.getElementById("bars-layer");
const cells = Array.from(document.querySelectorAll(".cell"));
const bandEl = document.querySelector(".band");

const weightEl = document.getElementById("weightValue");
const letterEl = document.getElementById("letterValue");
const statusEl = document.getElementById("statusValue");


const LEFT_HAND = "Right";   /* mano sinistra */
const RIGHT_HAND = "Left";   /* mano destra */

const SMOOTHING = 0.15;
let smoothHandX = 0.4;
let smoothHandY = 0.4;
let smoothLayoutOpen = 0.25;
let smoothTypeOpen = 0.35;
let smoothTypeTilt = 0;

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
];

/* pattern blocchi 12 colonne */
const COLUMN_PATTERNS = [
  { width: 1.5, startWhite: true,  weights: [18, 12, 24, 14, 20, 12] },
  { width: 0.6, startWhite: false, weights: [10, 22, 14, 26, 12, 16] },
  { width: 1.8, startWhite: true,  weights: [26, 16, 12, 28, 10, 8]  },
  { width: 0.5, startWhite: false, weights: [14, 28, 18, 22, 10, 8]  },
  { width: 1.2, startWhite: true,  weights: [22, 14, 20, 30, 8,  6]  },
  { width: 0.7, startWhite: false, weights: [16, 20, 12, 34, 10, 8]  },
  { width: 1.6, startWhite: true,  weights: [12, 10, 14, 38, 14, 12] },
  { width: 0.6, startWhite: false, weights: [8,  14, 10, 32, 20, 16] },
  { width: 1.3, startWhite: true,  weights: [10, 8,  12, 26, 24, 20] },
  { width: 0.8, startWhite: false, weights: [6,  12, 8,  22, 28, 24] },
  { width: 1.7, startWhite: true,  weights: [8,  6,  10, 18, 32, 26] },
  { width: 1.1, startWhite: false, weights: [12, 8,  6,  16, 30, 28] },
];

const barColumns = [];

COLUMN_PATTERNS.forEach((cfg, colIdx) => {
  const col = document.createElement("div");
  col.className = "bar-col";

  const blocks = cfg.weights.map((baseWeight, blockIdx) => {
    const block = document.createElement("div");
    const isWhite = cfg.startWhite ? blockIdx % 2 === 0 : blockIdx % 2 === 1;
    block.className = `block ${isWhite ? "is-white" : "is-black"}`;
    col.appendChild(block);
    return { el: block, baseWeight, blockIdx };
  });

  barsLayer.appendChild(col);
  barColumns.push({
    nx: (colIdx + 0.5) / COLUMN_PATTERNS.length,
    baseColWidth: cfg.width,
    blocks,
  });
});

let detector;

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function map(value, a, b, c, d) {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1);
  return c + t * (d - c);
}

function isPinkyRaised(points) {
  const handSize = distance(points[0], points[9]);
  return points[18].y - points[20].y > handSize * 0.25;
}

function drawHand(points, isFrozen) {
  ctx.strokeStyle = isFrozen ? "#ff3b30" : "white";
  ctx.lineWidth = 2;
  for (const [startIdx, endIdx] of BONES) {
    const start = points[startIdx];
    const end = points[endIdx];
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
  }

  ctx.fillStyle = isFrozen ? "#ffcc00" : "red";
  for (const p of points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Linea verde tra pollice (4) e indice (8)
  ctx.strokeStyle = isFrozen ? "#ff3b30" : "lime";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(points[4].x, points[4].y);
  ctx.lineTo(points[8].x, points[8].y);
  ctx.stroke();
}

function updateBlocks(handX, handY, amplitude) {
  const colWidths = [];

  barColumns.forEach((col, cIdx) => {
    const d = Math.abs(col.nx - handX);
    const wave = Math.exp(-(d * d) / 0.05) * amplitude;

    const rawHeights = col.blocks.map((b, bIdx) => {
      const ny = (bIdx + 0.5) / col.blocks.length;
      const distY = Math.abs(ny - handY);
      const localBoost = Math.exp(-(distY * distY) / 0.09) * wave * 36;
      const shift = Math.sin(cIdx * 0.65 + bIdx * 1.15 + handX * 5) * amplitude * 11;
      return Math.max(3, b.baseWeight + localBoost + shift);
    });

    const total = rawHeights.reduce((sum, h) => sum + h, 0);
    col.blocks.forEach((b, bIdx) => {
      const pct = (rawHeights[bIdx] / total) * 100;
      b.el.style.height = `${pct.toFixed(2)}%`;
    });

    const dynamicW = col.baseColWidth + wave * 1.8;
    colWidths.push(`${dynamicW.toFixed(2)}fr`);
  });

  barsLayer.style.gridTemplateColumns = colWidths.join(" ");
}

// Stato iniziale del layout
updateBlocks(0.35, 0.45, 0.25);

async function detect() {
  const hands = await detector.estimateHands(video, { flipHorizontal: false });

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const leftHand = hands.find((hand) => hand.handedness === LEFT_HAND);
  const rightHand = hands.find((hand) => hand.handedness === RIGHT_HAND);

  // Blocco composizione con mignolo destro alzato
  const isLocked = Boolean(rightHand && isPinkyRaised(rightHand.keypoints));

  for (const hand of hands) {
    drawHand(hand.keypoints, isLocked);
  }

  if (isLocked) {
    statusEl.textContent = "STATE: LOCKED";
    statusEl.style.color = "#d9381e";
    requestAnimationFrame(detect);
    return;
  } else {
    statusEl.textContent = "STATE: LIVE";
    statusEl.style.color = "#6d6d6d";
  }

/* mano sinistra */
  const leftPinkyUp = Boolean(leftHand && isPinkyRaised(leftHand.keypoints));
  sheet.classList.toggle("inverted", leftPinkyUp);

  if (leftHand) {
    const points = leftHand.keypoints;
    const handSize = Math.max(distance(points[0], points[9]), 1);
    const rawLayoutOpen = distance(points[4], points[8]) / handSize;

    smoothLayoutOpen += (rawLayoutOpen - smoothLayoutOpen) * SMOOTHING;
    const layoutAmplitude = map(smoothLayoutOpen, 0.20, 1.40, 0.08, 1.65);

    const rawX = 1 - points[9].x / canvas.width;
    const rawY = points[9].y / canvas.height;
    smoothHandX += (rawX - smoothHandX) * SMOOTHING;
    smoothHandY += (rawY - smoothHandY) * SMOOTHING;

    updateBlocks(smoothHandX, smoothHandY, layoutAmplitude);
  }
/* mano destra */

  if (!rightHand) {
    weightEl.textContent = "weight: —";
    letterEl.textContent = "tracking: —";
  } else {
    const points = rightHand.keypoints;
    const handSize = Math.max(distance(points[0], points[9]), 1);
    const rawOpen = distance(points[4], points[8]) / handSize;

    smoothTypeOpen += (rawOpen - smoothTypeOpen) * SMOOTHING;

    /* Distanza pollice-indice peso e tracking */
    const targetWeight = map(smoothTypeOpen, 0.20, 1.40, 100, 900);
    /* const tracking = map(smoothTypeOpen, 0.20, 1.40, -0.05, 0.16); */

    /* inclinazione mano destra per italic  */
    const rawTilt = (points[0].x - points[9].x) / handSize;
    smoothTypeTilt += (rawTilt - smoothTypeTilt) * SMOOTHING;
    const ital = map(smoothTypeTilt, -0.45, 0.45, 0, 1);

    bandEl.style.letterSpacing = `${tracking.toFixed(3)}em`;

    cells.forEach((cell, idx) => {
      const w = idx === 1 ? targetWeight : Math.round(map(smoothTypeOpen, 0.2, 1.4, 200, 850));
      cell.style.fontVariationSettings = `"ital" ${ital.toFixed(2)}, "wdth" 0, "wght" ${Math.round(w)}`;
    });

    weightEl.textContent = `weight: ${Math.round(targetWeight)}`;
    letterEl.textContent = `tracking: ${tracking.toFixed(3)}`;
  }

  requestAnimationFrame(detect);
}

async function start() {
  try {
    await tf.setBackend("webgl");
    await tf.ready();

    detector = await handPoseDetection.createDetector(
      handPoseDetection.SupportedModels.MediaPipeHands,
      {
        runtime: "mediapipe",
        solutionPath: "https://cdn.jsdelivr.net/npm/@mediapipe/hands",
        modelType: "full",
        maxHands: 2,
      },
    );

    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
    video.addEventListener("loadeddata", () => {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      detect();
    });
  } catch (error) {
    statusEl.textContent = "Error: " + error.message;
  }
}

start();