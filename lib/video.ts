// Источник видео урока: свой файл (assets/video или загрузка) или встраивание (YouTube, Rutube, VK Видео, Kinescope).

export type VideoSource = { kind: 'file'; src: string } | { kind: 'embed'; src: string; provider: string } | null

export function videoSource(url: string | null | undefined, lessonId: number): VideoSource {
  if (!url) return null
  const u = url.trim()
  if (u.startsWith('/video/') || u.startsWith('upload:')) return { kind: 'file', src: `/api/lesson-video/${lessonId}` }
  let m = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/.exec(u)
  if (m) return { kind: 'embed', provider: 'YouTube', src: `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0` }
  m = /rutube\.ru\/(?:video|play\/embed)\/([0-9a-f]{32})/.exec(u)
  if (m) return { kind: 'embed', provider: 'Rutube', src: `https://rutube.ru/play/embed/${m[1]}` }
  m = /vk(?:video)?\.(?:com|ru)\/video(-?\d+)_(\d+)/.exec(u)
  if (m) return { kind: 'embed', provider: 'VK Видео', src: `https://vk.com/video_ext.php?oid=${m[1]}&id=${m[2]}&hd=2` }
  m = /kinescope\.io\/(?:embed\/)?([\w]+)/.exec(u)
  if (m) return { kind: 'embed', provider: 'Kinescope', src: `https://kinescope.io/embed/${m[1]}` }
  return null
}

export function validVideoUrl(url: string): boolean {
  return !url || url.startsWith('/video/') || url.startsWith('upload:') || videoSource(url, 0) !== null
}
