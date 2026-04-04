import { toPng } from 'html-to-image'

type ActionResult = {
  message: string
  ok: boolean
}

export async function copyLetterToClipboard(text: string): Promise<ActionResult> {
  try {
    await navigator.clipboard.writeText(text)
    return { message: 'コピーしました。', ok: true }
  } catch {
    return { message: 'コピーに失敗しました。', ok: false }
  }
}

export async function downloadLetterAsImage(node: HTMLElement): Promise<ActionResult> {
  try {
    const dataUrl = await toPng(node, {
      backgroundColor: '#fff9fb',
      cacheBust: true,
      pixelRatio: Math.min(window.devicePixelRatio || 2, 3),
    })

    const anchor = document.createElement('a')
    anchor.download = 'love-letter.png'
    anchor.href = dataUrl
    anchor.click()

    return { message: '画像を保存しました。', ok: true }
  } catch {
    return { message: '画像の生成に失敗しました。', ok: false }
  }
}
