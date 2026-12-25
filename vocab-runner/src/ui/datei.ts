/** Datei auf dem Gerät sichern. Sie entsteht im Browser und geht nirgendwohin sonst. */
export function saveFile(data: Blob, name: string) {
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Dateiname ohne Zeichen, an denen Windows, macOS oder iOS hängen bleiben */
export const fileName = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Mindmap';
