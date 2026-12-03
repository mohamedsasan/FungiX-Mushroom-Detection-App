
import * as FileSystem from "expo-file-system/legacy";

const CLOUD_NAME = "uo7k2yld";
const UPLOAD_PRESET = "fungix_images";

export async function uploadImageToCloudinary(
  imageBase64: string,
  mimeType: string = "image/jpeg",
): Promise<string> {
  const base64Data = imageBase64.replace(
    /^data:image\/[^;]+;base64,/,
    "",
  );

  const extension =
    mimeType.split("/")[1]?.replace("jpeg", "jpg") || "jpg";

  // Create a dedicated temporary directory first.
  const directory = `${FileSystem.cacheDirectory}fungix_uploads/`;

  await FileSystem.makeDirectoryAsync(directory, {
    intermediates: true,
  });

  const fileUri = `${directory}fungix_${Date.now()}.${extension}`;

  await FileSystem.writeAsStringAsync(fileUri, base64Data, {
    encoding: FileSystem.EncodingType.Base64,
  });

  try {
    const response = await FileSystem.uploadAsync(
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
      fileUri,
      {
        httpMethod: "POST",
        uploadType: FileSystem.FileSystemUploadType.MULTIPART,
        fieldName: "file",
        mimeType,
        parameters: {
          upload_preset: UPLOAD_PRESET,
        },
      },
    );

    let result: {
      secure_url?: string;
      error?: { message?: string };
    };

    try {
      result = JSON.parse(response.body);
    } catch {
      throw new Error("Cloudinary returned an invalid response.");
    }

    if (
      response.status < 200 ||
      response.status >= 300 ||
      !result.secure_url
    ) {
      throw new Error(
        result.error?.message || "Cloudinary image upload failed.",
      );
    }

    console.log("FungiX Cloudinary upload successful");

    return result.secure_url;
  } finally {
    await FileSystem.deleteAsync(fileUri, {
      idempotent: true,
    }).catch(() => {});
  }
}
