export function estimateBpmFromEnvelope(envelope: number[], sampleRate = 100): number | null {
  if (envelope.length < sampleRate * 8) return null;
  const novelty = new Float64Array(envelope.length);
  let mean = 0;
  for (let index = 1; index < envelope.length; index += 1) {
    const change = Math.max(0, envelope[index] - envelope[index - 1]);
    novelty[index] = change;
    mean += change;
  }
  mean /= Math.max(1, envelope.length - 1);
  if (mean < 1e-8) return null;

  let variance = 0;
  for (let index = 1; index < novelty.length; index += 1) {
    novelty[index] -= mean;
    variance += novelty[index] * novelty[index];
  }
  if (variance < 1e-7) return null;

  const minLag = Math.max(1, Math.floor(sampleRate * 60 / 180));
  const maxLag = Math.floor(sampleRate * 60 / 60);
  let bestLag = 0;
  let bestScore = -Infinity;

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let score = 0;
    let normLeft = 0;
    let normRight = 0;
    const limit = novelty.length - lag;
    for (let index = 0; index < limit; index += 1) {
      const left = novelty[index];
      const right = novelty[index + lag];
      score += left * right;
      normLeft += left * left;
      normRight += right * right;
    }
    const normalized = score / Math.sqrt(Math.max(1e-12, normLeft * normRight));
    if (normalized > bestScore) {
      bestScore = normalized;
      bestLag = lag;
    }
  }

  if (!bestLag || bestScore < 0.04) return null;
  return Math.round(60 * sampleRate / bestLag);
}

export async function estimateBpmFromAudio(file: File): Promise<number> {
  const AudioContextConstructor = window.AudioContext;
  if (!AudioContextConstructor) throw new Error("Browserul nu oferă Web Audio pentru analiza tempo-ului.");

  const context = new AudioContextConstructor();
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
    const frameSize = Math.max(1, Math.floor(buffer.sampleRate / 100));
    const frameCount = Math.min(90 * 100, Math.floor(buffer.length / frameSize));
    const envelope = new Array<number>(frameCount).fill(0);

    for (let frame = 0; frame < frameCount; frame += 1) {
      const start = frame * frameSize;
      const end = Math.min(buffer.length, start + frameSize);
      let energy = 0;
      let samples = 0;
      for (const channel of channels) {
        for (let index = start; index < end; index += 1) {
          const value = channel[index];
          energy += value * value;
          samples += 1;
        }
      }
      envelope[frame] = Math.sqrt(energy / Math.max(1, samples));
    }

    const bpm = estimateBpmFromEnvelope(envelope, 100);
    if (!bpm) throw new Error("Nu am putut detecta un puls ritmic clar. Introdu BPM-ul manual.");
    return bpm;
  } finally {
    await context.close();
  }
}
