// High-fidelity 16-bit stereo PCM WAV audio encoder

export function audioBufferToWav(buffer: AudioBuffer): ArrayBuffer {
  const numChannels = buffer.numberOfChannels
  const sampleRate = buffer.sampleRate
  const format = 1 // 1 = Linear PCM
  const bitDepth = 16

  let interleaved: Float32Array
  if (numChannels === 2) {
    const left = buffer.getChannelData(0)
    const right = buffer.getChannelData(1)
    interleaved = new Float32Array(left.length + right.length)
    let idx = 0
    for (let i = 0; i < left.length; i++) {
      interleaved[idx++] = left[i]
      interleaved[idx++] = right[i]
    }
  } else {
    interleaved = buffer.getChannelData(0)
  }

  const bytesPerSample = bitDepth / 8
  const blockAlign = numChannels * bytesPerSample
  const byteRate = sampleRate * blockAlign
  const dataByteLength = interleaved.length * bytesPerSample
  const bufferByteLength = 44 + dataByteLength

  const arrayBuffer = new ArrayBuffer(bufferByteLength)
  const view = new DataView(arrayBuffer)

  // 1. RIFF chunk descriptor
  writeString(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataByteLength, true) // Chunk size (little endian)
  writeString(view, 8, 'WAVE')

  // 2. fmt sub-chunk
  writeString(view, 12, 'fmt ')
  view.setUint32(16, 16, true) // Subchunk1Size for PCM (16 bytes)
  view.setUint16(20, format, true) // AudioFormat 1 = PCM
  view.setUint16(22, numChannels, true) // NumChannels
  view.setUint32(24, sampleRate, true) // SampleRate
  view.setUint32(28, byteRate, true) // ByteRate
  view.setUint16(32, blockAlign, true) // BlockAlign
  view.setUint16(34, bitDepth, true) // BitsPerSample

  // 3. data sub-chunk
  writeString(view, 36, 'data')
  view.setUint32(40, dataByteLength, true) // Subchunk2Size

  // 4. PCM audio samples
  let offset = 44
  for (let i = 0; i < interleaved.length; i++) {
    // Clamp sample between -1.0 and 1.0
    const sample = Math.max(-1, Math.min(1, interleaved[i]))
    // Scale to signed 16-bit integer range
    const int16 = sample < 0 ? sample * 0x8000 : sample * 0x7fff
    view.setInt16(offset, int16, true)
    offset += 2
  }

  return arrayBuffer
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i))
  }
}
