const letters = document.querySelectorAll(".butterfly-grid span");
const sevens = document.querySelectorAll(".seven-num");
const info = document.getElementById("weightValue");

// Intervallo del volume più sensibile: reagisce subito anche a suoni medi
const MIN_VOL = 0.025;
const MAX_VOL = 0.16;

// trasforma un numero da un intervallo (a, b) a un altro (c, d), restando dentro c-d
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
      // forma d'onda: valori da 0 a 255, il silenzio è 128
      analyser.getByteTimeDomainData(data);

      // il volume: quanto la forma d'onda si allontana dal silenzio (da 0 a 1)
      let sum = 0;
      for (const v of data) sum += Math.abs(v - 128) / 128;
      const volume = sum / data.length;

      // UNICA: passa contemporaneamente da Thin Condensed (100, 62) a Bold Regular (900, 100)
      // e raddoppia di dimensione da 2.5vh a 5vh
      const weight = map(volume, MIN_VOL, MAX_VOL, 100, 900);
      const width = map(volume, MIN_VOL, MAX_VOL, 62, 100);
      const letterSize = map(volume, MIN_VOL, MAX_VOL, 2.5, 5.0);

      for (const el of letters) {
        if (el.textContent !== "") {
          el.style.fontSize = letterSize + "vh";
          el.style.fontVariationSettings = `"ital" 0, "wdth" ${width}, "wght" ${weight}`;
        }
      }

      // I due 7 al centro si ingrandiscono da 2.9vh a 26vh e diventano più spessi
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