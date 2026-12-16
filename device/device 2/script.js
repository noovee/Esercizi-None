const video = document.getElementById("webcam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const sheet = document.getElementById("sheet");
const cells = Array.from(document.querySelectorAll(".cell"));
const bandEl = document.querySelector(".band");
const weightEl = document.getElementById("weightValue");
const letterEl = document.getElementById("letterValue");


const BAND_HAND = "Right";   /* mano sinistra */
const WEIGHT_HAND = "Left";  /* mano destra */

const SMOOTHING = 0.15;
let smoothBandOpen = 0.4;
let smoothWeightOpen = 0.2;

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
];

let detector;

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function map(value, a, b, c, d) {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1);
  return c + t * (d - c);
}

/* capisce se mignolo è alzato: 20 > 18  */
function isPinkyRaised(points) {
  const handSize = distance(points[0], points[9]);
  return points[18].y - points[20].y > handSize * 0.25;
}

function drawHand(points) {
  ctx.strokeStyle = "white";
  ctx.lineWidth = 2;
  for (const [startIdx, endIdx] of BONES) {
    const start = points[startIdx];
    const end = points[endIdx];
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
  }

  ctx.fillStyle = "red";
  for (const p of points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "lime";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(points[4].x, points[4].y);
  ctx.lineTo(points[8].x, points[8].y);
  ctx.stroke();
}

function getCellCenter(cell) {
  const sheetRect = sheet.getBoundingClientRect();
  const rect = cell.getBoundingClientRect();
  return {
    nx: (rect.left - sheetRect.left + rect.width / 2) / sheetRect.width,
    ny: (rect.top - sheetRect.top + rect.height / 2) / sheetRect.height,
  };
}

async function detect() {
  const hands = await detector.estimateHands(video, { flipHorizontal: false });

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const leftHand = hands.find((hand) => hand.handedness === BAND_HAND);
  const rightHand = hands.find((hand) => hand.handedness === WEIGHT_HAND);

  // Disegna sempre lo scheletro delle mani rilevate
  for (const hand of hands) {
    drawHand(hand.keypoints);
  }

    /* blocco composizinoe con mignolo destro su */ 
    const isLocked = Boolean(rightHand && isPinkyRaised(rightHand.keypoints));
    if (isLocked) {
    requestAnimationFrame(detect);
    return;
  }

  // inversione mignolo sinistro 
  
  const leftPinkyUp = Boolean(leftHand && isPinkyRaised(leftHand.keypoints));
  sheet.classList.toggle("inverted", leftPinkyUp);

  if (!leftHand) {
    letterEl.textContent = "TRACKING: -";
  } else {
    const points = leftHand.keypoints;
    const handSize = distance(points[0], points[9]);
    const rawOpen = distance(points[4], points[8]) / handSize;

    smoothBandOpen += (rawOpen - smoothBandOpen) * SMOOTHING;
    const tracking = map(smoothBandOpen, 0.20, 1.45, -0.06, 0.16);
    bandEl.style.letterSpacing = `${tracking.toFixed(3)}em`;
    letterEl.textContent = `TRACKING: ${tracking.toFixed(3)}`;
  }

  if (!rightHand) {
    weightEl.textContent = "WEIGHT: -";
  } else {
    const points = rightHand.keypoints;
    const handSize = distance(points[0], points[9]);
    const rawOpen = distance(points[4], points[8]) / handSize;

    smoothWeightOpen += (rawOpen - smoothWeightOpen) * SMOOTHING;
    const targetWeight = map(smoothWeightOpen, 0.20, 1.45, 100, 900);

    const handX = 1 - points[8].x / canvas.width;
    const handY = points[8].y / canvas.height;

    const tilt = (points[0].x - points[9].x) / handSize;
    const ital = map(tilt, -0.5, 0.5, 0, 1);

    cells.forEach((cell, index) => {
      const { nx, ny } = getCellCenter(cell);
      const d = Math.hypot(nx - handX, ny - handY);
      const focus = map(d, 0, 0.85, 1, 0);

      const baseWeight = index % 2 === 0 ? 150 : 300;
      const cellWeight = Math.round(map(focus, 0, 1, baseWeight, targetWeight));

      cell.style.fontVariationSettings = `"ital" ${ital.toFixed(2)}, "wdth" 0, "wght" ${cellWeight}`;
    });

    weightEl.textContent = `WEIGHT: ${Math.round(targetWeight)}`;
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
    weightEl.textContent = "Error: " + error.message;
  }
}

start();