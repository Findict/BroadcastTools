import { toPng } from "https://cdn.jsdelivr.net/npm/html-to-image@1.11.13/+esm";

let imageUrl;

// Keeps the picked image in the browser, instead of sending it to the server and back.
// Copied into memory, because the link breaks if the file on disk changes afterwards.
export async function useImage(fileInput) {
    const file = fileInput.files[0];
    if (!file?.type.startsWith("image/")) return null;

    const image = new Blob([await file.arrayBuffer()], { type: file.type });

    // Otherwise picking the same file again, after removing it, wouldn't be noticed.
    fileInput.value = "";

    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = URL.createObjectURL(image);

    return imageUrl;
}

export async function save(element, fileName) {
    const link = document.createElement("a");
    // Templates use installed fonts, so there are no web fonts to embed.
    link.href = await toPng(element, { width: 1280, height: 720, pixelRatio: 1, skipFonts: true });
    link.download = fileName;
    link.click();
}
