// Übergabe des gewählten Fotos von der Liste an den Import (ohne es in die Adresse oder den Speicher zu legen).
let pending: File | null = null;

export function setPendingImage(f: File | null) {
  pending = f;
}

export function takePendingImage(): File | null {
  const f = pending;
  pending = null;
  return f;
}
