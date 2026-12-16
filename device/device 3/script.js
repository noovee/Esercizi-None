const letters = document.querySelectorAll(".butterfly-grid span");
const sevens = document.querySelectorAll(".seven-num");
const info = document.getElementById("weightValue");


const MIN_VOL = 0.025;
const MAX_VOL = 0.16;


function map(value, a, b, c, d) {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1);
  return c + t * (d - c);
}

async function start() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    audio.createMediaStreamSource(stream).connect(analyser);
    const data = new Uint8Array(analyser.fftSize);

    function loop() {

      analyser.getByteTimeDomainData(data);

       let sum = 0;
      for (const v of data) sum += Math.abs(v - 128) / 128;
      const volume = sum / data.length;

      const weight = map(volume, MIN_VOL, MAX_VOL, 100, 900);
      const width = map(volume, MIN_VOL, MAX_VOL, 62, 100);
      const letterSize = map(volume, MIN_VOL, MAX_VOL, 2.5, 5.0);

      for (const el of letters) {
        if (el.textContent !== "") {
          el.style.fontSize = letterSize + "vh";
          el.style.fontVariationSettings = `"ital" 0, "wdth" ${width}, "wght" ${weight}`;
        }
      }

      const sevenSize = map(volume, MIN_VOL, MAX_VOL, 2.9, 26);
      const sevenWeight = map(volume, MIN_VOL, MAX_VOL, 400, 800);

      for (const el of sevens) {
        el.style.fontSize = sevenSize + "vh";
        el.style.fontVariationSettings = `"ital" 0, "wdth" 100, "wght" ${sevenWeight}`;
      }

      info.textContent = "Volume: " + volume.toFixed(3) + " / Weight: " + Math.round(weight);

      requestAnimationFrame(loop);
    }
    loop();
  } catch (error) {
    info.textContent = "Error: " + error.message;
  }
}

start();