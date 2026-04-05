import { toCanvas } from 'html-to-image'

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
  let wrapper: HTMLDivElement | null = null

  try {
    const pixelRatio = Math.min(window.devicePixelRatio || 2, 3)
    const rect = node.getBoundingClientRect()
    const clone = node.cloneNode(true) as HTMLElement

    wrapper = document.createElement('div')
    wrapper.style.position = 'fixed'
    wrapper.style.left = '0'
    wrapper.style.top = '0'
    wrapper.style.zIndex = '-1'
    wrapper.style.pointerEvents = 'none'
    wrapper.style.padding = '24px 36px 140px'
    wrapper.style.background = '#fff9fb'
    wrapper.style.boxSizing = 'border-box'
    wrapper.style.width = `${Math.ceil(rect.width) + 72}px`

    clone.style.display = 'block'
    clone.style.width = `${Math.ceil(rect.width)}px`
    clone.style.margin = '0'
    clone.style.boxSizing = 'border-box'

    wrapper.appendChild(clone)
    document.body.appendChild(wrapper)

    const exportCanvas = await toCanvas(wrapper, {
      backgroundColor: '#fff9fb',
      cacheBust: true,
      pixelRatio,
    })

    const dataUrl = exportCanvas.toDataURL('image/png')

    const anchor = document.createElement('a')
    anchor.download = 'love-letter.png'
    anchor.href = dataUrl
    anchor.click()

    return { message: '画像を保存しました。', ok: true }
  } catch {
    return { message: '画像の生成に失敗しました。', ok: false }
  } finally {
    if (wrapper?.parentNode) {
      wrapper.parentNode.removeChild(wrapper)
    }
  }
}
