import { parseVocabularyText } from './vocabulary'
import type { DraftWord } from './vocabulary'
import { OEM, PSM, createWorker } from 'tesseract.js'

type ImageJob = { id: string; file: File }
type ImageResult = { id: string; words: DraftWord[] }

async function prepareImage(file: File) {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 3000 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('无法读取图片')
    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    bitmap.close()
  }
}

export async function recogniseImages(
  images: ImageJob[],
  signal: AbortSignal,
  onImageStart: (id: string) => void,
  onProgress: (progress: number) => void,
  onResult: (result: ImageResult) => void,
) {
  const prefix = REACT_APP_DEPLOY_ENV === 'pages' ? '/qwerty-learner/ocr' : '/ocr'
  const assets = new URL(prefix, window.location.origin).href
  let failInitialisation: (reason?: unknown) => void = () => undefined
  const initFailed = new Promise<never>((_, reject) => {
    failInitialisation = reject
  })
  const worker = await Promise.race([
    createWorker(['eng', 'chi_sim'], OEM.LSTM_ONLY, {
      workerPath: `${assets}/worker.min.js`,
      corePath: `${assets}/core`,
      langPath: `${assets}/lang`,
      workerBlobURL: false,
      errorHandler: (error) => failInitialisation(error),
      logger: ({ status, progress }) => {
        if (!signal.aborted && status === 'recognizing text') onProgress(progress)
      },
    }),
    initFailed,
  ])

  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' })
    for (const { id, file } of images) {
      if (signal.aborted) break
      onImageStart(id)
      let words: DraftWord[] = []
      try {
        const canvas = await prepareImage(file)
        const { data } = await worker.recognize(canvas)
        words = parseVocabularyText(data.text)
      } catch (error) {
        console.error('无法识别单词表图片', error)
      }
      if (!signal.aborted) onResult({ id, words })
    }
  } finally {
    await worker.terminate()
  }
}
