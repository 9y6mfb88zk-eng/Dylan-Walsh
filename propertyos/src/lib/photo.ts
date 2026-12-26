/** Shrinks a photo so it can be kept in the browser. Falls back to a temporary link if the format cannot be read. */
export async function readPhoto(file: File, maxSide = 900) {
  try {
    const image = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    return canvas.toDataURL("image/jpeg", 0.75);
  } catch {
    return URL.createObjectURL(file);
  }
}
